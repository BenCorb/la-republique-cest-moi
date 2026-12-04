/**
 * Projection de la carrière : mandats, scrutins, campagnes, carrière partisane, procès-verbaux (fiche elections-et-mandats).
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Point d’entrée : `../view-model.ts`.
 */
import { PARTY_POSTURES, type Content, type PartyPosture } from '../../content/types.ts';
import type {
	Ballot,
	BallotContestant,
	ChoiceRecord,
	GameState,
	MandateInstance,
	PlanStep
} from '../../engine/index.ts';
import {
	activeMandates,
	campaignLoanCents,
	campaignPoll,
	dueInstallment,
	candidacyRoleOf,
	congressAppraisal,
	congressRivalPoints,
	countsTowardCumul,
	cumulatedMandates,
	displayName,
	effectiveSystem,
	familyFormats,
	formatTurn,
	investitureAppraisal,
	listSystem,
	mainMandate,
	negotiableCampaigns,
	pollingCompetence,
	reservedTime
} from '../../engine/index.ts';
import { countOf, formatMoney } from '../format.ts';
import { anchoredContest } from '../../engine/ballots.ts';
import { bigPartyIds } from '../../engine/commune.ts';
import { listHeadIssue, majorityCurrent, partyShare, townSize } from '../../engine/index.ts';
import { addability } from './agenda.ts';
import type { MediaView } from './media.ts';
import { buildMedia } from './media.ts';
import type { PromisesView } from './promises.ts';
import { buildPromises } from './promises.ts';
import type { ElectoralArena } from './shared.ts';
import {
	ACTION_FORMAT_LABELS,
	INVESTITURE_STATUS_TEXT,
	MANDATE_END_LABELS,
	PARTY_CURRENTS,
	PARTY_RANK_LABELS,
	REPORT_SYSTEMS,
	advanceLabel,
	amounts,
	electionArena,
	electionName,
	formatPerMille,
	mandateArena,
	mandateInstanceName,
	mandateName,
	sharesText
} from './shared.ts';

export interface MandateView {
	readonly instanceId: string;
	/** Arène où s'exerce le mandat (onglet de la coque, chantier B-30). */
	readonly arena: ElectoralArena;
	readonly label: string;
	readonly since: string;
	/** Échéance du mandat, en clair. */
	readonly ends: string;
	readonly timePerTurn: number;
	readonly income: readonly string[];
	readonly stressPerTurn: number;
	readonly resignPlanned: boolean;
	readonly resignable: boolean;
	readonly resignReason: string | null;
	/**
	 * Mandat au sein duquel cette fonction s'exerce (la mairie au sein du conseil
	 * municipal) : elle ne compte pas à part dans le cumul. `null` sinon.
	 */
	readonly within: string | null;
}

export interface BallotView {
	readonly ballotId: string;
	/** Arène du scrutin (onglet de la coque, chantier B-30). */
	readonly arena: ElectoralArena;
	readonly label: string;
	readonly dateLabel: string;
	readonly turnsLeft: number;
	readonly filing: string;
	/** Trimestres avant la clôture des candidatures (0 : dernier trimestre, négatif : close). */
	readonly filingTurnsLeft: number;
	readonly early: boolean;
	/** Le joueur exerce un mandat qui prend fin à ce scrutin. */
	readonly endsMandate: boolean;
	/** Mandat brigué en cas de victoire. */
	readonly stake: string;
	/** Remboursement forfaitaire des frais de campagne, en clair, ou `null`. */
	readonly refund: string | null;
	/** Candidature : déjà déposée (campagne en cours), prévue dans le plan, ou possible. */
	readonly campaign: CampaignView | null;
	readonly candidacyPlanned: boolean;
	readonly candidacyAddable: boolean;
	readonly candidacyReason: string | null;
	/**
	 * Municipale (B-32) : statut du parti du joueur (grand ou petit, part
	 * nationale figée à l'ouverture de la campagne) et accès à la tête de liste.
	 */
	readonly headNote: string | null;
	/**
	 * Investiture nationale (P3-30) : appréciation qualitative et facteurs
	 * observables, demande possible, prévue, ou issue ; `null` hors scrutin concerné.
	 */
	readonly investiture: {
		readonly actionId: string;
		readonly appraisal: string;
		readonly factors: readonly { readonly label: string; readonly favorable: boolean }[];
		readonly planned: boolean;
		readonly addable: boolean;
		readonly reason: string | null;
		/** Issue d'une demande déjà faite, en clair, sinon `null`. */
		readonly status: string | null;
	} | null;
	/** Place sur la liste d'un parti (P3-29) : action, prévue, possible ; `null` sans liste. */
	readonly listPlace: {
		readonly actionId: string;
		readonly planned: boolean;
		readonly addable: boolean;
		readonly reason: string | null;
	} | null;
}

export interface CampaignView {
	readonly campaignId: string;
	readonly label: string;
	readonly dateLabel: string;
	readonly declared: string;
	readonly investiture: string;
	readonly preparation: number;
	/** Adversaire principal nommé, son étiquette et l'historique des affrontements. */
	readonly opponent: string | null;
	/** Sondage : fourchette du score face à l'adversaire principal (en cours seulement). */
	readonly poll: { readonly min: number; readonly max: number } | null;
	readonly outcome: string | null;
	/** Avance personnelle versée et son sort (P3-23), en clair, ou `null`. */
	readonly advance: string | null;
	/** Formats d'avance possibles pour une candidature en cours (P3-23), vide sinon. */
	readonly advanceOffers: readonly AdvanceOfferView[];
	/** Prêt bancaire de la campagne (B-09) : situation, sinon `null`. */
	readonly loan: string | null;
	/** Prêt de campagne proposable (candidature en cours, sans prêt), sinon `null`. */
	readonly loanOffer: AdvanceOfferView | null;
}

/** Format d'avance de campagne (P3-23) : montant, prérequis et disponibilité. */
export interface AdvanceOfferView {
	readonly actionId: string;
	readonly label: string;
	readonly format: string;
	readonly timeCost: number;
	readonly planned: boolean;
	readonly addable: boolean;
	readonly reason: string | null;
}

/** Carrière dans le parti (P3-34), sans aucun chiffre caché. */
export interface PartyCareerView {
	readonly party: string;
	readonly rank: string;
	readonly since: string;
	readonly congress: string;
	/** Candidature déclarée (posture, ralliements), sinon `null`. */
	readonly bid: string | null;
	/** Appréciation du congrès pour une candidature déclarée, sinon `null`. */
	readonly appraisal: string | null;
	readonly factors: readonly { readonly label: string; readonly favorable: boolean }[];
	/** Délai après une défaite, en clair, sinon `null`. */
	readonly retry: string | null;
	/** Où en est le congrès (B-36) : dans N trimestres, campagne des motions, ce trimestre. */
	readonly congressPhase: string;
	/** Ce que le joueur jouera au congrès, selon son rang. */
	readonly congressRole: string;
	/** Courants du parti (B-36), du plus lourd au plus léger. */
	readonly currents: readonly PartyCurrentView[];
	/** Dernier vote des motions, en clair, sinon `null`. */
	readonly lastVote: string | null;
}

/** Courant du parti (B-36) : poids public, direction, courant du joueur, rival qui le porte. */
export interface PartyCurrentView {
	readonly id: PartyPosture;
	readonly label: string;
	readonly motto: string;
	readonly weight: number;
	readonly majority: boolean;
	readonly mine: boolean;
	/** Rival au parti qui porte cette motion, sinon `null`. */
	readonly rival: string | null;
}

/** Retire « (commune) » d'un nom de mandat quand l'en-tête nomme déjà la commune. */
function withoutPlace(label: string, town: string): string {
	const suffix = ` (${town})`;
	return label.endsWith(suffix) ? label.slice(0, -suffix.length) : label;
}

export interface CareerView {
	/** Carrière dans le parti (P3-34), `null` sans adhésion. */
	readonly partyCareer: PartyCareerView | null;
	/** Fonction principale (mandat de rang le plus élevé) ou « Sans mandat ». */
	readonly mainFunction: string;
	/**
	 * Fonction de l'en-tête (playtest 0.3.0) : sans le nom de la commune d'origine,
	 * déjà affichée à côté, et le nombre d'autres mandats (« +1 »).
	 */
	readonly headline: { readonly label: string; readonly more: number };
	readonly mandates: readonly MandateView[];
	readonly reservedTime: number;
	readonly resignActionId: string | null;
	readonly maxMandates: number;
	/** Mandats comptés dans le cumul (une fonction exercée au sein d'un mandat n'y compte pas). */
	readonly cumulCount: number;
	readonly incompatibilities: readonly string[];
	readonly prerequisites: readonly string[];
	readonly calendar: readonly BallotView[];
	readonly results: readonly {
		readonly ballotId: string;
		readonly label: string;
		readonly dateLabel: string;
		readonly winner: string;
		readonly shares: string;
		readonly early: boolean;
		/** Procès-verbal du territoire du joueur (P3-29). */
		readonly report: BallotReportView | null;
	}[];
	readonly pastMandates: readonly { readonly label: string; readonly period: string }[];
	readonly declareActionId: string | null;
	/** Campagnes passées, de la plus récente à la plus ancienne. */
	readonly pastCampaigns: readonly CampaignView[];
	/** Registre des promesses et engagements possibles (P3-04). */
	readonly promises: PromisesView;
	/** Médias et relations (P3-03). */
	readonly media: MediaView;
}

/** Ligne du procès-verbal d'un scrutin (P3-29). */
export interface BallotReportRowView {
	readonly key: string;
	/** « Vous », la tête de liste nommée ou « Liste du … ». */
	readonly name: string;
	/** Étiquette : sigle du parti, « sans étiquette » ou « dissident ». */
	readonly label: string;
	readonly player: boolean;
	/** La liste où figure le joueur (colistier compris). */
	readonly mine: boolean;
	/** Parts en % avec une décimale (« 27,1 % »). */
	readonly firstRound: string;
	readonly firstRoundValue: number;
	readonly secondRound: string | null;
	/** Part du second tour en % (soir d'élection, B-26), `null` sans second tour. */
	readonly secondRoundValue: number | null;
	readonly seats: number;
	/** Issue rédigée : élue, battue, qualifiée, fusionnée avec…, retirée, éliminée. */
	readonly outcome: string;
	readonly winner: boolean;
}

/** Procès-verbal d'un scrutin, identique avec ou sans candidature du joueur (P3-29). */
export interface BallotReportView {
	readonly ballotId: string;
	readonly title: string;
	readonly dateLabel: string;
	/** Mode, sièges et participation en une ligne. */
	readonly summary: string;
	readonly rows: readonly BallotReportRowView[];
	readonly secondRound: boolean;
	readonly pending: boolean;
	readonly showSeats: boolean;
	/** Issue pour le joueur (élu, rang, mairie…), `null` s'il n'était pas candidat. */
	readonly verdict: string | null;
}

/**
 * Procès-verbal public d'un scrutin tenu (P3-29) : candidatures, tours,
 * sièges et issue du joueur. Rien n'existe avant le vote ; un second tour en
 * attente ne montre que le premier.
 */
export function ballotReportView(
	ballot: Ballot,
	state: GameState,
	content: Content
): BallotReportView | null {
	const report = ballot.report;
	if (!report) return null;
	const list = report.system === 'list' || report.system === 'senate_list';
	const byId = new Map(
		report.contestants.map((contestant) => [contestant.contestantId, contestant])
	);
	const nameOf = (contestant: BallotContestant): string => {
		if (contestant.player) return list ? 'Votre liste' : 'Vous';
		const leader = contestant.leaderId ? state.characters[contestant.leaderId] : undefined;
		if (leader) return list ? `Liste de ${displayName(leader)}` : displayName(leader);
		const party = contestant.partyId ? content.parties[contestant.partyId] : undefined;
		if (!party) return list ? 'Liste sans étiquette' : 'Candidat sans étiquette';
		return list ? `Liste ${party.acronym}` : `Candidat ${party.acronym}`;
	};
	const labelOf = (contestant: BallotContestant): string => {
		const acronym = contestant.partyId
			? (content.parties[contestant.partyId]?.acronym ?? contestant.partyId)
			: 'sans étiquette';
		return contestant.dissident ? `${acronym} dissident` : acronym;
	};
	const outcomeOf = (contestant: BallotContestant): string => {
		switch (contestant.status) {
			case 'won':
				return list ? 'en tête' : 'élu';
			case 'lost':
				return list && contestant.seats > 0 ? 'opposition' : 'battu';
			case 'qualified':
				return 'qualifiée pour le second tour';
			case 'merged': {
				const host = contestant.mergedInto ? byId.get(contestant.mergedInto) : undefined;
				return host ? `fusion avec ${nameOf(host)}` : 'fusion';
			}
			case 'withdrawn':
				return 'retrait';
			case 'eliminated':
				return 'éliminée';
			default: {
				const unknown: never = contestant.status;
				return String(unknown);
			}
		}
	};
	const rows = [...report.contestants]
		.sort((a, b) => b.firstRound - a.firstRound)
		.map((contestant) => ({
			key: contestant.contestantId,
			name: nameOf(contestant),
			label: labelOf(contestant),
			player: contestant.player,
			mine: contestant.contestantId === report.playerContestantId,
			firstRound: formatPerMille(contestant.firstRound),
			firstRoundValue: contestant.firstRound / 10,
			secondRound: contestant.secondRound === null ? null : formatPerMille(contestant.secondRound),
			secondRoundValue: contestant.secondRound === null ? null : contestant.secondRound / 10,
			seats: contestant.seats,
			outcome: outcomeOf(contestant),
			winner: contestant.contestantId === report.winnerId
		}));
	const definition = content.elections[ballot.electionId];
	const pending = report.stage === 'runoff_pending';
	const seatsLabel = report.seats > 1 ? `${report.seats} sièges` : '1 siège';
	let verdict: string | null = null;
	if (report.playerRank !== null) {
		const mine = report.playerContestantId ? byId.get(report.playerContestantId) : undefined;
		const rank = report.playerRank > 1 ? ` (${report.playerRank}e de liste)` : '';
		if (pending) verdict = 'Premier tour tenu : le second attend votre décision.';
		else if (report.contestants.find((c) => c.player)?.status === 'withdrawn')
			verdict = 'Vous vous êtes {désisté|désistée} avant le second tour.';
		else if (report.playerElected) {
			const head =
				definition?.headGrant &&
				report.playerRank === 1 &&
				report.playerContestantId === report.winnerId;
			verdict = head
				? `Élu${rank} : votre liste l’emporte et le conseil vous élit ${content.mandates[definition.headGrant]?.label.toLocaleLowerCase('fr') ?? 'à sa tête'}.`
				: list
					? `Élu${rank}, ${report.playerContestantId === report.winnerId ? 'dans la majorité' : 'dans l’opposition'} (${countOf(mine?.seats ?? 0, 'siège')} pour votre liste).`
					: 'Élu.';
		} else {
			verdict = list
				? `Non élu${rank} : votre liste obtient ${countOf(mine?.seats ?? 0, 'siège')}.`
				: 'Battu.';
		}
	}
	return {
		ballotId: ballot.ballotId,
		title: `${definition?.label ?? ballot.electionId} — ${report.place}`,
		dateLabel: formatTurn(ballot.turn),
		summary: `${REPORT_SYSTEMS[report.system]} · ${seatsLabel} · participation ${report.turnout} %`,
		rows,
		secondRound: report.secondRound,
		pending,
		showSeats: !pending && report.seats > 1,
		verdict
	};
}

/** Meilleur score du joueur et seconds tours disputés, lus aux procès-verbaux (P3-29). */
export function bestBallotLine(
	state: GameState,
	content: Content
): { readonly label: string; readonly value: string }[] {
	const judged = state.campaigns.filter(
		(campaign) => campaign.playerPercent !== null && campaign.status !== 'running'
	);
	if (judged.length === 0) return [];
	const best = judged.reduce((top, campaign) =>
		(campaign.playerPercent ?? 0) > (top.playerPercent ?? 0) ? campaign : top
	);
	const ballot = state.ballots.find((entry) => entry.ballotId === best.ballotId);
	const runoffs = judged.filter(
		(campaign) =>
			state.ballots.find((entry) => entry.ballotId === campaign.ballotId)?.report?.secondRound ===
			true
	).length;
	return [
		{
			label: 'Meilleur score',
			value: `${best.playerPercent} % — ${content.elections[best.electionId]?.label ?? best.electionId}${ballot?.report ? `, ${ballot.report.place}` : ''} (${formatTurn(ballot?.turn ?? best.declaredTurn)})`
		},
		{ label: 'Seconds tours disputés', value: String(runoffs) }
	];
}

/** Procès-verbal tranché par un choix d'entre-deux-tours (P3-29), sinon `null`. */
export function runoffReport(
	entry: ChoiceRecord,
	state: GameState,
	content: Content
): BallotReportView | null {
	const change = entry.politics.find((politics) => politics.kind === 'runoff');
	if (!change) return null;
	const campaign = state.campaigns.find((candidate) => candidate.campaignId === change.campaignId);
	const ballot = state.ballots.find((candidate) => candidate.ballotId === campaign?.ballotId);
	return ballot ? ballotReportView(ballot, state, content) : null;
}

export function buildCareer(
	state: GameState,
	plan: readonly PlanStep[],
	content: Content
): CareerView {
	const label = (mandateId: string): string => mandateName(mandateId, state, content);
	const resignActionId =
		content.actionIds.find((id) => content.actions[id]?.target === 'mandate') ?? null;
	const ballotActions = content.actionIds.filter((id) => content.actions[id]?.target === 'ballot');
	const declareActionId =
		ballotActions.find((id) => candidacyRoleOf(content.actions[id]?.effects ?? []) === 'head') ??
		null;
	const investitureActionId =
		content.actionIds.find((id) =>
			content.actions[id]?.effects.some((effect) => effect.op === 'requestInvestiture')
		) ?? null;
	const listActionId =
		ballotActions.find(
			(id) => candidacyRoleOf(content.actions[id]?.effects ?? []) === 'colistier'
		) ?? null;
	// Avance de campagne (P3-23) : la famille dont les formats ciblent une candidature.
	const advanceFamily = content.actionFamilyIds.find(
		(familyId) => familyFormats(familyId, content)[0]?.target === 'campaign'
	);
	const advanceFormats = advanceFamily ? familyFormats(advanceFamily, content) : [];
	// Prêt de campagne (B-09) : la démarche de financement qui cible une candidature.
	const loanActionId =
		content.actionIds.find((id) => content.actions[id]?.finance?.kind === 'campaignLoan') ?? null;
	const loanView = (campaign: GameState['campaigns'][number]) => {
		const loan = state.finance.loans.find((entry) => entry.campaignId === campaign.campaignId);
		const label = loan
			? loan.status === 'awaiting_refund'
				? `Prêt bancaire de ${formatMoney(loan.principalCents)} : ${formatMoney(loan.balanceCents + dueInstallment(loan, state.turn).interest)} dus, soldés d’abord par le remboursement public`
				: loan.status === 'repaying'
					? `Prêt bancaire de ${formatMoney(loan.principalCents)} : reste ${formatMoney(loan.balanceCents)}, remboursé sur votre argent personnel`
					: `Prêt bancaire de ${formatMoney(loan.principalCents)} soldé`
			: null;
		const amount = campaignLoanCents(campaign, content);
		const step: PlanStep | null = loanActionId
			? { kind: 'action', id: loanActionId, target: campaign.campaignId }
			: null;
		const offer: AdvanceOfferView | null =
			step && !loan && campaign.status === 'running' && amount > 0
				? {
						actionId: step.id,
						label: `Emprunter ${formatMoney(amount)}`,
						format: 'Banque',
						timeCost: 0,
						planned: plan.some(
							(entry) =>
								entry.kind === 'action' &&
								entry.id === step.id &&
								entry.target === campaign.campaignId
						),
						...addability(state, plan, step, content)
					}
				: null;
		return { loan: label, loanOffer: offer };
	};
	// Place que la carte « Négocier une meilleure place » renégocierait ce trimestre.
	const negotiable = negotiableCampaigns(state, state.turn)[0]?.campaignId ?? null;
	const campaignView = (campaign: GameState['campaigns'][number]): CampaignView => {
		const ballot = state.ballots.find((entry) => entry.ballotId === campaign.ballotId);
		const rival = campaign.opponentId ? state.characters[campaign.opponentId] : undefined;
		const previous = rival
			? state.campaigns.filter(
					(other) =>
						other.opponentId === rival.id &&
						other.campaignId !== campaign.campaignId &&
						(other.status === 'won' || other.status === 'lost') &&
						other.declaredTurn < campaign.declaredTurn + (campaign.status === 'running' ? 1 : 0)
				)
			: [];
		const opponent = rival
			? `${displayName(rival)} (${rival.partyId ? (content.parties[rival.partyId]?.acronym ?? rival.partyId) : 'sans étiquette'})${
					previous.length > 0
						? ` — déjà affronté ${previous.length} fois : ${countOf(previous.filter((other) => other.status === 'won').length, 'victoire')} pour vous`
						: ''
				}`
			: null;
		const verdict = ballot ? (ballotReportView(ballot, state, content)?.verdict ?? null) : null;
		const against = rival ? ` face à ${displayName(rival)}` : '';
		const outcome =
			campaign.status === 'won'
				? `Victoire avec ${campaign.playerPercent} %${against}${verdict ? ` — ${verdict}` : ''}`
				: campaign.status === 'lost'
					? `Défaite avec ${campaign.playerPercent} %${against} : la carrière continue`
					: campaign.status === 'withdrawn'
						? `Désistement entre les deux tours (${campaign.playerPercent} % au premier)`
						: campaign.status === 'disqualified'
							? `Candidature invalidée : ${campaign.reason ?? 'conditions non remplies'}`
							: ballot?.report?.stage === 'runoff_pending'
								? 'Premier tour tenu : le second attend votre décision'
								: null;
		return {
			campaignId: campaign.campaignId,
			label: electionName(campaign.electionId, state, content),
			dateLabel: ballot ? formatTurn(ballot.turn) : '—',
			declared: `Candidature déclarée au ${formatTurn(campaign.declaredTurn)}`,
			investiture:
				campaign.role === 'colistier'
					? `Colistier sur la liste ${campaign.partyId === null ? 'divers sans étiquette' : `du ${content.parties[campaign.partyId]?.name ?? campaign.partyId}`}, ${campaign.listRank}e de liste${negotiable === campaign.campaignId && ballot ? `. Place négociable jusqu’au dépôt de la liste (${formatTurn(ballot.filingClosesTurn)}) : carte « ${content.actions['party.negotiate_list_rank']?.label ?? 'Négocier une meilleure place'} », thème Parti` : ''}`
					: campaign.partyId === null
						? 'Sans étiquette'
						: campaign.invested
							? `Investiture du ${content.parties[campaign.partyId]?.name ?? campaign.partyId}`
							: `Dissidence : sans l’étiquette ni les moyens du ${content.parties[campaign.partyId]?.name ?? campaign.partyId}`,
			preparation: campaign.preparation,
			opponent,
			poll:
				campaign.status === 'running'
					? campaignPoll(
							campaign,
							state.player,
							state.world,
							state.mandates,
							content,
							state.characters,
							state.campaigns,
							pollingCompetence(state.staff, state.characters, state.turn, content)
						)
					: null,
			outcome,
			advance: advanceLabel(campaign, content),
			...loanView(campaign),
			advanceOffers:
				campaign.status === 'running' && campaign.advanceCents === 0
					? advanceFormats.map((action): AdvanceOfferView => {
							const step: PlanStep = {
								kind: 'action',
								id: action.id,
								target: campaign.campaignId
							};
							return {
								actionId: action.id,
								label: action.label,
								format: ACTION_FORMAT_LABELS[action.scale!.format],
								timeCost: action.timeCost,
								planned: plan.some(
									(entry) =>
										entry.kind === 'action' &&
										entry.id === action.id &&
										entry.target === campaign.campaignId
								),
								...addability(state, plan, step, content)
							};
						})
					: []
		};
	};
	const scheduled = state.ballots
		.filter((ballot) => ballot.status === 'scheduled')
		.sort((a, b) => a.turn - b.turn);
	// Une fonction exercée au sein d'un mandat (la mairie) suit ce mandat dans la liste.
	const unsorted = activeMandates(state.mandates);
	const hostOf = (mandate: MandateInstance): string | null =>
		state.institutions.prerequisites[mandate.mandateId]?.[0] ?? null;
	const active = unsorted
		.filter((mandate) => hostOf(mandate) === null)
		.flatMap((host) => [host, ...unsorted.filter((mandate) => hostOf(mandate) === host.mandateId)]);
	active.push(...unsorted.filter((mandate) => !active.includes(mandate)));
	const main = mainMandate(state.mandates, content);
	return {
		mainFunction: main ? mandateInstanceName(main, state, content) : 'Sans mandat',
		headline: {
			label: main
				? withoutPlace(
						mandateInstanceName(main, state, content),
						state.player.territory.homeTown.name
					)
				: 'Sans mandat',
			more: Math.max(0, unsorted.length - 1)
		},
		mandates: active.map((mandate) => {
			const definition = content.mandates[mandate.mandateId];
			const election = definition?.election ? content.elections[definition.election] : undefined;
			const next = definition?.election
				? scheduled.find((ballot) => ballot.electionId === definition.election)
				: undefined;
			const resign = resignActionId
				? addability(
						state,
						plan,
						{ kind: 'action', id: resignActionId, target: mandate.instanceId },
						content
					)
				: { addable: false, reason: null };
			return {
				instanceId: mandate.instanceId,
				arena: mandateArena(mandate.mandateId, content),
				label: mandateInstanceName(mandate, state, content),
				since: formatTurn(mandate.startTurn),
				ends:
					election && next
						? `Terme : ${election.label.toLowerCase()} du ${formatTurn(next.turn)}`
						: 'Prend fin avec le gouvernement',
				timePerTurn: definition?.timePerTurn ?? 0,
				// Grande ville, Paris (B-35) : revenus selon la commune du mandat.
				income: amounts(
					(definition?.income ?? []).map((amount) => ({
						...amount,
						amount: Math.round(
							(amount.amount * (townSize(mandate, content)?.payPercent ?? 100)) / 100
						)
					})),
					1
				),
				stressPerTurn: definition?.stressPerTurn ?? 0,
				resignPlanned: plan.some(
					(step) =>
						step.kind === 'action' &&
						step.id === resignActionId &&
						step.target === mandate.instanceId
				),
				resignable: resign.addable,
				resignReason: resign.reason,
				within: countsTowardCumul(mandate.mandateId, state.institutions)
					? null
					: (state.institutions.prerequisites[mandate.mandateId] ?? []).map(label).join(', ')
			};
		}),
		reservedTime: reservedTime(state.mandates, content),
		resignActionId,
		maxMandates: state.institutions.maxMandates,
		cumulCount: cumulatedMandates(state.mandates, state.institutions).length,
		incompatibilities: state.institutions.incompatibilities.map(
			([left, right]) => `${label(left)} et ${label(right)}`
		),
		prerequisites: Object.entries(state.institutions.prerequisites).map(
			([mandateId, required]) => `${label(mandateId)} : ${required.map(label).join(', ')}`
		),
		calendar: scheduled.map((ballot) => {
			const definition = content.elections[ballot.electionId];
			const running = state.campaigns.find(
				(campaign) => campaign.status === 'running' && campaign.ballotId === ballot.ballotId
			);
			const declare =
				declareActionId && !running
					? addability(
							state,
							plan,
							{ kind: 'action', id: declareActionId, target: ballot.ballotId },
							content
						)
					: { addable: false, reason: null };
			const listOpen =
				listActionId !== null &&
				definition !== undefined &&
				listSystem(effectiveSystem(definition, state.player.territory, content));
			const place =
				listOpen && !running
					? addability(
							state,
							plan,
							{ kind: 'action', id: listActionId, target: ballot.ballotId },
							content
						)
					: { addable: false, reason: null };
			const request = state.investitures.find((entry) => entry.ballotId === ballot.ballotId);
			const appraisal =
				definition?.investiture && state.player.partyId !== null && investitureActionId
					? investitureAppraisal(
							ballot.ballotId,
							state.player,
							state.resources.influence,
							state.mandates,
							content
						)
					: null;
			const investitureStep = investitureActionId
				? addability(
						state,
						plan,
						{ kind: 'action', id: investitureActionId, target: ballot.ballotId },
						content
					)
				: { addable: false, reason: null };
			return {
				investiture:
					appraisal && investitureActionId
						? {
								actionId: investitureActionId,
								appraisal: appraisal.label,
								factors: appraisal.factors,
								planned: plan.some(
									(step) =>
										step.kind === 'action' &&
										step.id === investitureActionId &&
										step.target === ballot.ballotId
								),
								addable: !request && investitureStep.addable,
								reason: request ? null : investitureStep.reason,
								status: request
									? `${INVESTITURE_STATUS_TEXT[request.status].charAt(0).toUpperCase()}${INVESTITURE_STATUS_TEXT[request.status].slice(1)}${request.reasons.length > 0 ? ` (${request.reasons.join(', ')})` : ''}.`
									: null
							}
						: null,
				listPlace: listOpen
					? {
							actionId: listActionId,
							planned: plan.some(
								(step) =>
									step.kind === 'action' &&
									step.id === listActionId &&
									step.target === ballot.ballotId
							),
							addable: place.addable,
							reason: place.reason
						}
					: null,
				stake: definition ? label(definition.grants) : '—',
				campaign: running ? campaignView(running) : null,
				candidacyPlanned: plan.some(
					(step) =>
						step.kind === 'action' && step.id === declareActionId && step.target === ballot.ballotId
				),
				candidacyAddable: declare.addable,
				candidacyReason: declare.reason,
				headNote: running ? null : headNote(ballot, state, content),
				ballotId: ballot.ballotId,
				arena: electionArena(ballot.electionId, content),
				label: definition?.label ?? ballot.electionId,
				dateLabel: formatTurn(ballot.turn),
				turnsLeft: ballot.turn - state.turn,
				filing: `Candidatures closes au ${formatTurn(ballot.filingClosesTurn)}`,
				filingTurnsLeft: ballot.filingClosesTurn - state.turn,
				refund: definition?.campaignRefundCents
					? `Frais de campagne remboursés ${formatMoney(definition.campaignRefundCents)} à partir de ${content.balance.campaigns.refundMinPercent} % des voix`
					: null,
				early: ballot.early,
				endsMandate: active.some(
					(mandate) => content.mandates[mandate.mandateId]?.election === ballot.electionId
				)
			};
		}),
		results: state.ballots
			.filter((ballot) => ballot.status === 'held')
			.slice(-6)
			.reverse()
			.map((ballot) => ({
				ballotId: ballot.ballotId,
				label: electionName(ballot.electionId, state, content),
				dateLabel: formatTurn(ballot.turn),
				winner: content.parties[ballot.winnerPartyId ?? '']?.name ?? '—',
				shares: sharesText(ballot, content),
				early: ballot.early,
				report: ballotReportView(ballot, state, content)
			})),
		declareActionId,
		partyCareer: (() => {
			const party = state.player.partyCareer;
			if (!party || state.player.partyId === null) return null;
			// Rival du parti (B-33) : son poids retranché, ou l'appui d'un rallié.
			const rival = congressRivalPoints(
				state.world,
				state.characters,
				state.player,
				state.turn,
				content
			);
			const rivalCharacter = rival ? state.characters[rival.characterId] : undefined;
			const appraisal = party.bid
				? congressAppraisal(
						state.player,
						state.resources.influence,
						content,
						rival
							? {
									points: rival.points,
									name: rivalCharacter ? displayName(rivalCharacter) : null
								}
							: null
					)
				: null;
			const until = party.nextCongressTurn - state.turn;
			const rivalName = rivalCharacter ? displayName(rivalCharacter) : null;
			// Courant que porte le rival : celui de son archétype, ou le vôtre s'il est rallié.
			const rivalCurrent = rival ? (rival.current ?? party.current) : null;
			const majority = majorityCurrent(party.currents);
			const lastVote = [...state.history]
				.reverse()
				.flatMap((entry) =>
					entry.type === 'turn.resolved'
						? (entry.deadlines?.mandates ?? []).filter((change) => change.kind === 'congressVote')
						: []
				)[0];
			return {
				party: content.parties[state.player.partyId]?.name ?? state.player.partyId,
				rank: PARTY_RANK_LABELS[party.rank],
				since: `depuis le ${formatTurn(party.rankSince)}`,
				congress: `Prochain congrès : ${formatTurn(party.nextCongressTurn)}`,
				bid: party.bid
					? `Candidature à la direction, motion ${PARTY_CURRENTS[party.bid.posture].label} · ${countOf(party.bid.rallies, 'ralliement')}`
					: null,
				congressPhase:
					until <= 0
						? 'Congrès ce trimestre'
						: until <= content.balance.partyCareer.congress.quietBefore
							? 'Campagne des motions'
							: `Dans ${countOf(until, 'trimestre')}`,
				congressRole:
					party.rank === 'leader'
						? 'Votre direction se joue : ouvrir à la minorité ou tenir la ligne.'
						: party.bid
							? 'Votre motion contre les autres : aller au vote, négocier une synthèse ou se retirer.'
							: party.rank === 'cadre'
								? 'Signer une motion ; déclarer avant le congrès une candidature à la direction (agenda, thème Parti).'
								: 'Signer une motion, ou rester près du buffet.',
				currents: [...PARTY_POSTURES]
					.sort((a, b) => party.currents[b] - party.currents[a])
					.map((id) => ({
						id,
						label: PARTY_CURRENTS[id].label,
						motto: PARTY_CURRENTS[id].motto,
						weight: party.currents[id],
						majority: id === majority,
						mine: party.current === id,
						rival: rivalCurrent === id ? rivalName : null
					})),
				lastVote:
					lastVote?.kind === 'congressVote'
						? `Dernier congrès : motion ${PARTY_CURRENTS[lastVote.winner].label} en tête${
								lastVote.playerCurrent === null
									? ''
									: lastVote.playerCurrent === lastVote.winner
										? ', la vôtre'
										: ', la vôtre battue'
							}.`
						: null,
				appraisal: appraisal?.label ?? null,
				factors: appraisal?.factors ?? [],
				retry:
					party.retryTurn !== null && party.retryTurn > party.nextCongressTurn
						? `Nouvelle candidature possible au congrès du ${formatTurn(party.retryTurn)}`
						: null
			};
		})(),
		promises: buildPromises(state, plan, content),
		media: buildMedia(state, plan, content),
		pastCampaigns: state.campaigns
			.filter((campaign) => campaign.status !== 'running')
			.map(campaignView)
			.reverse(),
		pastMandates: state.mandates
			.filter((mandate) => mandate.status === 'ended')
			.map((mandate) => ({
				label: mandateInstanceName(mandate, state, content),
				period: `${formatTurn(mandate.startTurn)} – ${formatTurn(mandate.endTurn ?? mandate.startTurn)} (${MANDATE_END_LABELS[mandate.endReason ?? 'term']})`
			}))
	};
}

/** Note de tête de liste d'une municipale (B-32) : grand ou petit parti, accès à la tête. */
function headNote(
	ballot: GameState['ballots'][number],
	state: GameState,
	content: Content
): string | null {
	const definition = content.elections[ballot.electionId];
	if (!definition || !anchoredContest(definition) || !state.world.commune) return null;
	const partyId = state.player.partyId;
	if (partyId === null) {
		return 'Sans étiquette : la tête de votre propre liste, montée à vos frais et sans militants.';
	}
	const acronym = content.parties[partyId]?.acronym ?? partyId;
	const big = (ballot.bigParties ?? bigPartyIds(state.world, content)).includes(partyId);
	const share = partyShare(state.world, partyId);
	const issue = listHeadIssue(ballot.electionId, state.player, content, {
		ballot,
		mandates: state.mandates,
		world: state.world
	});
	const status = `${acronym} : ${big ? 'grand' : 'petit'} parti (${share} % au national${ballot.bigParties ? ', figé à l’ouverture de la campagne' : ''}).`;
	return `${status} ${issue ?? 'La tête de liste vous est ouverte.'}`;
}
