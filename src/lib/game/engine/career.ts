/**
 * Calendrier électoral et mandats (GDD §7, ARCHITECTURE.md §5.1 étape 5) — P2-02.
 *
 * - Calendrier : une échéance programmée par type d'élection ; après chaque
 *   scrutin, la suivante est fixée un cycle plus tard. Une élection anticipée
 *   annule l'échéance régulière (jamais un scrutin déjà tenu) et relance le cycle.
 * - Scrutin (fin du trimestre de l'échéance) : parts de voix tirées autour des
 *   forces des partis, avec un aléa borné ; une élection législative désigne le
 *   parti au gouvernement. Les mandats liés au type d'élection arrivent à terme
 *   (la candidature du joueur viendra avec P2-03).
 * - Mandats : chaque trimestre, temps réservé, revenus et stress ; règles du
 *   cumul (incompatibilités, prérequis, nombre maximal) lues dans l'état.
 * Les identifiants d'instance (`ballot.N`, `term.N`) sont des rangs de création,
 * sans compteur partagé : les autres identifiants d'instance ne bougent pas.
 */
import {
	GAUGE_MAX,
	GAUGE_MIN,
	type Content,
	type Effect,
	type ElectionDefinition,
	type ResourceAmount,
	type ResourceId,
	type Resources,
	type RunoffDecision,
	type TownSizeDefinition
} from '../content/types.ts';
import { ageAt, formatTurn, type Turn } from './calendar.ts';
import { addRelation, generatePerson, meet, sortedIds } from './characters.ts';
import { createRng, hashSeed, nextInt, type RngState } from './random.ts';
import {
	afterMunicipal,
	bigPartyIds,
	drawStandDown,
	heldSince,
	runningMayor,
	localShares,
	mayorDeparture,
	successionScore
} from './commune.ts';
import { localRivalModifier } from './territory.ts';
import { parachutedFor, settleDauphin } from './relocation.ts';
import {
	alliedRivalIds,
	congressRivalPoints,
	designatedRival,
	rivalOpponentBonus
} from './rivals.ts';
import { resolvePartyCareer } from './party.ts';
import { drawMerge, mergeOffers, type MergeContext } from './merges.ts';
import type { ActivityOutcome } from './forecast.ts';
import {
	canMerge,
	colistierParty,
	colistierRank,
	independentListWeight,
	independentRank,
	listStanding,
	negotiatedRank,
	anchoredContest,
	contestDrafts,
	contestVolatility,
	contestRules,
	effectiveSystem,
	listSystem,
	perMille,
	playerFinalPercent,
	playerFirstRoundPercent,
	playerHeadsWinner,
	playerSide,
	runFirstRound,
	runSecondRound,
	seatsFor,
	type MergeDeal,
	type PlayerEntry
} from './ballots.ts';
import type {
	Ballot,
	BallotReport,
	BallotShare,
	InvestitureRequest,
	MergeAttempt,
	AppointmentOffer,
	Campaign,
	CampaignStatus,
	Character,
	PeopleChange,
	PlayerState,
	Relationship,
	DeadlinesRecord,
	InstitutionsState,
	MandateEndReason,
	MandateInstance,
	PoliticalChange,
	PromiseRecord,
	WorldState
} from './state.ts';

export function ballotId(number: number): string {
	return `ballot.${number}`;
}

export function termId(number: number): string {
	return `term.${number}`;
}

export function campaignId(number: number): string {
	return `campaign.${number}`;
}

function newBallot(
	ballots: readonly Ballot[],
	electionId: string,
	turn: Turn,
	early: boolean,
	content: Content
): Ballot {
	const definition = content.elections[electionId];
	if (!definition) throw new Error(`Élection inconnue : ${electionId}`);
	return {
		ballotId: ballotId(ballots.length + 1),
		electionId,
		turn,
		filingClosesTurn: turn - definition.filingLeadTurns,
		early,
		status: 'scheduled',
		shares: null,
		winnerPartyId: null,
		cancelReason: null,
		bigParties: null,
		report: null
	};
}

/** Scrutin de liste local (municipales) : poids local des partis, règles d'accès à la tête (B-32). */
export function localListElection(definition: ElectionDefinition | undefined): boolean {
	return definition !== undefined && anchoredContest(definition);
}

/**
 * Ouverture des campagnes (B-32) : à `alertLeadTurns` trimestres d'une
 * municipale, les grands partis du scrutin sont figés d'après les forces
 * nationales du moment ; ils ne bougent plus jusqu'au vote.
 */
export function openCampaigns(
	ballots: readonly Ballot[],
	world: Pick<WorldState, 'parties'>,
	turn: Turn,
	content: Content
): Ballot[] {
	const lead = content.balance.elections.alertLeadTurns;
	return ballots.map((ballot) =>
		ballot.status === 'scheduled' &&
		ballot.bigParties === null &&
		ballot.turn - lead <= turn &&
		localListElection(content.elections[ballot.electionId])
			? { ...ballot, bigParties: bigPartyIds(world, content) }
			: ballot
	);
}

/**
 * Ouverture des campagnes à la frontière (B-32) : grands partis figés et, à
 * l'ouverture d'une municipale, annonce du maire qui ne se représente pas.
 */
export function openCampaignsAt(
	ballots: readonly Ballot[],
	world: WorldState,
	characters: Readonly<Record<string, Character>>,
	turn: Turn,
	seed: string,
	content: Content
): { ballots: Ballot[]; world: WorldState } {
	const opened = openCampaigns(ballots, world, turn, content);
	const fresh = opened.find(
		(ballot, index) => ballot.bigParties !== null && ballots[index]?.bigParties === null
	);
	if (!fresh || !world.commune) return { ballots: opened, world };
	return {
		ballots: opened,
		world: {
			...world,
			commune: {
				...world.commune,
				mayorStandsDown: drawStandDown(world.commune, characters, fresh.turn, seed, content)
			}
		}
	};
}

/** Grands partis d'un scrutin : figés à l'ouverture de la campagne, sinon ceux du moment. */
export function ballotBigParties(
	ballot: Pick<Ballot, 'bigParties'>,
	world: Pick<WorldState, 'parties'> | null,
	content: Content
): readonly string[] {
	return ballot.bigParties ?? (world ? bigPartyIds(world, content) : []);
}

/** Première échéance régulière de chaque type d'élection, au plus tôt au trimestre de départ. */
export function createCalendar(turn: Turn, content: Content): Ballot[] {
	const ballots: Ballot[] = [];
	for (const electionId of content.electionIds) {
		const definition = content.elections[electionId]!;
		let first = definition.firstTurn;
		while (first < turn) first += definition.cycleTurns;
		ballots.push(newBallot(ballots, electionId, first, false, content));
	}
	return ballots;
}

/** Prochaine échéance programmée d'un type d'élection. */
export function scheduledBallot(ballots: readonly Ballot[], electionId: string): Ballot | null {
	return (
		ballots.find((ballot) => ballot.electionId === electionId && ballot.status === 'scheduled') ??
		null
	);
}

// ---------------------------------------------------------------------------
// Mandats et cumul
// ---------------------------------------------------------------------------

export function activeMandates(mandates: readonly MandateInstance[]): MandateInstance[] {
	return mandates.filter((mandate) => mandate.status === 'active');
}

/** Temps réservé ce trimestre par les mandats en cours. */
export function reservedTime(mandates: readonly MandateInstance[], content: Content): number {
	return activeMandates(mandates).reduce(
		(total, mandate) => total + (content.mandates[mandate.mandateId]?.timePerTurn ?? 0),
		0
	);
}

/** Mandat en cours de rang le plus élevé (fonction principale), sinon `null`. */
export function mainMandate(
	mandates: readonly MandateInstance[],
	content: Content
): MandateInstance | null {
	let best: MandateInstance | null = null;
	for (const mandate of activeMandates(mandates)) {
		const rank = content.mandates[mandate.mandateId]?.rank ?? 0;
		if (!best || rank > (content.mandates[best.mandateId]?.rank ?? 0)) best = mandate;
	}
	return best;
}

/**
 * Une fonction qui exige un autre mandat (prérequis) s'exerce au sein de ce
 * mandat : la mairie, élue par le conseil municipal parmi ses membres, ne
 * compte pas à part dans le cumul.
 */
export function countsTowardCumul(mandateId: string, institutions: InstitutionsState): boolean {
	return (institutions.prerequisites[mandateId] ?? []).length === 0;
}

/** Mandats en cours comptés dans le cumul. */
export function cumulatedMandates(
	mandates: readonly MandateInstance[],
	institutions: InstitutionsState
): MandateInstance[] {
	return activeMandates(mandates).filter((mandate) =>
		countsTowardCumul(mandate.mandateId, institutions)
	);
}

function incompatible(institutions: InstitutionsState, left: string, right: string): boolean {
	return institutions.incompatibilities.some(
		([a, b]) => (a === left && b === right) || (a === right && b === left)
	);
}

/** Mandats en cours qui empêchent d'exercer `mandateId` (incompatibilités). */
export function conflictingMandates(
	mandateId: string,
	mandates: readonly MandateInstance[],
	institutions: InstitutionsState
): MandateInstance[] {
	return activeMandates(mandates).filter((mandate) =>
		incompatible(institutions, mandate.mandateId, mandateId)
	);
}

/**
 * Raison pour laquelle le joueur ne peut recevoir ce mandat, ou `null`, selon
 * les seules règles en vigueur dans l'état. Avec `replaceIncompatible`, les
 * mandats incompatibles sont réputés abandonnés. Sans contenu, les messages
 * citent les identifiants plutôt que les libellés.
 */
export function holdIssue(
	mandateId: string,
	mandates: readonly MandateInstance[],
	institutions: InstitutionsState,
	content: Content | null,
	replaceIncompatible = false
): string | null {
	const label = (id: string): string => content?.mandates[id]?.label ?? id;
	const active = activeMandates(mandates);
	if (active.some((mandate) => mandate.mandateId === mandateId)) {
		return `Vous exercez déjà : ${label(mandateId)}.`;
	}
	const missing = (institutions.prerequisites[mandateId] ?? []).find(
		(required) => !active.some((mandate) => mandate.mandateId === required)
	);
	if (missing) return `Il faut d’abord exercer : ${label(missing)}.`;
	const conflicts = conflictingMandates(mandateId, mandates, institutions);
	if (conflicts.length > 0 && !replaceIncompatible) {
		return `Incompatible avec : ${conflicts.map((mandate) => label(mandate.mandateId)).join(', ')}.`;
	}
	const counted = (mandate: MandateInstance): boolean =>
		countsTowardCumul(mandate.mandateId, institutions);
	const remaining =
		cumulatedMandates(mandates, institutions).length -
		(replaceIncompatible ? conflicts.filter(counted).length : 0);
	if (countsTowardCumul(mandateId, institutions) && remaining + 1 > institutions.maxMandates) {
		return `Cumul limité à ${institutions.maxMandates} mandats.`;
	}
	return null;
}

export function endMandates(
	mandates: readonly MandateInstance[],
	shouldEnd: (mandate: MandateInstance) => boolean,
	reason: MandateEndReason,
	turn: Turn
): { mandates: MandateInstance[]; changes: PoliticalChange[] } {
	const changes: PoliticalChange[] = [];
	const updated = mandates.map((mandate) => {
		if (mandate.status !== 'active' || !shouldEnd(mandate)) return mandate;
		changes.push({
			kind: 'mandateEnded',
			instanceId: mandate.instanceId,
			mandateId: mandate.mandateId,
			reason
		});
		return { ...mandate, status: 'ended' as const, endTurn: turn, endReason: reason };
	});
	return { mandates: updated, changes };
}

/** Effets de carrière (mandats et élections anticipées), déterministes. */
export type CareerEffect = Extract<
	Effect,
	{
		op:
			| 'grantMandate'
			| 'endMandate'
			| 'callEarlyElection'
			| 'declareCandidacy'
			| 'prepareCampaign'
			| 'advanceCampaign'
			| 'negotiateListRank'
			| 'requestInvestiture'
			| 'appointment';
	}
>;

export function isCareerEffect(effect: Effect): effect is CareerEffect {
	return (
		effect.op === 'grantMandate' ||
		effect.op === 'endMandate' ||
		effect.op === 'callEarlyElection' ||
		effect.op === 'declareCandidacy' ||
		effect.op === 'prepareCampaign' ||
		effect.op === 'advanceCampaign' ||
		effect.op === 'negotiateListRank' ||
		effect.op === 'requestInvestiture' ||
		effect.op === 'appointment'
	);
}

export interface CareerParts {
	readonly mandates: readonly MandateInstance[];
	readonly ballots: readonly Ballot[];
	readonly campaigns: readonly Campaign[];
	readonly institutions: InstitutionsState;
	/** Registre des promesses, rattachées aux campagnes (P3-04). */
	readonly promises: readonly PromiseRecord[];
	/** Demandes d'investiture nationale (P3-30). */
	readonly investitures: readonly InvestitureRequest[];
	/** Proposition d'entrée au gouvernement en attente (P3-35). */
	readonly appointment: AppointmentOffer | null;
}

export function runningCampaigns(campaigns: readonly Campaign[]): Campaign[] {
	return campaigns.filter((campaign) => campaign.status === 'running');
}

/** Part nationale d'un parti, en % des forces (comme `partyShare` des crises). */
function partyShareOf(world: WorldState, partyId: string): number {
	const total = Object.values(world.parties).reduce((sum, party) => sum + party.strength, 0);
	return total > 0 ? Math.round(((world.parties[partyId]?.strength ?? 0) * 100) / total) : 0;
}

/**
 * Places de colistier encore négociables : liste en campagne, au-delà de la
 * 2e place, avant la clôture des candidatures (la liste déposée en préfecture,
 * l'ordre ne bouge plus). La plus proche échéance d'abord.
 */
export function negotiableCampaigns(
	parts: Pick<CareerParts, 'campaigns' | 'ballots'>,
	turn: Turn
): Campaign[] {
	const closes = (campaign: Campaign): number =>
		parts.ballots.find((ballot) => ballot.ballotId === campaign.ballotId)?.filingClosesTurn ?? -1;
	return runningCampaigns(parts.campaigns)
		.filter(
			(campaign) =>
				campaign.role === 'colistier' && campaign.listRank > 2 && closes(campaign) >= turn
		)
		.sort((left, right) => closes(left) - closes(right) || right.listRank - left.listRank);
}

/**
 * Raison pour laquelle aucune avance ne peut être versée à cette campagne
 * (P3-23), ou `null` : candidature en cours, une seule avance par campagne.
 */
export function advanceIssue(campaignIdValue: string, parts: CareerParts): string | null {
	const campaign = runningCampaigns(parts.campaigns).find(
		(entry) => entry.campaignId === campaignIdValue
	);
	if (!campaign) return 'choisissez une candidature en cours';
	if (campaign.advanceCents > 0) return 'une seule avance par campagne';
	return null;
}

/** Mandats encore en cours une fois passé le scrutin de cette élection (réélection possible). */
function mandatesAfterTerm(
	mandates: readonly MandateInstance[],
	electionId: string,
	content: Content | null
): MandateInstance[] {
	return activeMandates(mandates).filter(
		(mandate) => content?.mandates[mandate.mandateId]?.election !== electionId
	);
}

/**
 * Raison pour laquelle le joueur ne peut se présenter à cette échéance, ou
 * `null` : échéance programmée, candidatures encore ouvertes, pas déjà
 * candidat, âge au jour du scrutin, mandat exigé (grands électeurs) et règles
 * du cumul pour le mandat brigué (les mandats qui s'achèvent à ce scrutin sont
 * réputés libérés : un sortant peut se représenter).
 */
/** Le joueur est-il frappé d'inéligibilité au trimestre `turn` (P3-01) ? */
export function isIneligible(player: Pick<PlayerState, 'ineligibleUntil'>, turn: Turn): boolean {
	return player.ineligibleUntil !== null && turn < player.ineligibleUntil;
}

const INELIGIBLE = 'Vous êtes frappé d’inéligibilité par la justice.';

export function candidacyIssue(
	ballotIdValue: string,
	parts: CareerParts,
	player: PlayerState,
	turn: Turn,
	content: Content,
	role: 'head' | 'colistier' = 'head',
	viaInvestiture = false
): string | null {
	const ballot = parts.ballots.find((entry) => entry.ballotId === ballotIdValue);
	if (!ballot || ballot.status !== 'scheduled') return 'Aucune élection programmée à cette date.';
	const definition = content.elections[ballot.electionId];
	if (!definition) return `Élection inconnue : ${ballot.electionId}.`;
	if (turn > ballot.filingClosesTurn) return 'Les candidatures sont closes.';
	if (runningCampaigns(parts.campaigns).some((campaign) => campaign.ballotId === ballot.ballotId)) {
		return 'Vous êtes déjà {candidat|candidate} à cette élection.';
	}
	if (ageAt(player.birthTurn, ballot.turn) < definition.minAge) {
		return `Il faut avoir ${definition.minAge} ans le jour du scrutin.`;
	}
	if (isIneligible(player, ballot.turn)) return INELIGIBLE;
	// Pas de candidature sous étiquette sans l'accord du parti (P3-30).
	if (role === 'head' && definition.investiture && player.partyId !== null && !viaInvestiture) {
		return 'Encarté, demandez d’abord l’investiture de votre parti.';
	}
	// Le parti a déjà tranché (ou tranche) pour ce scrutin : la décision a suivi.
	if (
		role === 'head' &&
		!viaInvestiture &&
		parts.investitures.some((request) => request.ballotId === ballot.ballotId)
	) {
		return 'Le parti a déjà examiné votre candidature à ce scrutin.';
	}
	if (role === 'colistier' && !listSystem(effectiveSystem(definition, player.territory, content))) {
		return 'Ce scrutin n’a pas de listes : seule une candidature personnelle est possible.';
	}
	return eligibilityIssue(ballot, parts, content);
}

/** Conditions revérifiées au jour du scrutin (mandats exigés et cumul), sans l'âge ni la clôture. */
function eligibilityIssue(ballot: Ballot, parts: CareerParts, content: Content): string | null {
	const definition = content.elections[ballot.electionId];
	if (!definition) return `Élection inconnue : ${ballot.electionId}.`;
	const remaining = mandatesAfterTerm(parts.mandates, ballot.electionId, content);
	if (
		definition.requiresAnyMandate.length > 0 &&
		!remaining.some((mandate) => definition.requiresAnyMandate.includes(mandate.mandateId))
	) {
		const labels = definition.requiresAnyMandate.map((id) => content.mandates[id]?.label ?? id);
		return `Il faut exercer l’un de ces mandats : ${labels.join(', ')}.`;
	}
	return holdIssue(definition.grants, remaining, parts.institutions, content);
}

/**
 * Applique un effet de carrière. Une attribution impossible (déjà exercé,
 * prérequis, incompatibilité sans remplacement, cumul) n'a aucun effet : les
 * choix concernés sont rendus indisponibles en amont (`careerEffectIssue`).
 * `target` est l'exemplaire de mandat choisi dans le plan.
 */
export function applyCareerEffect(
	effect: CareerEffect,
	parts: CareerParts,
	turn: Turn,
	target: string | null,
	content: Content,
	player: PlayerState,
	world: WorldState | null = null,
	influence = 0,
	outcome: ActivityOutcome | null = null
): { parts: CareerParts; changes: PoliticalChange[] } {
	switch (effect.op) {
		case 'declareCandidacy': {
			const role = effect.role ?? 'head';
			if (target === null || candidacyIssue(target, parts, player, turn, content, role)) {
				return { parts, changes: [] };
			}
			const opened = world ? openCampaigns(parts.ballots, world, turn, content) : parts.ballots;
			const frozen = opened.find((entry) => entry.ballotId === target)!;
			// La campagne s'ouvre au plus tard à la déclaration : les grands partis sont figés.
			const ballot =
				frozen.bigParties === null &&
				world &&
				localListElection(content.elections[frozen.electionId])
					? { ...frozen, bigParties: bigPartyIds(world, content) }
					: frozen;
			const declaredParts: CareerParts = {
				...parts,
				ballots: opened.map((entry) => (entry.ballotId === ballot.ballotId ? ballot : entry))
			};
			const definition = content.elections[ballot.electionId]!;
			const headIssue =
				role === 'head' && player.partyId !== null
					? listHeadIssue(ballot.electionId, player, content, {
							ballot,
							mandates: parts.mandates,
							world
						})
					: null;
			// Encarté à qui le parti ne confie pas la tête (appareil, grand parti, maire
			// sortant) : le parti tranche en fin de trimestre ; refusé, le joueur choisira
			// au trimestre suivant (place sur la liste du parti, dissidence ou renoncement).
			if (role === 'head' && player.partyId !== null && headIssue !== null) {
				return requestParty(declaredParts, ballot, player.partyId, turn);
			}
			// Sans parti, une place sur la liste divers sans étiquette si le scrutin en a une.
			const independent =
				role === 'colistier' &&
				player.partyId === null &&
				independentListWeight(definition, player.territory, content) > 0;
			const listPartyId =
				role !== 'colistier' || independent
					? null
					: world
						? colistierParty(player, world, content)
						: (player.partyId ?? content.partyIds[0] ?? '');
			const campaign: Campaign = {
				campaignId: campaignId(parts.campaigns.length + 1),
				ballotId: ballot.ballotId,
				electionId: ballot.electionId,
				declaredTurn: turn,
				partyId: listPartyId ?? player.partyId,
				invested:
					role === 'colistier'
						? player.partyId !== null && player.partyId === listPartyId
						: player.partyId !== null && headIssue === null,
				preparation: 0,
				advanceCents: 0,
				opponentId: null,
				status: 'running',
				playerPercent: null,
				reason: null,
				role,
				listRank: independent
					? independentRank(
							seatsFor(definition, player.territory, content),
							player,
							influence,
							content
						)
					: listPartyId === null
						? 1
						: colistierRank(
								seatsFor(definition, player.territory, content),
								player,
								influence,
								listPartyId,
								content,
								world ? listHopePercent(definition, listPartyId, world, content) : null
							),
				resultTurn: null
			};
			return {
				parts: { ...declaredParts, campaigns: [...declaredParts.campaigns, campaign] },
				changes: [
					{
						kind: 'candidacy',
						campaignId: campaign.campaignId,
						ballotId: ballot.ballotId,
						invested: campaign.invested
					}
				]
			};
		}
		case 'appointment': {
			// Réponse à la proposition d'entrée au gouvernement (P3-35), une seule fois.
			const offer = parts.appointment;
			if (!offer) return { parts, changes: [] };
			const cleared = { ...parts, appointment: null };
			if (effect.decision === 'decline') {
				return {
					parts: cleared,
					changes: [
						{
							kind: 'appointment',
							mandateId: offer.mandateId,
							portfolio: offer.portfolio,
							status: 'declined'
						}
					]
				};
			}
			const granted = applyCareerEffect(
				{ op: 'grantMandate', mandate: offer.mandateId, replaceIncompatible: true },
				cleared,
				turn,
				null,
				content,
				player
			);
			const mandates = granted.parts.mandates.map((mandate, index) =>
				index === granted.parts.mandates.length - 1 &&
				granted.parts.mandates.length > cleared.mandates.length
					? { ...mandate, portfolio: offer.portfolio }
					: mandate
			);
			return {
				parts: { ...granted.parts, mandates },
				changes: [
					{
						kind: 'appointment',
						mandateId: offer.mandateId,
						portfolio: offer.portfolio,
						status: 'accepted'
					},
					...granted.changes
				]
			};
		}
		case 'requestInvestiture': {
			if (target === null || investitureIssue(target, parts, player, turn, content)) {
				return { parts, changes: [] };
			}
			const ballot = parts.ballots.find((entry) => entry.ballotId === target)!;
			return requestParty(parts, ballot, player.partyId!, turn);
		}
		case 'advanceCampaign': {
			if (target === null || advanceIssue(target, parts)) return { parts, changes: [] };
			return {
				parts: {
					...parts,
					campaigns: parts.campaigns.map((campaign) =>
						campaign.campaignId === target
							? { ...campaign, advanceCents: campaign.advanceCents + effect.valueCents }
							: campaign
					)
				},
				changes: [{ kind: 'campaignAdvance', campaignId: target, cents: effect.valueCents }]
			};
		}
		case 'negotiateListRank': {
			const campaign = negotiableCampaigns(parts, turn)[0];
			if (!campaign) return { parts, changes: [] };
			const standing = listStanding(player, influence, campaign.partyId, content);
			const rank = negotiatedRank(campaign.listRank, standing, outcome, content);
			return {
				parts:
					rank === campaign.listRank
						? parts
						: {
								...parts,
								campaigns: parts.campaigns.map((entry) =>
									entry.campaignId === campaign.campaignId ? { ...entry, listRank: rank } : entry
								)
							},
				changes: [
					{
						kind: 'listRank',
						campaignId: campaign.campaignId,
						from: campaign.listRank,
						to: rank
					}
				]
			};
		}
		case 'prepareCampaign': {
			if (runningCampaigns(parts.campaigns).length === 0) return { parts, changes: [] };
			return {
				parts: {
					...parts,
					campaigns: parts.campaigns.map((campaign) =>
						campaign.status === 'running'
							? { ...campaign, preparation: campaign.preparation + effect.value }
							: campaign
					)
				},
				changes: [{ kind: 'preparation', delta: effect.value }]
			};
		}
		case 'grantMandate': {
			const replace = effect.replaceIncompatible === true;
			if (
				isIneligible(player, turn) ||
				holdIssue(effect.mandate, parts.mandates, parts.institutions, content, replace)
			) {
				return { parts, changes: [] };
			}
			const ended = replace
				? endMandates(
						parts.mandates,
						(mandate) => incompatible(parts.institutions, mandate.mandateId, effect.mandate),
						'replaced',
						turn
					)
				: { mandates: [...parts.mandates], changes: [] };
			const instance: MandateInstance = {
				instanceId: termId(parts.mandates.length + 1),
				mandateId: effect.mandate,
				startTurn: turn,
				access: content.mandates[effect.mandate]?.election ? 'election' : 'nomination',
				status: 'active',
				endTurn: null,
				endReason: null,
				side: null,
				portfolio: null,
				// Mandat municipal (B-35) : la commune où il s'exerce, qui en fixe les revenus.
				...(localMandate(effect.mandate, content)
					? {
							town: {
								name: player.territory.homeTown.name,
								sizeId: player.territory.homeTown.sizeId
							}
						}
					: {})
			};
			return {
				parts: { ...parts, mandates: [...ended.mandates, instance] },
				changes: [
					...ended.changes,
					{ kind: 'mandateStarted', instanceId: instance.instanceId, mandateId: effect.mandate }
				]
			};
		}
		case 'endMandate': {
			const matches = (mandate: MandateInstance): boolean =>
				effect.mandate === 'target'
					? mandate.instanceId === target
					: mandate.mandateId === effect.mandate;
			const ended = endMandates(
				parts.mandates,
				matches,
				effect.mandate === 'target' ? 'resigned' : 'removed',
				turn
			);
			// Qui perd un prérequis perd aussi le mandat qui en dépend (pas de maire sans siège).
			const dependants = endMandates(
				ended.mandates,
				(mandate) =>
					(parts.institutions.prerequisites[mandate.mandateId] ?? []).some(
						(required) =>
							!ended.mandates.some(
								(other) => other.status === 'active' && other.mandateId === required
							)
					),
				'removed',
				turn
			);
			return {
				parts: { ...parts, mandates: dependants.mandates },
				changes: [...ended.changes, ...dependants.changes]
			};
		}
		case 'callEarlyElection': {
			const definition = content.elections[effect.election];
			if (!definition) throw new Error(`Élection inconnue : ${effect.election}`);
			const regular = scheduledBallot(parts.ballots, effect.election);
			const early = turn + effect.delayTurns;
			// Une échéance régulière déjà plus proche n'est pas avancée.
			if (regular && regular.turn <= early) return { parts, changes: [] };
			const ballots = parts.ballots.map((ballot) =>
				ballot === regular
					? { ...ballot, status: 'cancelled' as const, cancelReason: 'Élection anticipée.' }
					: ballot
			);
			const ballot = newBallot(ballots, effect.election, early, true, content);
			// Les candidatures en cours suivent l'échéance anticipée, préparation comprise.
			const campaigns = parts.campaigns.map((campaign) =>
				regular && campaign.status === 'running' && campaign.ballotId === regular.ballotId
					? { ...campaign, ballotId: ballot.ballotId }
					: campaign
			);
			return {
				parts: {
					...parts,
					campaigns,
					ballots: [
						...ballots,
						{ ...ballot, filingClosesTurn: Math.max(turn, ballot.filingClosesTurn) }
					]
				},
				changes: [
					{
						kind: 'earlyElection',
						ballotId: ballot.ballotId,
						electionId: effect.election,
						turn: early
					}
				]
			};
		}
		default: {
			const unknown: never = effect;
			throw new Error(`Effet de carrière inconnu : ${JSON.stringify(unknown)}`);
		}
	}
}

/** Raison pour laquelle un effet de carrière d'un choix ne peut s'appliquer, ou `null`. */
export function careerEffectIssue(
	effect: Effect,
	parts: CareerParts,
	content: Content | null,
	player: Pick<PlayerState, 'ineligibleUntil' | 'territory' | 'partyId' | 'supports'> | null = null,
	turn: Turn = 0
): string | null {
	if (effect.op === 'investitureDecision' && effect.decision === 'join') {
		const request = refusedInvestiture(parts);
		const definition = request ? content?.elections[request.electionId] : undefined;
		if (!request || !definition || !player || !content) return null;
		return listSystem(effectiveSystem(definition, player.territory, content))
			? null
			: 'Scrutin à un seul candidat par parti : pas de liste à rejoindre.';
	}
	if (effect.op === 'appointment') {
		if (effect.decision === 'decline' || !parts.appointment) return null;
		if (player && isIneligible(player, turn)) return INELIGIBLE;
		return holdIssue(
			parts.appointment.mandateId,
			parts.mandates,
			parts.institutions,
			content,
			true
		);
	}
	if (effect.op === 'runoffDecision') {
		return content && player ? runoffIssue(effect.decision, null, parts, player, content) : null;
	}
	if (effect.op !== 'grantMandate') return null;
	if (player && isIneligible(player, turn)) return INELIGIBLE;
	return holdIssue(
		effect.mandate,
		parts.mandates,
		parts.institutions,
		content,
		effect.replaceIncompatible === true
	);
}

// ---------------------------------------------------------------------------
// Revenus des mandats (étape 3)
// ---------------------------------------------------------------------------

/** Revenus et stress du trimestre `turn` pour les mandats en cours depuis au moins ce trimestre. */
export function mandateIncome(
	mandates: readonly MandateInstance[],
	turn: Turn,
	content: Content
): { income: ResourceAmount[]; stress: number; staffCreditCents: number } {
	const totals = new Map<ResourceAmount['resource'], number>();
	let stress = 0;
	for (const mandate of activeMandates(mandates)) {
		if (mandate.startTurn > turn) continue;
		const definition = content.mandates[mandate.mandateId];
		if (!definition) continue;
		// Grande ville, Paris (B-35) : les mandats municipaux y rapportent davantage.
		const pay = townSize(mandate, content)?.payPercent ?? 100;
		for (const amount of definition.income) {
			totals.set(
				amount.resource,
				(totals.get(amount.resource) ?? 0) + Math.round((amount.amount * pay) / 100)
			);
		}
		stress += definition.stressPerTurn;
	}
	return {
		income: [...totals.entries()].map(([resource, amount]) => ({ resource, amount })),
		stress,
		staffCreditCents: staffCreditCents(mandates, turn, content)
	};
}

/**
 * Crédit collaborateurs du trimestre `turn` (B-08) : somme des crédits des mandats
 * exercés. Il paie d'abord les salaires de l'entourage ; la part non utilisée est
 * perdue (jamais versée au budget politique).
 */
export function staffCreditCents(
	mandates: readonly MandateInstance[],
	turn: Turn,
	content: Content
): number {
	return activeMandates(mandates).reduce((sum, mandate) => {
		if (mandate.startTurn > turn) return sum;
		// Cabinet du maire d'une grande ville ou de Paris (B-35).
		const cabinet =
			mandate.mandateId === 'mandate.mayor'
				? (townSize(mandate, content)?.mayorStaffCreditCents ?? 0)
				: 0;
		return sum + (content.mandates[mandate.mandateId]?.staffCreditCents ?? 0) + cabinet;
	}, 0);
}

/** Taille de la commune d'un mandat municipal (B-35), sinon `null`. */
export function townSize(
	mandate: Pick<MandateInstance, 'town'>,
	content: Content
): TownSizeDefinition | null {
	if (!mandate.town) return null;
	return content.territory.sizes.find((size) => size.id === mandate.town?.sizeId) ?? null;
}

/** Mandat d'un scrutin local (siège au conseil municipal, mairie). */
function localMandate(mandateId: string, content: Content): boolean {
	const election = content.mandates[mandateId]?.election;
	return (
		election !== undefined && election !== null && content.elections[election]?.scope === 'local'
	);
}

// ---------------------------------------------------------------------------
// Échéances (étape 5)
// ---------------------------------------------------------------------------

/** Répartit 100 points entre des poids positifs (plus forts restes, ordre stable). */
function percentages(weights: readonly { partyId: string; weight: number }[]): BallotShare[] {
	const total = weights.reduce((sum, entry) => sum + entry.weight, 0);
	const raw = weights.map((entry, index) => {
		const exact = (entry.weight * 100) / total;
		return { partyId: entry.partyId, floor: Math.floor(exact), rest: exact % 1, index };
	});
	let missing = 100 - raw.reduce((sum, entry) => sum + entry.floor, 0);
	const byRest = [...raw].sort((a, b) => b.rest - a.rest || a.index - b.index);
	const bonus = new Set<number>();
	for (const entry of byRest) {
		if (missing <= 0) break;
		bonus.add(entry.index);
		missing -= 1;
	}
	return raw
		.map((entry) => ({
			partyId: entry.partyId,
			percent: entry.floor + (bonus.has(entry.index) ? 1 : 0)
		}))
		.sort(
			(a, b) =>
				b.percent - a.percent ||
				raw.findIndex((r) => r.partyId === a.partyId) -
					raw.findIndex((r) => r.partyId === b.partyId)
		);
}

// ---------------------------------------------------------------------------
// Campagne et scrutin du joueur
// ---------------------------------------------------------------------------

/** Part du parti dans les intentions de vote actuelles (forces normalisées), en %. */
export function partyPollShare(
	partyId: string | null,
	world: WorldState,
	content: Content
): number {
	if (partyId === null) return 0;
	const total = content.partyIds.reduce((sum, id) => sum + (world.parties[id]?.strength ?? 0), 0);
	return total > 0 ? Math.round(((world.parties[partyId]?.strength ?? 0) * 100) / total) : 0;
}

/**
 * Mobilisation d'une campagne, de 0 à 100 % : militants personnels et, en cas
 * d'investiture, la part de la machine du parti, rapportés au besoin du scrutin.
 */
export function mobilizationPercent(
	campaign: Campaign,
	activists: number,
	content: Content
): number {
	const need = content.elections[campaign.electionId]?.mobilizationNeed ?? 0;
	if (need <= 0) return 100;
	const machine = campaign.invested
		? Math.floor((need * content.balance.activists.partyMachinePercent) / 100)
		: 0;
	return Math.min(100, Math.floor(((activists + machine) * 100) / need));
}

/** Pénalité de score d'une mobilisation incomplète (0 à `mobilizationWeight`). */
export function mobilizationPenalty(
	campaign: Campaign,
	activists: number,
	content: Content
): number {
	const missing = 100 - mobilizationPercent(campaign, activists, content);
	return Math.round((missing * content.balance.activists.mobilizationWeight) / 100);
}

/**
 * Score du joueur avant aléa : popularité, part du parti s'il est investi,
 * préparation plafonnée et prime du sortant, moins la pénalité de mobilisation
 * (P3-19). Les poids sont des pourcentages.
 */
export function campaignScore(
	campaign: Campaign,
	popularity: number,
	activists: number,
	partyPercent: number,
	incumbent: boolean,
	content: Content
): number {
	const balance = content.balance.campaigns;
	return (
		Math.round(
			(popularity * balance.popularityWeightPercent +
				(campaign.invested ? partyPercent * balance.partyWeightPercent : 0) +
				Math.min(campaign.preparation, balance.preparationCap) * balance.preparationWeightPercent) /
				100 +
				(incumbent ? balance.incumbentBonus : 0)
		) - mobilizationPenalty(campaign, activists, content)
	);
}

/**
 * Sondage publié : fourchette de score (en %) face à l'adversaire principal,
 * sans aléa ni information cachée. L'aléa du scrutin réel peut en sortir.
 */
// ---------------------------------------------------------------------------
// Adversaires nommés (P2-06)
// ---------------------------------------------------------------------------

/** Victoires passées de cet adversaire contre le joueur. */
export function rivalWins(opponentId: string, campaigns: readonly Campaign[]): number {
	return campaigns.filter(
		(campaign) => campaign.opponentId === opponentId && campaign.status === 'lost'
	).length;
}

/**
 * Score de l'adversaire avant aléa : force de base de l'élection, expérience
 * (victoires passées contre le joueur, plafonnées) et bonus de ses traits.
 * `knownOnly` limite les traits à ceux connus du joueur (sondage publié).
 */
export function opponentStrength(
	campaign: Campaign,
	characters: Readonly<Record<string, Character>>,
	campaigns: readonly Campaign[],
	content: Content,
	knownOnly = false
): number {
	const definition = content.elections[campaign.electionId];
	if (!definition) return 0;
	const opponent = campaign.opponentId ? characters[campaign.opponentId] : undefined;
	if (!opponent) return definition.rivalStrength;
	const balance = content.balance.campaigns;
	const experience =
		Math.min(balance.rivalExperienceCap, rivalWins(opponent.id, campaigns)) *
		balance.rivalExperienceBonus;
	const traits = (knownOnly ? opponent.knownTraits : opponent.traits).reduce(
		(total, trait) => total + (content.traits[trait]?.campaignBonus ?? 0),
		0
	);
	return definition.rivalStrength + experience + traits;
}

/** Un personnage peut-il affronter le joueur à cette échéance ? */
function canOppose(
	character: Character,
	ballot: Ballot,
	player: PlayerState,
	engaged: ReadonlySet<string>,
	content: Content
): boolean {
	const definition = content.elections[ballot.electionId];
	if (!definition || character.status !== 'active' || engaged.has(character.id)) return false;
	if (player.partyId !== null && character.partyId === player.partyId) return false;
	const age = ageAt(character.birthTurn, ballot.turn);
	return age >= definition.minAge && age <= content.balance.campaigns.opponentMaxAge;
}

/**
 * Attribue un adversaire à une campagne qui n'en a pas (ou plus) : d'abord
 * celui déjà affronté au même type d'élection s'il est toujours éligible
 * (rival récurrent), sinon un personnage portant l'étiquette `rival` tiré au
 * sort, sinon un nouveau personnage politique généré. Jamais un personnage
 * parti, retraité ou décédé. Au scrutin qui a une liste divers, le joueur sans
 * parti tête de liste affronte un notable sans étiquette qui la conduit ; son
 * colistier, un adversaire encarté.
 */
function assignOpponent(
	campaign: Campaign,
	career: CareerParts,
	characters: Readonly<Record<string, Character>>,
	player: PlayerState,
	world: WorldState,
	turn: Turn,
	rng: RngState,
	content: Content
): { opponentId: string; characters: Readonly<Record<string, Character>>; rng: RngState } {
	const ballot = career.ballots.find((entry) => entry.ballotId === campaign.ballotId);
	if (!ballot) throw new Error(`Échéance inconnue : ${campaign.ballotId}`);
	const engaged = new Set(
		runningCampaigns(career.campaigns).flatMap((other) =>
			other.campaignId !== campaign.campaignId && other.opponentId ? [other.opponentId] : []
		)
	);
	const definition = content.elections[campaign.electionId]!;
	const independent =
		campaign.partyId === null && independentListWeight(definition, player.territory, content) > 0;
	const duel = independent && campaign.role === 'head';
	// Le maire qui ne se représente pas n'affronte personne (B-32).
	const retired =
		anchoredContest(definition) && world.commune?.mayorStandsDown ? world.commune.mayorId : null;
	// Un rival rallié (B-33) ne se présente pas contre le joueur.
	const allied = alliedRivalIds(world);
	const fits = (id: string | null): boolean => {
		const character = id ? characters[id] : undefined;
		return (
			character !== undefined &&
			character.id !== retired &&
			!allied.has(character.id) &&
			canOppose(character, ballot, player, engaged, content) &&
			(!independent || (character.partyId === null) === duel)
		);
	};
	// Aux municipales (B-32), le maire sortant d'un autre bord est l'adversaire désigné.
	const mayorId = anchoredContest(definition)
		? (runningMayor(world.commune, characters)?.id ?? null)
		: null;
	if (mayorId && fits(mayorId) && characters[mayorId]?.partyId !== campaign.partyId) {
		return { opponentId: mayorId, characters, rng };
	}
	// Rivaux incarnés (B-33) : le rival actif de l'arène est l'adversaire désigné.
	const designated = designatedRival(world, campaign.electionId, content);
	if (designated && fits(designated) && characters[designated]?.partyId !== campaign.partyId) {
		return { opponentId: designated, characters, rng };
	}
	const previous = [...career.campaigns]
		.reverse()
		.find(
			(entry) =>
				entry.electionId === campaign.electionId &&
				entry.status !== 'running' &&
				entry.opponentId !== null
		);
	if (previous?.opponentId && fits(previous.opponentId)) {
		return { opponentId: previous.opponentId, characters, rng };
	}
	const rivals = sortedIds(characters).filter(
		(id) => characters[id]?.tags.includes('rival') === true && fits(id)
	);
	if (rivals.length > 0) {
		const draw = nextInt(rng, 0, rivals.length - 1);
		return { opponentId: rivals[draw.value]!, characters, rng: draw.rng };
	}
	const partyId = duel
		? null
		: ([...content.partyIds]
				.filter((id) => id !== player.partyId)
				.sort(
					(left, right) =>
						(world.parties[right]?.strength ?? 0) - (world.parties[left]?.strength ?? 0)
				)[0] ?? null);
	// Âgé d'au moins l'âge requis dès aujourd'hui, et assez jeune pour rester éligible au scrutin.
	const minAge = Math.min(definition.minAge + 2, content.balance.campaigns.opponentMaxAge - 12);
	const maxAge = Math.max(minAge, Math.min(60, content.balance.campaigns.opponentMaxAge - 12));
	const generated = generatePerson(
		{
			tags: ['politician', 'rival'],
			epithet: null,
			renewal: null,
			partyId,
			minAge,
			maxAge,
			successorOf: null
		},
		turn,
		characters,
		rng,
		content
	);
	return {
		opponentId: generated.character.id,
		characters: { ...characters, [generated.character.id]: generated.character },
		rng: generated.rng
	};
}

export function campaignPoll(
	campaign: Campaign,
	player: PlayerState,
	world: WorldState,
	mandates: readonly MandateInstance[],
	content: Content,
	characters: Readonly<Record<string, Character>> = {},
	campaigns: readonly Campaign[] = [],
	pollingCompetence: number | null = null
): { readonly min: number; readonly max: number } {
	const definition = content.elections[campaign.electionId];
	if (!definition) return { min: 0, max: 0 };
	// Intentions de vote nationales actuelles, sans aléa ; de l'adversaire, le
	// sondage ne connaît que les traits connus du joueur.
	const shares: BallotShare[] = content.partyIds.map((partyId) => ({
		partyId,
		percent: partyPollShare(partyId, world, content)
	}));
	const incumbent = activeMandates(mandates).some(
		(mandate) => mandate.mandateId === definition.grants
	);
	const local = contestSetting(definition, shares, world, characters, content);
	const entry = playerEntry(
		campaign,
		local.shares,
		incumbent,
		{
			player,
			career: { mandates, campaigns },
			characters,
			mayorId: world.commune?.mayorId ?? null,
			world
		},
		content,
		true
	);
	const drafts = contestDrafts(
		{
			definition,
			shares: local.shares,
			territory: player.territory,
			entry,
			incumbent: local.incumbent
		},
		content
	);
	const mine = drafts.findIndex((draft) =>
		campaign.role === 'head' ? draft.player : !draft.player && draft.partyId === campaign.partyId
	);
	if (mine < 0) return { min: 0, max: 0 };
	// Un collaborateur qui sonde l'électorat resserre la fourchette selon sa compétence.
	const volatility = Math.round(
		contestVolatility(definition, content) *
			(pollingCompetence === null ? 1 : Math.max(0.25, 1 - pollingCompetence / 150))
	);
	const share = (sign: 1 | -1): number => {
		const weights = drafts.map((draft, index) =>
			Math.max(1, draft.weight + (index === mine ? sign : -sign) * volatility)
		);
		return Math.round(perMille(weights)[mine]! / 10);
	};
	return { min: share(-1), max: share(1) };
}

/** Parties de l'état touchées par les échéances de fin de trimestre. */
export interface DeadlineParts {
	readonly world: WorldState;
	readonly player: PlayerState;
	readonly resources: Resources;
	readonly characters: Readonly<Record<string, Character>>;
	readonly relationships: Readonly<Record<string, Relationship>>;
	readonly career: CareerParts;
}

export interface FrontierDeadlines extends DeadlineParts {
	readonly rng: RngState;
	readonly record: DeadlinesRecord;
}

/**
 * Remboursement forfaitaire des frais de campagne après un scrutin : versé si la
 * candidature a été jugée (victoire, défaite ou retrait entre les tours) avec au
 * moins `refundMinPercent` des voix au premier tour ; jamais après une
 * invalidation, ni au colistier (la liste de son parti en a la charge).
 */
export function campaignRefund(
	definition: ElectionDefinition,
	status: CampaignStatus,
	firstRoundPercent: number | null,
	content: Content
): number {
	if (status !== 'won' && status !== 'lost' && status !== 'withdrawn') return 0;
	if (
		firstRoundPercent === null ||
		firstRoundPercent < content.balance.campaigns.refundMinPercent
	) {
		return 0;
	}
	return definition.campaignRefundCents ?? 0;
}

/**
 * Remboursement d'une candidature jugée, d'après son procès-verbal : premier
 * tour du joueur, rien pour un colistier (P3-29). Sert aussi au journal.
 */
export function campaignRefundFor(
	campaign: Campaign,
	status: CampaignStatus,
	ballots: readonly Ballot[],
	content: Content
): number {
	const definition = content.elections[campaign.electionId];
	const report = ballots.find((entry) => entry.ballotId === campaign.ballotId)?.report;
	if (!definition || !report || campaign.role === 'colistier') return 0;
	return campaignRefund(definition, status, playerFirstRoundPercent(report), content);
}

/**
 * Échéances de la fin du trimestre `turn` (T), dans un ordre fixe : préparation
 * passive et stress des campagnes en cours, fins de mandats liées aux scrutins
 * du trimestre, puis scrutins dans l'ordre du catalogue — parts des partis,
 * puis candidature du joueur revalidée et jugée —, puis échéances suivantes.
 * Un changement de gouvernement met fin aux mandats qui en dépendent. Une
 * défaite n'est jamais terminale.
 */
export function resolveDeadlines(
	parts: DeadlineParts,
	turn: Turn,
	rng: RngState,
	content: Content
): FrontierDeadlines {
	const balance = content.balance.elections;
	const campaignBalance = content.balance.campaigns;
	const { minPartyStrength, maxPartyStrength } = content.balance.world;
	let currentWorld = parts.world;
	let player = parts.player;
	const resources: Record<ResourceId, number> = { ...parts.resources };
	let career = parts.career;
	let characters = parts.characters;
	let relationships = parts.relationships;
	let currentRng = rng;
	const people: PeopleChange[] = [];

	// 0. Investitures demandées ce trimestre : décision unique et seedée (P3-30).
	const investiture = resolveInvestitures(
		career,
		player,
		resources.influence,
		turn,
		currentRng,
		content,
		currentWorld
	);
	career = investiture.career;
	currentRng = investiture.rng;
	const investitures = investiture.resolved;

	// 0 ter. Carrière partisane : promotion de cadre, congrès du parti (P3-34).
	const party = resolvePartyCareer(
		player,
		currentWorld,
		resources.influence,
		turn,
		currentRng,
		content,
		congressRivalPoints(currentWorld, characters, player, turn, content)
	);
	player = party.player;
	currentRng = party.rng;

	// 0 bis. Campagnes en cours : préparation passive et exposition (stress).
	const running = runningCampaigns(career.campaigns);
	if (running.length > 0) {
		career = {
			...career,
			campaigns: career.campaigns.map((campaign) =>
				campaign.status === 'running'
					? { ...campaign, preparation: campaign.preparation + campaignBalance.passivePreparation }
					: campaign
			)
		};
		player = {
			...player,
			stress: Math.min(GAUGE_MAX, player.stress + campaignBalance.stressPerTurn * running.length)
		};
	}

	// 0 quinquies. Commune (B-32) : départ du maire en cours de mandat, succession.
	const succession = resolveSuccession(
		{ world: currentWorld, player, career, characters, relationships },
		turn,
		currentRng.seed,
		content
	);
	currentWorld = succession.world;
	career = succession.career;
	characters = succession.characters;
	const successionChanges = succession.changes;

	// 0 bis. Adversaires : attribués ou remplacés si l'adversaire a quitté la vie publique.
	for (const campaign of runningCampaigns(career.campaigns)) {
		const current = campaign.opponentId ? characters[campaign.opponentId] : undefined;
		// Le maire qui ne se représente pas laisse la place d'adversaire (B-32).
		const retiring =
			current !== undefined &&
			currentWorld.commune?.mayorStandsDown === true &&
			current.id === currentWorld.commune.mayorId &&
			anchoredContest(content.elections[campaign.electionId]!);
		if (current && current.status === 'active' && !retiring) continue;
		const assigned = assignOpponent(
			campaign,
			career,
			characters,
			player,
			currentWorld,
			turn + 1,
			currentRng,
			content
		);
		characters = assigned.characters;
		currentRng = assigned.rng;
		career = {
			...career,
			campaigns: career.campaigns.map((entry) =>
				entry.campaignId === campaign.campaignId
					? { ...entry, opponentId: assigned.opponentId }
					: entry
			)
		};
		const met = meet(relationships, assigned.opponentId, turn + 1);
		relationships = met.relationships;
		if (met.change) people.push(met.change);
	}

	const due = content.electionIds.flatMap((electionId) => {
		const ballot = career.ballots.find(
			(entry) =>
				entry.electionId === electionId && entry.status === 'scheduled' && entry.turn === turn
		);
		return ballot ? [ballot] : [];
	});
	// Ouverture des campagnes du trimestre suivant (B-32) : grands partis, maire qui raccroche.
	const opening = (): { career: CareerParts; world: WorldState } => {
		const opened = openCampaignsAt(
			career.ballots,
			currentWorld,
			characters,
			turn + 1,
			currentRng.seed,
			content
		);
		return { career: { ...career, ballots: opened.ballots }, world: opened.world };
	};
	if (due.length === 0) {
		return {
			player,
			resources,
			characters,
			relationships,
			rng: currentRng,
			...opening(),
			record: {
				mandates: [...investiture.changes, ...party.changes, ...successionChanges],
				ballots: [],
				campaigns: [],
				people,
				runoffs: [],
				investitures
			}
		};
	}

	const mandateChanges: PoliticalChange[] = [
		...investiture.changes,
		...party.changes,
		...successionChanges
	];
	const campaignRecords: DeadlinesRecord['campaigns'][number][] = [];
	const runoffs: string[] = [];

	// 1. Fins de mandats : un mandat arrive à terme au scrutin de son élection.
	const dueElections = new Set(due.map((ballot) => ballot.electionId));
	const outgoing = new Set(
		activeMandates(career.mandates)
			.filter((mandate) => dueElections.has(content.mandates[mandate.mandateId]?.election ?? ''))
			.map((mandate) => mandate.mandateId)
	);
	const terms = endMandates(
		career.mandates,
		(mandate) => dueElections.has(content.mandates[mandate.mandateId]?.election ?? ''),
		'term',
		turn
	);
	career = { ...career, mandates: terms.mandates };
	mandateChanges.push(...terms.changes);

	// 2. Scrutins.
	const ballotRecords: DeadlinesRecord['ballots'][number][] = [];
	for (const ballot of due) {
		const definition = content.elections[ballot.electionId]!;
		const weights = content.partyIds.map((partyId) => {
			const strength = currentWorld.parties[partyId]?.strength ?? minPartyStrength;
			let noise = 0;
			if (balance.voteVolatility > 0) {
				const draw = nextInt(currentRng, -balance.voteVolatility, balance.voteVolatility);
				currentRng = draw.rng;
				noise = draw.value;
			}
			return { partyId, weight: Math.max(1, strength + noise) };
		});
		const shares = percentages(weights);
		const winnerPartyId = shares[0]!.partyId;
		const governingBefore = currentWorld.governingPartyId;

		const parties = { ...currentWorld.parties };
		const shift = (partyId: string, delta: number): void => {
			const party = parties[partyId];
			if (!party || delta === 0) return;
			parties[partyId] = {
				...party,
				strength: Math.min(maxPartyStrength, Math.max(minPartyStrength, party.strength + delta))
			};
		};
		shift(winnerPartyId, balance.momentum);
		let governingAfter = governingBefore;
		let stability = currentWorld.indicators.stability;
		if (definition.decidesGovernment) {
			if (winnerPartyId !== governingBefore) {
				governingAfter = winnerPartyId;
				stability = Math.min(GAUGE_MAX, Math.max(GAUGE_MIN, balance.newGovernmentStability));
			}
		} else if (winnerPartyId !== governingBefore) {
			// Élection intermédiaire perdue : le gouvernement en paie le prix.
			shift(governingBefore, -balance.momentum);
		}
		currentWorld = {
			...currentWorld,
			parties,
			governingPartyId: governingAfter,
			// Usure du pouvoir (B-23) : le compteur repart à l'alternance.
			governingSince: governingAfter !== governingBefore ? turn : currentWorld.governingSince,
			indicators: { ...currentWorld.indicators, stability }
		};
		if (governingAfter !== governingBefore) {
			const fallen = endMandates(
				career.mandates,
				(mandate) => content.mandates[mandate.mandateId]?.endsWithGovernment === true,
				'government_change',
				turn
			);
			career = { ...career, mandates: fallen.mandates };
			mandateChanges.push(...fallen.changes);
		}

		// Procès-verbal du territoire du joueur (P3-29) : sa candidature,
		// revalidée au jour du scrutin, y figure ; sinon les seuls partis.
		const campaign =
			runningCampaigns(career.campaigns).find((entry) => entry.ballotId === ballot.ballotId) ??
			null;
		const issue = campaign
			? isIneligible(player, ballot.turn)
				? INELIGIBLE
				: eligibilityIssue(ballot, career, content)
			: null;
		// Municipales (B-32) : parts locales de la commune et maire sortant à la tête de sa liste.
		const local = contestSetting(definition, shares, currentWorld, characters, content);
		const entry =
			campaign && !issue
				? playerEntry(
						campaign,
						local.shares,
						outgoing.has(definition.grants),
						{
							player,
							career,
							characters,
							mayorId: currentWorld.commune?.mayorId ?? null,
							world: currentWorld
						},
						content
					)
				: null;
		const rules = contestRules(definition, player.territory, content);
		const contest = runFirstRound(
			{
				definition,
				shares: local.shares,
				territory: player.territory,
				entry,
				incumbent: local.incumbent
			},
			rules,
			currentRng,
			content
		);
		currentRng = contest.rng;
		const report = contest.report;
		// Nouveau maire dès le premier tour ; après un second tour, à la décision du joueur.
		if (local.anchored && currentWorld.commune && report.stage === 'final') {
			const elected = afterMunicipal(
				currentWorld.commune,
				report,
				playerHeadsWinner(report),
				characters,
				turn,
				currentRng.seed,
				content
			);
			currentWorld = { ...currentWorld, commune: elected.commune };
			characters = elected.characters;
		}
		if (campaign && report.stage === 'runoff_pending') {
			runoffs.push(campaign.campaignId);
		} else if (campaign) {
			const settled = settleCampaign(
				{ player, resources, career, characters, relationships },
				campaign,
				issue ? null : report,
				issue,
				turn,
				content
			);
			({ player, career, relationships } = settled.parts);
			Object.assign(resources, settled.parts.resources);
			mandateChanges.push(...settled.mandates);
			people.push(...settled.people);
			campaignRecords.push(settled.record);
		}

		// Scrutin tenu, puis échéance suivante un cycle plus tard.
		const held = career.ballots.map((entry) =>
			entry.ballotId === ballot.ballotId
				? { ...entry, status: 'held' as const, shares, winnerPartyId, report }
				: entry
		);
		career = {
			...career,
			ballots: [
				...held,
				newBallot(held, ballot.electionId, turn + definition.cycleTurns, false, content)
			]
		};
		ballotRecords.push({
			ballotId: ballot.ballotId,
			electionId: ballot.electionId,
			winnerPartyId,
			governingBefore,
			governingAfter
		});
	}

	// Déménagement (B-35) : le dauphin adoubé brigue l'ancienne mairie au même scrutin.
	if (due.some((ballot) => anchoredContest(content.elections[ballot.electionId]!))) {
		const dauphin = settleDauphin(
			{ player, characters, relationships },
			turn,
			currentRng.seed,
			content
		);
		player = dauphin.player;
		relationships = dauphin.relationships;
		if (dauphin.influence > 0) resources.influence += dauphin.influence;
		mandateChanges.push(...dauphin.changes);
	}

	return {
		...opening(),
		player,
		resources,
		characters,
		relationships,
		rng: currentRng,
		record: {
			mandates: mandateChanges,
			ballots: ballotRecords,
			campaigns: campaignRecords,
			people,
			runoffs,
			investitures
		}
	};
}

// ---------------------------------------------------------------------------
// Commune : parts locales, maire sortant, succession (B-32)
// ---------------------------------------------------------------------------

/**
 * Cadre d'un scrutin sur le territoire du joueur : aux municipales, parts
 * locales de la commune (poids local de chaque parti) et maire sortant à la
 * tête de la liste de son parti ; ailleurs, les parts nationales.
 */
export function contestSetting(
	definition: ElectionDefinition,
	shares: readonly BallotShare[],
	world: Pick<WorldState, 'commune'>,
	characters: Readonly<Record<string, Character>>,
	content: Content
): {
	anchored: boolean;
	shares: BallotShare[];
	incumbent: { id: string; partyId: string | null; bonus: number } | null;
} {
	if (!anchoredContest(definition))
		return { anchored: false, shares: [...shares], incumbent: null };
	const mayor = runningMayor(world.commune, characters);
	return {
		anchored: true,
		shares: localShares(shares, world.commune),
		incumbent: mayor
			? { id: mayor.id, partyId: mayor.partyId, bonus: content.balance.campaigns.incumbentBonus }
			: null
	};
}

/**
 * Parts de sièges qu'une liste peut espérer aux municipales, en % : la prime
 * majoritaire plus sa part si son parti est en tête localement, sinon sa part.
 * Sert à borner le pire rang d'un colistier (`colistierRank`).
 */
export function listHopePercent(
	definition: ElectionDefinition,
	partyId: string,
	world: WorldState,
	content: Content
): number | null {
	const national = content.partyIds.map((id) => ({
		partyId: id,
		percent: partyShareOf(world, id)
	}));
	if (!anchoredContest(definition)) return partyShareOf(world, partyId);
	// Un grand parti a des places à revendre : le débutant peut être relégué loin.
	if (bigPartyIds(world, content).includes(partyId)) return null;
	const local = localShares(national, world.commune);
	const share = local.find((entry) => entry.partyId === partyId)?.percent ?? 0;
	const leads = local[0]?.partyId === partyId;
	const bonus = definition.bonusSeatsPercent;
	return leads ? Math.round(bonus + (share * (100 - bonus)) / 100) : share;
}

/** Siège du joueur dans la majorité municipale (hors mairie) et son rang sur la liste élue. */
function majorityCouncillor(
	career: Pick<CareerParts, 'mandates' | 'campaigns' | 'ballots'>,
	definition: ElectionDefinition
): { rank: number } | null {
	const active = activeMandates(career.mandates);
	if (
		definition.headGrant &&
		active.some((mandate) => mandate.mandateId === definition.headGrant)
	) {
		return null;
	}
	const seat = active.find(
		(mandate) => mandate.mandateId === definition.grants && mandate.side === 'majority'
	);
	if (!seat) return null;
	const won = [...career.campaigns]
		.reverse()
		.find((campaign) => campaign.electionId === definition.id && campaign.status === 'won');
	const report = won
		? career.ballots.find((ballot) => ballot.ballotId === won.ballotId)?.report
		: null;
	return { rank: report?.playerRank ?? won?.listRank ?? Number.MAX_SAFE_INTEGER };
}

/** Score du joueur pour succéder au maire, ou `null` s'il ne siège pas dans la majorité. */
export function playerSuccessionScore(
	parts: {
		readonly world: Pick<WorldState, 'commune'>;
		readonly player: PlayerState;
		readonly career: Pick<CareerParts, 'mandates' | 'campaigns' | 'ballots'>;
		readonly relationships: Readonly<Record<string, Relationship>>;
	},
	content: Content
): number | null {
	const commune = parts.world.commune;
	const definition = Object.values(content.elections).find((entry) => anchoredContest(entry));
	if (!commune || !definition || commune.mayorId === null) return null;
	const seat = majorityCouncillor(parts.career, definition);
	if (!seat) return null;
	return successionScore(
		seat.rank,
		seatsFor(definition, parts.player.territory, content),
		parts.player.supports[content.balance.campaigns.apparatusGroup] ?? 0,
		parts.relationships[commune.mayorId]?.attitude ?? 0,
		commune.successorClaim,
		content
	);
}

/**
 * Départ du maire en cours de mandat (retraite, Sénat, décès) : le conseil élit
 * le membre de la majorité le mieux placé, le joueur s'il y siège et devance le
 * premier adjoint, sinon ce dernier, un nouveau venu du parti du maire. Rien à
 * l'approche d'une municipale (`departureQuietTurns`).
 */
function resolveSuccession(
	parts: {
		readonly world: WorldState;
		readonly player: PlayerState;
		readonly career: CareerParts;
		readonly characters: Readonly<Record<string, Character>>;
		readonly relationships: Readonly<Record<string, Relationship>>;
	},
	turn: Turn,
	seed: string,
	content: Content
): {
	world: WorldState;
	career: CareerParts;
	characters: Readonly<Record<string, Character>>;
	changes: PoliticalChange[];
} {
	const unchanged = { ...parts, changes: [] };
	const commune = parts.world.commune;
	const rules = content.territory.commune;
	const definition = Object.values(content.elections).find((entry) => anchoredContest(entry));
	if (!commune || !rules || !definition || commune.mayorId === null) return unchanged;
	const next = scheduledBallot(parts.career.ballots, definition.id);
	const reason = mayorDeparture(commune, parts.characters, turn, next?.turn ?? null, seed, content);
	if (reason === null) return unchanged;
	const departedId = commune.mayorId;
	const departed = parts.characters[departedId]!;
	let characters: Readonly<Record<string, Character>> =
		departed.status === 'active' && reason !== 'senate'
			? {
					...parts.characters,
					[departedId]: {
						...departed,
						status: reason === 'dead' ? 'dead' : 'retired',
						leftTurn: turn + 1
					}
				}
			: parts.characters;
	const score = playerSuccessionScore(parts, content);
	let career = parts.career;
	const changes: PoliticalChange[] = [];
	let world: WorldState;
	let rng = createRng(`${seed}#successeur#${turn}`);
	const rival = nextInt(rng, rules.succession.rival.min, rules.succession.rival.max);
	rng = rival.rng;
	if (score !== null && score >= commune.rivalClaim && definition.headGrant) {
		const granted = applyCareerEffect(
			{ op: 'grantMandate', mandate: definition.headGrant },
			career,
			turn + 1,
			null,
			content,
			parts.player
		);
		career = granted.parts;
		changes.push(...granted.changes);
		world = {
			...parts.world,
			commune: {
				...commune,
				mayorId: null,
				mayorPartyId: parts.player.partyId,
				mayorSince: turn + 1,
				partySince: heldSince(commune, parts.player.partyId, turn + 1),
				successorClaim: 0,
				rivalClaim: rival.value
			}
		};
		changes.unshift({
			kind: 'mayorSuccession',
			departedId,
			reason,
			successorId: null,
			playerScore: score,
			rivalScore: commune.rivalClaim
		});
		return { world, career, characters, changes };
	}
	const deputy = generatePerson(
		{
			tags: ['politician', 'mayor'],
			epithet: null,
			renewal: null,
			partyId: commune.mayorPartyId,
			minAge: rules.mayorAge.min,
			maxAge: rules.mayorAge.max,
			successorOf: departedId
		},
		turn + 1,
		characters,
		rng,
		content
	);
	characters = { ...characters, [deputy.character.id]: deputy.character };
	world = {
		...parts.world,
		commune: {
			...commune,
			mayorId: deputy.character.id,
			mayorSince: turn + 1,
			successorClaim: 0,
			rivalClaim: rival.value
		}
	};
	changes.push({
		kind: 'mayorSuccession',
		departedId,
		reason,
		successorId: deputy.character.id,
		playerScore: score,
		rivalScore: commune.rivalClaim
	});
	return { world, career, characters, changes };
}

// ---------------------------------------------------------------------------
// Procès-verbal et second tour (P3-29)
// ---------------------------------------------------------------------------

/** Mandats locaux comptés comme appui des grands électeurs (sénatoriales). */
function localMandates(mandates: readonly MandateInstance[], content: Content): number {
	return activeMandates(mandates).filter((mandate) => {
		const election = content.mandates[mandate.mandateId]?.election;
		const scope = election ? content.elections[election]?.scope : undefined;
		return scope === 'local' || scope === 'regional';
	}).length;
}

/**
 * Entrée du joueur au procès-verbal : score de campagne de la tête de liste
 * (prime des grands électeurs aux sénatoriales), ou renfort de la liste du
 * colistier par sa préparation et sa popularité ; adversaire nommé et sa force.
 */
export function playerEntry(
	campaign: Campaign,
	shares: readonly BallotShare[],
	incumbent: boolean,
	parts: {
		readonly player: PlayerState;
		readonly career: Pick<CareerParts, 'mandates' | 'campaigns'>;
		readonly characters: Readonly<Record<string, Character>>;
		/** Maire sortant (B-32), prime du sortant quand il est l'adversaire nommé. */
		readonly mayorId?: string | null;
		/** Rivaux incarnés (B-33) : le poids du rival nommé pèse sur sa force. */
		readonly world?: Pick<WorldState, 'rivals'>;
	},
	content: Content,
	knownOnly = false
): PlayerEntry {
	const definition = content.elections[campaign.electionId]!;
	const balance = content.balance.campaigns;
	const contests = content.balance.elections.contests;
	const partyPercent = shares.find((share) => share.partyId === campaign.partyId)?.percent ?? 0;
	const anchored = anchoredContest(definition);
	// Parachuté (B-35) : ni prime de sortant, ni toute sa popularité, et « il ne connaît pas la ville ».
	const relocation = content.territory.relocation;
	const parachuted = relocation !== undefined && parachutedFor(parts.player, campaign, content);
	const seated = incumbent && !parachuted;
	const known = parachuted
		? {
				...parts.player,
				popularity: Math.round((parts.player.popularity * relocation.popularityKeptPercent) / 100)
			}
		: parts.player;
	const stranger = parachuted && campaign.role === 'head' ? relocation.parachutePenalty : 0;
	// Aux municipales (B-32), la préparation du colistier pèse comme celle d'une tête de liste.
	const preparationPercent = anchored
		? contests.local.headPreparationPercent
		: balance.preparationWeightPercent;
	const weight =
		campaign.role === 'colistier'
			? (Math.min(campaign.preparation, balance.preparationCap) *
					preparationPercent *
					contests.colistierPreparationPercent) /
					10000 +
				(parts.player.popularity * contests.colistierPopularityPercent) / 100
			: (anchored
					? localHeadScore(campaign, known, seated, content)
					: campaignScore(
							campaign,
							known.popularity,
							parts.player.activists,
							partyPercent,
							seated,
							content
						) +
						(definition.system === 'senate'
							? contests.grandElectorBonus * localMandates(parts.career.mandates, content)
							: 0)) - stranger;
	const opponent = campaign.opponentId ? parts.characters[campaign.opponentId] : undefined;
	const strength = opponent
		? opponentStrength(campaign, parts.characters, parts.career.campaigns, content, knownOnly) +
			localRivalModifier(parts.player.territory, campaign.electionId, content) +
			rivalOpponentBonus(parts.world, opponent.id, content)
		: 0;
	return {
		campaign,
		weight,
		opponent: opponent
			? {
					id: opponent.id,
					partyId: opponent.partyId,
					// Aux municipales, la valeur propre de la tête adverse (expérience, traits,
					// taille de la commune, prime du maire sortant) s'ajoute au poids local de sa liste.
					weight: anchored
						? strength -
							definition.rivalStrength +
							(opponent.id === parts.mayorId ? balance.incumbentBonus : 0)
						: strength
				}
			: null
	};
}

/**
 * Campagne d'une tête de liste aux municipales (B-32) : une part de sa
 * popularité et de sa préparation plafonnée, la prime du sortant, moins la
 * pénalité de mobilisation. S'ajoute au poids local de son parti s'il est investi.
 */
export function localHeadScore(
	campaign: Campaign,
	player: Pick<PlayerState, 'popularity' | 'activists'>,
	incumbent: boolean,
	content: Content
): number {
	const balance = content.balance.campaigns;
	const local = content.balance.elections.contests.local;
	return (
		Math.round(
			(player.popularity * local.headPopularityPercent +
				Math.min(campaign.preparation, balance.preparationCap) * local.headPreparationPercent) /
				100 +
				(incumbent ? balance.incumbentBonus : 0)
		) -
		Math.round(
			(mobilizationPenalty(campaign, player.activists, content) * local.mobilizationPercent) / 100
		)
	);
}

/** Parties de l'état touchées par le jugement d'une candidature. */
export interface SettleParts {
	readonly player: PlayerState;
	readonly resources: Readonly<Record<ResourceId, number>>;
	readonly career: CareerParts;
	readonly characters: Readonly<Record<string, Character>>;
	readonly relationships: Readonly<Record<string, Relationship>>;
}

/**
 * Juge une candidature d'après le procès-verbal définitif (ou son
 * invalidation) : mandats (siège de majorité ou d'opposition, mairie pour la
 * tête de la liste victorieuse), influence, stress, remboursement forfaitaire,
 * avance personnelle et rivalité. `turn` est le trimestre du résultat.
 */
export function settleCampaign(
	parts: SettleParts,
	campaign: Campaign,
	report: BallotReport | null,
	issue: string | null,
	turn: Turn,
	content: Content
): {
	parts: SettleParts;
	mandates: PoliticalChange[];
	people: PeopleChange[];
	record: DeadlinesRecord['campaigns'][number];
} {
	const definition = content.elections[campaign.electionId]!;
	const balance = content.balance.campaigns;
	const ballotTurn =
		parts.career.ballots.find((entry) => entry.ballotId === campaign.ballotId)?.turn ?? turn;
	let { player, career, relationships } = parts;
	const resources: Record<ResourceId, number> = { ...parts.resources };
	const mandates: PoliticalChange[] = [];
	const people: PeopleChange[] = [];
	const own = report?.contestants.find((contestant) => contestant.player);
	const status: Exclude<CampaignStatus, 'running'> =
		issue !== null || report === null
			? 'disqualified'
			: own?.status === 'withdrawn'
				? 'withdrawn'
				: report.playerElected
					? 'won'
					: 'lost';
	const playerPercent = status === 'disqualified' ? null : playerFinalPercent(report!);
	const firstRound =
		status === 'disqualified' || campaign.role === 'colistier'
			? null
			: playerFirstRoundPercent(report!);
	if (status === 'won') {
		const side = playerSide(report!);
		const grants: { mandate: string; side: MandateInstance['side'] }[] = [
			{ mandate: definition.grants, side }
		];
		if (definition.headGrant && playerHeadsWinner(report!)) {
			grants.push({ mandate: definition.headGrant, side: null });
		}
		for (const grant of grants) {
			const granted = applyCareerEffect(
				{ op: 'grantMandate', mandate: grant.mandate },
				career,
				turn,
				null,
				content,
				player
			);
			career = {
				...granted.parts,
				mandates: granted.parts.mandates.map((mandate, index) =>
					index === granted.parts.mandates.length - 1 &&
					granted.parts.mandates.length > career.mandates.length
						? { ...mandate, side: grant.side }
						: mandate
				)
			};
			mandates.push(...granted.changes);
		}
		resources.influence += balance.victoryInfluence;
	} else if (status === 'lost' || status === 'withdrawn') {
		// Une défaite coûte, mais fait connaître : la carrière continue.
		resources.influence += balance.defeatInfluence;
		if (status === 'lost') {
			player = { ...player, stress: Math.min(GAUGE_MAX, player.stress + balance.defeatStress) };
		}
	}
	// Frais de campagne remboursés au forfait à partir d'un score minimal au premier tour.
	resources.politicalBudgetCents += campaignRefund(definition, status, firstRound, content);
	// La rivalité laisse des traces : attitude en baisse et souvenir daté.
	const opponent = campaign.opponentId ? parts.characters[campaign.opponentId] : undefined;
	if (opponent && status !== 'disqualified') {
		const outcome = addRelation(
			relationships,
			opponent,
			balance.rivalryAttitude,
			`${definition.label} (${formatTurn(ballotTurn)}) : votre ${status === 'won' ? 'victoire' : 'défaite'}.`,
			Math.max(turn, ballotTurn + 1),
			content
		);
		relationships = outcome.relationships;
		people.push(...outcome.changes);
	}
	career = {
		...career,
		campaigns: career.campaigns.map((entry) =>
			entry.campaignId === campaign.campaignId
				? { ...entry, status, playerPercent, reason: issue, resultTurn: turn }
				: entry
		)
	};
	// Avance personnelle (P3-23) : rendue à partir d'un score minimal, perdue sinon.
	const scored = playerPercent ?? 0;
	const repaid =
		campaign.advanceCents > 0 &&
		status !== 'disqualified' &&
		scored >= balance.advanceRepayMinPercent;
	if (repaid) resources.personalCashCents += campaign.advanceCents;
	return {
		parts: { player, resources, career, characters: parts.characters, relationships },
		mandates,
		people,
		record: {
			campaignId: campaign.campaignId,
			opponentId: campaign.opponentId,
			status,
			playerPercent,
			reason: issue,
			advance: campaign.advanceCents > 0 ? { cents: campaign.advanceCents, repaid } : null
		}
	};
}

/** Candidature dont le second tour attend la décision du joueur, la plus ancienne d'abord. */
export function pendingRunoff(
	parts: Pick<CareerParts, 'campaigns' | 'ballots'>
): { campaign: Campaign; ballot: Ballot; report: BallotReport } | null {
	for (const campaign of runningCampaigns(parts.campaigns)) {
		const ballot = parts.ballots.find((entry) => entry.ballotId === campaign.ballotId);
		if (ballot?.report?.stage === 'runoff_pending') {
			return { campaign, ballot, report: ballot.report };
		}
	}
	return null;
}

/** Raison pour laquelle cette décision d'entre-deux-tours est impossible, ou `null`. */
export function runoffIssue(
	decision: RunoffDecision,
	campaignIdValue: string | null,
	parts: Pick<CareerParts, 'campaigns' | 'ballots'>,
	player: Pick<PlayerState, 'territory' | 'partyId'>,
	content: Content,
	partnerId: string | null = null
): string | null {
	const pending = pendingRunoff(parts);
	if (!pending || (campaignIdValue !== null && pending.campaign.campaignId !== campaignIdValue)) {
		return 'Aucun second tour n’attend votre décision.';
	}
	const definition = content.elections[pending.campaign.electionId]!;
	const rules = contestRules(definition, player.territory, content);
	const own = pending.report.contestants.find((contestant) => contestant.player);
	if (decision === 'maintain' && own?.status !== 'qualified') {
		return rules.system === 'single'
			? 'Il faut 12,5 % des inscrits pour se maintenir.'
			: 'Il faut 10 % des suffrages pour se maintenir.';
	}
	if (decision === 'merge') {
		if (rules.mergePerMille <= 0) return 'Aucune fusion possible à ce scrutin.';
		if (!canMerge(pending.report, rules))
			return 'Il faut 5 % des suffrages et une liste qualifiée.';
		// La proximité ne dépend ni des relations ni du monde : appréciation sans eux.
		const offers = mergeOffers(
			pending.report,
			{ playerPartyId: player.partyId, world: { parties: {} }, relationships: {} },
			content
		);
		if (partnerId === null) {
			return offers.some((offer) => offer.issue === null)
				? null
				: 'Aucune liste qualifiée n’accepterait de négocier.';
		}
		const offer = offers.find((entry) => entry.contestantId === partnerId);
		if (!offer) return 'Cette liste ne dispute pas le second tour.';
		if (offer.issue) return offer.issue;
	}
	return null;
}

/** Soutiens perdus par une fusion : veto du parti bravé, alliance contre-nature acceptée. */
function mergeSupportDeltas(
	attempt: MergeAttempt,
	content: Content
): { group: string; value: number }[] {
	const rules = content.balance.elections.contests.merge;
	const deltas: { group: string; value: number }[] = [];
	if (attempt.forbidden && rules.vetoApparatus > 0) {
		deltas.push({ group: content.balance.campaigns.apparatusGroup, value: -rules.vetoApparatus });
	}
	if (
		attempt.accepted &&
		attempt.proximity === 'against_nature' &&
		rules.againstNatureActivists > 0
	) {
		deltas.push({ group: rules.activistsGroup, value: -rules.againstNatureActivists });
	}
	return deltas;
}

/**
 * Second tour après la décision du joueur (choix de l'événement
 * d'entre-deux-tours) : réponse de la liste sollicitée en cas de fusion
 * (une seule tentative), procès-verbal définitif, puis jugement de la
 * candidature au trimestre courant. Sans second tour en attente, rien.
 */
export function resolveRunoff(
	parts: SettleParts,
	decision: RunoffDecision,
	campaignIdValue: string | null,
	turn: Turn,
	rng: RngState,
	content: Content,
	merge: { readonly partnerId: string | null; readonly world: MergeContext['world'] } | null = null
): {
	parts: SettleParts;
	rng: RngState;
	politics: PoliticalChange[];
	people: PeopleChange[];
	supports: { group: string; value: number }[];
} {
	const partnerId = merge?.partnerId ?? null;
	if (
		runoffIssue(decision, campaignIdValue, parts.career, parts.player, content, partnerId) ||
		(decision === 'merge' && partnerId === null)
	) {
		return { parts, rng, politics: [], people: [], supports: [] };
	}
	const pending = pendingRunoff(parts.career)!;
	const definition = content.elections[pending.campaign.electionId]!;
	const rules = contestRules(definition, parts.player.territory, content);
	let current = rng;
	let attempt: MergeAttempt | null = null;
	let deal: MergeDeal | null = null;
	if (decision === 'merge' && partnerId !== null) {
		const offer = mergeOffers(
			pending.report,
			{
				playerPartyId: parts.player.partyId,
				world: merge!.world,
				relationships: parts.relationships
			},
			content
		).find((entry) => entry.contestantId === partnerId)!;
		const answer = drawMerge(offer, current);
		current = answer.rng;
		attempt = {
			partnerId,
			partyId: offer.partyId,
			proximity: offer.proximity,
			forbidden: offer.forbidden,
			accepted: answer.accepted
		};
		deal = {
			partnerId,
			accepted: answer.accepted,
			retentionPercent:
				offer.proximity === 'against_nature'
					? content.balance.elections.contests.merge.againstNatureRetentionPercent
					: content.balance.elections.contests.mergeRetentionPercent
		};
	}
	const second = runSecondRound(pending.report, rules, decision, current, content, deal);
	const career: CareerParts = {
		...parts.career,
		ballots: parts.career.ballots.map((entry) =>
			entry.ballotId === pending.ballot.ballotId ? { ...entry, report: second.report } : entry
		)
	};
	const settled = settleCampaign(
		{ ...parts, career },
		pending.campaign,
		second.report,
		null,
		turn,
		content
	);
	return {
		parts: settled.parts,
		rng: second.rng,
		politics: [
			{
				kind: 'runoff',
				campaignId: pending.campaign.campaignId,
				decision,
				status: settled.record.status,
				playerPercent: settled.record.playerPercent,
				merge: attempt
			},
			...settled.mandates
		],
		people: settled.people,
		supports: attempt ? mergeSupportDeltas(attempt, content) : []
	};
}

// ---------------------------------------------------------------------------
// Investiture nationale (P3-30)
// ---------------------------------------------------------------------------

/** Raison pour laquelle le joueur ne peut demander l'investiture à cette échéance, ou `null`. */
export function investitureIssue(
	ballotIdValue: string,
	parts: CareerParts,
	player: PlayerState,
	turn: Turn,
	content: Content
): string | null {
	const ballot = parts.ballots.find((entry) => entry.ballotId === ballotIdValue);
	const definition = ballot ? content.elections[ballot.electionId] : undefined;
	if (!ballot || !definition) return 'Aucune élection programmée à cette date.';
	if (!definition.investiture) return 'Ce scrutin ne passe pas par une investiture nationale.';
	if (player.partyId === null) return 'Il faut être membre d’un parti.';
	if (parts.investitures.some((request) => request.ballotId === ballot.ballotId)) {
		return 'L’investiture a déjà été demandée pour ce scrutin.';
	}
	return candidacyIssue(ballotIdValue, parts, player, turn, content, 'head', true);
}

/** Facteur observable de l'appréciation d'une investiture. */
export interface InvestitureFactor {
	readonly label: string;
	readonly favorable: boolean;
}

/**
 * Appréciation d'une demande d'investiture : seuls des facteurs observables
 * (appareil, influence, mandats, ancrage, popularité, candidat mieux placé)
 * et une appréciation qualitative sont montrés ; la chance reste interne.
 */
export function investitureAppraisal(
	ballotIdValue: string,
	player: PlayerState,
	influence: number,
	mandates: readonly MandateInstance[],
	content: Content
): { chancePercent: number; label: string; factors: InvestitureFactor[] } {
	const rules = content.balance.campaigns.investiture;
	const apparatus = player.supports[content.balance.campaigns.apparatusGroup] ?? 0;
	const held = activeMandates(mandates).length;
	const local = localMandates(mandates, content) > 0;
	const rival =
		hashSeed(`${ballotIdValue}:${player.partyId ?? ''}`) % 100 < rules.rivalChancePercent;
	const score =
		(apparatus * rules.apparatusPercent +
			Math.min(100, influence) * rules.influencePercent +
			player.popularity * rules.popularityPercent) /
			100 +
		Math.min(rules.mandateCap, held * rules.mandatePoints) +
		(local ? rules.localPoints : 0) -
		(rival ? rules.rivalPenalty : 0) +
		// Un cadre, et plus encore le chef, accèdent mieux aux investitures (P3-34).
		(player.partyCareer?.rank === 'leader'
			? content.balance.partyCareer.leaderInvestitureBonus
			: player.partyCareer?.rank === 'cadre'
				? content.balance.partyCareer.cadreInvestitureBonus
				: 0);
	const chancePercent = Math.round(
		Math.min(rules.maxChancePercent, Math.max(rules.minChancePercent, score))
	);
	const factors: InvestitureFactor[] = [
		apparatus >= 50
			? { label: 'l’appareil vous soutient', favorable: true }
			: apparatus < 25
				? { label: 'l’appareil vous connaît mal', favorable: false }
				: { label: 'l’appareil reste partagé', favorable: apparatus >= 35 },
		influence >= 60
			? { label: 'une influence reconnue', favorable: true }
			: { label: 'une influence encore modeste', favorable: false },
		held > 0
			? { label: `${held} mandat(s) exercé(s)`, favorable: true }
			: { label: 'aucun mandat exercé', favorable: false },
		local
			? { label: 'un ancrage local', favorable: true }
			: { label: 'pas d’ancrage local', favorable: false },
		player.popularity >= 45
			? { label: 'une popularité solide', favorable: true }
			: { label: 'une popularité fragile', favorable: false },
		...(rival ? [{ label: 'un candidat mieux placé brigue la place', favorable: false }] : []),
		...(player.partyCareer?.rank === 'leader'
			? [{ label: 'vous dirigez le parti', favorable: true }]
			: player.partyCareer?.rank === 'cadre'
				? [{ label: 'vous êtes cadre du parti', favorable: true }]
				: [])
	];
	const label =
		chancePercent >= rules.supportedFrom
			? 'Candidature soutenue'
			: chancePercent >= rules.disputedFrom
				? 'Investiture disputée'
				: 'Investiture peu probable';
	return { chancePercent, label, factors };
}

/** Candidature de tête créée par une investiture accordée ou une dissidence. */
function headCampaign(
	parts: CareerParts,
	ballot: Ballot,
	partyId: string,
	invested: boolean,
	turn: Turn
): Campaign {
	return {
		campaignId: campaignId(parts.campaigns.length + 1),
		ballotId: ballot.ballotId,
		electionId: ballot.electionId,
		declaredTurn: turn,
		partyId,
		invested,
		preparation: 0,
		advanceCents: 0,
		opponentId: null,
		status: 'running',
		playerPercent: null,
		reason: null,
		role: 'head',
		listRank: 1,
		resultTurn: null
	};
}

/** Demande adressée au parti (investiture ou tête de liste), tranchée en fin de trimestre. */
function requestParty(
	parts: CareerParts,
	ballot: Ballot,
	partyId: string,
	turn: Turn
): { parts: CareerParts; changes: PoliticalChange[] } {
	const request: InvestitureRequest = {
		requestId: `investiture.${parts.investitures.length + 1}`,
		ballotId: ballot.ballotId,
		electionId: ballot.electionId,
		partyId,
		requestedTurn: turn,
		status: 'pending',
		resolvedTurn: null,
		reasons: []
	};
	return {
		parts: { ...parts, investitures: [...parts.investitures, request] },
		changes: [
			{
				kind: 'investiture',
				requestId: request.requestId,
				ballotId: ballot.ballotId,
				status: 'pending'
			}
		]
	};
}

/** Ce que la règle d'accès à la tête d'une liste municipale lit de la partie (B-32). */
export interface HeadContext {
	readonly ballot: Pick<Ballot, 'bigParties'>;
	readonly mandates: readonly MandateInstance[];
	readonly world: Pick<WorldState, 'parties' | 'commune'> | null;
}

/**
 * Raison pour laquelle le parti ne confie pas la tête de sa liste au joueur,
 * ou `null` : scrutin de liste sans investiture nationale et appui suffisant de
 * l'appareil. Aux municipales (B-32), le maire sortant du parti garde sa liste,
 * et un grand parti (figé à l'ouverture de la campagne) ne la confie pas à un
 * inconnu : il faut siéger au conseil municipal.
 */
export function listHeadIssue(
	electionId: string,
	player: Pick<PlayerState, 'supports' | 'partyId'>,
	content: Content,
	context: HeadContext | null = null
): string | null {
	const definition = content.elections[electionId];
	if (!definition) return `Élection inconnue : ${electionId}.`;
	if (player.partyId === null) return 'Il faut être membre du parti de la liste.';
	if (definition.investiture) return 'Ici, la tête de liste passe par l’investiture nationale.';
	if (context && localListElection(definition)) {
		const commune = context.world?.commune;
		if (
			commune &&
			commune.mayorId !== null &&
			!commune.mayorStandsDown &&
			commune.mayorPartyId === player.partyId
		) {
			return 'Le maire sortant, de votre parti, conduit la liste : la tête ne se libérera qu’à son départ.';
		}
		const big = ballotBigParties(context.ballot, context.world, content).includes(player.partyId);
		const sortant = activeMandates(context.mandates).some(
			(mandate) => mandate.mandateId === definition.grants
		);
		if (big && !sortant) {
			const party = content.parties[player.partyId]?.acronym ?? player.partyId;
			return `Grand parti, le ${party} ne confie pas sa liste à un inconnu : il faut siéger au conseil municipal.`;
		}
	}
	const apparatus = player.supports[content.balance.campaigns.apparatusGroup] ?? 0;
	const need = content.balance.campaigns.investitureMinApparatus;
	return apparatus >= need
		? null
		: `Il faut l’appui de l’appareil (${need}) ; vous en avez ${apparatus}.`;
}

/**
 * Place proposée sur la liste de son parti à un encarté qui n'en a pas la tête
 * (rattachement après un refus) : même calcul que pour une place demandée.
 * `null` si le scrutin n'a pas de listes sur le territoire du joueur.
 */
export function partyListOffer(
	ballot: Pick<Ballot, 'electionId'>,
	partyId: string,
	player: PlayerState,
	influence: number,
	world: WorldState | null,
	content: Content
): number | null {
	const definition = content.elections[ballot.electionId];
	if (!definition || !listSystem(effectiveSystem(definition, player.territory, content))) {
		return null;
	}
	return colistierRank(
		seatsFor(definition, player.territory, content),
		player,
		influence,
		partyId,
		content,
		world ? listHopePercent(definition, partyId, world, content) : null
	);
}

/**
 * Demandes en attente tranchées à la frontière (une seule fois, tirage seedé) :
 * accordée, la candidature investie est déposée ; refusée, les motifs
 * défavorables sont consignés et le choix suivra au trimestre suivant.
 */
function resolveInvestitures(
	career: CareerParts,
	player: PlayerState,
	influence: number,
	turn: Turn,
	rng: RngState,
	content: Content,
	world: WorldState | null = null
): {
	career: CareerParts;
	rng: RngState;
	changes: PoliticalChange[];
	resolved: { requestId: string; granted: boolean }[];
} {
	let current = rng;
	let parts = career;
	const changes: PoliticalChange[] = [];
	const resolved: { requestId: string; granted: boolean }[] = [];
	for (const request of career.investitures) {
		if (request.status !== 'pending') continue;
		const ballot = parts.ballots.find((entry) => entry.ballotId === request.ballotId);
		const open =
			ballot?.status === 'scheduled' &&
			player.partyId === request.partyId &&
			candidacyIssue(request.ballotId, parts, player, turn, content, 'head', true) === null;
		let granted: boolean;
		let reasons: string[];
		if (content.elections[request.electionId]?.investiture) {
			const appraisal = investitureAppraisal(
				request.ballotId,
				player,
				influence,
				parts.mandates,
				content
			);
			const draw = nextInt(current, 1, 100);
			current = draw.rng;
			granted = open && draw.value <= appraisal.chancePercent;
			reasons = granted
				? []
				: open
					? appraisal.factors.filter((factor) => !factor.favorable).map((factor) => factor.label)
					: ['votre candidature n’est plus recevable'];
		} else {
			// Tête d'une liste locale : appui de l'appareil, grand parti et maire sortant
			// (B-32), en fin de trimestre, sans tirage.
			const issue = listHeadIssue(
				request.electionId,
				player,
				content,
				ballot ? { ballot, mandates: parts.mandates, world } : null
			);
			granted = open && issue === null;
			const apparatus = player.supports[content.balance.campaigns.apparatusGroup] ?? 0;
			reasons = granted
				? []
				: !open
					? ['votre candidature n’est plus recevable']
					: issue?.startsWith('Il faut l’appui')
						? [
								`l’appareil ne vous suit pas pour conduire la liste (appui ${apparatus}, il en faut ${content.balance.campaigns.investitureMinApparatus})`
							]
						: [issue!.charAt(0).toLowerCase() + issue!.slice(1).replace(/\.$/u, '')];
		}
		const status: InvestitureRequest['status'] = granted ? 'granted' : 'refused';
		parts = {
			...parts,
			investitures: parts.investitures.map((entry) =>
				entry.requestId === request.requestId
					? { ...entry, status, resolvedTurn: turn, reasons }
					: entry
			)
		};
		changes.push({
			kind: 'investiture',
			requestId: request.requestId,
			ballotId: request.ballotId,
			status
		});
		if (granted && ballot) {
			const campaign = headCampaign(parts, ballot, request.partyId, true, request.requestedTurn);
			parts = { ...parts, campaigns: [...parts.campaigns, campaign] };
			changes.push({
				kind: 'candidacy',
				campaignId: campaign.campaignId,
				ballotId: ballot.ballotId,
				invested: true
			});
		}
		resolved.push({ requestId: request.requestId, granted });
	}
	return { career: parts, rng: current, changes, resolved };
}

/** Demande refusée qui attend la décision du joueur, la plus ancienne d'abord. */
export function refusedInvestiture(
	parts: Pick<CareerParts, 'investitures'>
): InvestitureRequest | null {
	return parts.investitures.find((request) => request.status === 'refused') ?? null;
}

/**
 * Décision après un refus : se rattacher à la liste du parti sans en être la
 * tête (scrutin de liste), renoncer (l'appareil apprécie la discipline) ou se
 * présenter en dissident, sans étiquette ni moyens du parti (l'appareil s'en
 * détourne). Renvoie la variation d'appui de l'appareil à appliquer.
 */
export function decideInvestiture(
	parts: CareerParts,
	decision: 'dissident' | 'renounce' | 'join',
	turn: Turn,
	content: Content,
	context: { player: PlayerState; world: WorldState | null; influence: number } | null = null
): { parts: CareerParts; changes: PoliticalChange[]; apparatusDelta: number } {
	const request = refusedInvestiture(parts);
	if (!request) return { parts, changes: [], apparatusDelta: 0 };
	const rules = content.balance.campaigns.investiture;
	const ballot = parts.ballots.find((entry) => entry.ballotId === request.ballotId);
	const scheduled = ballot?.status === 'scheduled';
	const rank =
		decision === 'join' && scheduled && context
			? partyListOffer(
					ballot,
					request.partyId,
					context.player,
					context.influence,
					context.world,
					content
				)
			: null;
	const status: InvestitureRequest['status'] =
		rank !== null ? 'joined' : decision === 'dissident' && scheduled ? 'dissident' : 'renounced';
	let career: CareerParts = {
		...parts,
		investitures: parts.investitures.map((entry) =>
			entry.requestId === request.requestId ? { ...entry, status } : entry
		)
	};
	const changes: PoliticalChange[] = [
		{ kind: 'investiture', requestId: request.requestId, ballotId: request.ballotId, status }
	];
	if (status === 'dissident' || status === 'joined') {
		const head = headCampaign(career, ballot!, request.partyId, false, turn);
		const campaign: Campaign =
			status === 'joined' ? { ...head, role: 'colistier', invested: true, listRank: rank! } : head;
		career = { ...career, campaigns: [...career.campaigns, campaign] };
		changes.push({
			kind: 'candidacy',
			campaignId: campaign.campaignId,
			ballotId: ballot!.ballotId,
			invested: campaign.invested
		});
	}
	return {
		parts: career,
		changes,
		apparatusDelta:
			status === 'dissident'
				? -rules.dissidentApparatus
				: status === 'renounced'
					? Math.ceil(rules.dissidentApparatus / 3)
					: 0
	};
}
