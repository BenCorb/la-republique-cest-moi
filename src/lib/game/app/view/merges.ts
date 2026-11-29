/**
 * Projection des fusions de listes d’entre-deux-tours (B-15, fiche elections-et-mandats).
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG. La chance d’acceptation reste interne : seule son appréciation en mots
 * est montrée, avec les facteurs observables.
 */
import type { Content, EventDefinition } from '../../content/types.ts';
import type { BallotContestant, GameState, MergeAttempt } from '../../engine/index.ts';
import {
	MERGE_PROXIMITY_LABELS,
	displayName,
	mergeChanceLabel,
	mergeOffers,
	pendingRunoff
} from '../../engine/index.ts';

/** Tonalité d’une appréciation, comme les relations. */
export type Tone = 'good' | 'neutral' | 'warning' | 'danger';

export interface MergeFactorView {
	readonly label: string;
	readonly favorable: boolean;
}

/** Liste qualifiée qu’une fusion peut solliciter. */
export interface MergePartnerView {
	/** Candidature au procès-verbal, cible de la commande. */
	readonly id: string;
	readonly name: string;
	/** Étiquette et part du premier tour, par exemple « PS · 24,1 % ». */
	readonly detail: string;
	readonly proximity: string;
	readonly proximityTone: Tone;
	readonly chance: string;
	readonly chanceTone: Tone;
	readonly factors: readonly MergeFactorView[];
	/** Interdiction du parti, affichée avant le choix, sinon `null`. */
	readonly forbidden: string | null;
	/** Conséquences d’une alliance contre-nature, sinon `null`. */
	readonly warning: string | null;
	readonly available: boolean;
	readonly reason: string | null;
}

export interface MergeChoiceView {
	/** Choix de l’événement qui porte la fusion. */
	readonly choiceId: string;
	readonly partners: readonly MergePartnerView[];
}

const PROXIMITY_TONES: Readonly<Record<MergeAttempt['proximity'], Tone>> = {
	natural: 'good',
	compatible: 'neutral',
	against_nature: 'warning',
	unthinkable: 'danger'
};

function chanceTone(chance: number, excluded: boolean): Tone {
	if (excluded) return 'danger';
	if (chance >= 55) return 'good';
	if (chance >= 35) return 'neutral';
	return 'warning';
}

/** Nom d’une liste au procès-verbal, comme `ballotReportView`. */
export function contestantName(
	contestant: Pick<BallotContestant, 'player' | 'leaderId' | 'partyId'>,
	list: boolean,
	state: GameState,
	content: Content
): string {
	if (contestant.player) return list ? 'Votre liste' : 'Vous';
	const leader = contestant.leaderId ? state.characters[contestant.leaderId] : undefined;
	if (leader) return list ? `Liste de ${displayName(leader)}` : displayName(leader);
	const party = contestant.partyId ? content.parties[contestant.partyId] : undefined;
	if (!party) return list ? 'Liste sans étiquette' : 'Candidat sans étiquette';
	return list ? `Liste ${party.acronym}` : `Candidat ${party.acronym}`;
}

/** Choix d’un événement qui porte une fusion d’entre-deux-tours, sinon `null`. */
export function mergeChoiceId(definition: EventDefinition | undefined): string | null {
	if (!definition?.blocking) return null;
	return (
		definition.choices.find((choice) =>
			choice.effects.some((effect) => effect.op === 'runoffDecision' && effect.decision === 'merge')
		)?.id ?? null
	);
}

/**
 * Listes qu’une fusion peut solliciter au second tour en attente, avec leur
 * proximité et leurs chances en mots ; `null` hors entre-deux-tours ou sans
 * choix de fusion.
 */
export function buildMergeChoice(
	state: GameState,
	choiceId: string | null,
	content: Content
): MergeChoiceView | null {
	if (choiceId === null) return null;
	const pending = pendingRunoff({ campaigns: state.campaigns, ballots: state.ballots });
	if (!pending) return null;
	const report = pending.report;
	const list = report.system === 'list' || report.system === 'senate_list';
	const byId = new Map(
		report.contestants.map((contestant) => [contestant.contestantId, contestant])
	);
	const rules = content.balance.elections.contests.merge;
	const playerParty = state.player.partyId ? content.parties[state.player.partyId] : undefined;
	const offers = mergeOffers(
		report,
		{
			playerPartyId: state.player.partyId,
			world: state.world,
			relationships: state.relationships
		},
		content
	);
	if (offers.length === 0) return null;
	const partners = offers.map((offer): MergePartnerView => {
		const contestant = byId.get(offer.contestantId)!;
		const acronym = offer.partyId
			? (content.parties[offer.partyId]?.acronym ?? offer.partyId)
			: 'sans étiquette';
		const percent = (contestant.firstRound / 10).toLocaleString('fr-FR', {
			minimumFractionDigits: 1,
			maximumFractionDigits: 1
		});
		const excluded = offer.issue !== null;
		return {
			id: offer.contestantId,
			name: contestantName(contestant, list, state, content),
			detail: `${acronym} · ${percent} %`,
			proximity: MERGE_PROXIMITY_LABELS[offer.proximity],
			proximityTone: PROXIMITY_TONES[offer.proximity],
			chance: mergeChanceLabel(offer),
			chanceTone: chanceTone(offer.chancePercent, excluded),
			factors: offer.factors,
			forbidden:
				offer.forbidden && !excluded
					? `Le ${playerParty?.acronym ?? 'parti'} interdit cette alliance : passer outre vous coûtera l’appui de l’appareil.`
					: null,
			warning:
				offer.proximity === 'against_nature'
					? `Alliance contre-nature : ${rules.againstNatureRetentionPercent} % seulement des voix suivront, et les militants n’aimeront pas.`
					: null,
			available: !excluded,
			reason: offer.issue
		};
	});
	return { choiceId, partners };
}

/** Récit d’une fusion refusée (B-15) : le joueur repart seul, maintenu ou éliminé. */
export function mergeRefusalText(
	campaignIdValue: string,
	attempt: MergeAttempt,
	state: GameState,
	content: Content
): string {
	const campaign = state.campaigns.find((entry) => entry.campaignId === campaignIdValue);
	const report = state.ballots.find((ballot) => ballot.ballotId === campaign?.ballotId)?.report;
	const partner = report?.contestants.find(
		(contestant) => contestant.contestantId === attempt.partnerId
	);
	const own = report?.contestants.find((contestant) => contestant.player);
	const list = report?.system === 'list' || report?.system === 'senate_list';
	const name = partner ? contestantName(partner, list, state, content) : 'La liste sollicitée';
	return own?.secondRound !== null && own !== undefined
		? `${name} refuse votre main tendue. Une seule tentative : vous repartez {seul|seule}, {maintenu|maintenue} au second tour.`
		: `${name} refuse votre main tendue. Une seule tentative : sans les 10 % pour vous maintenir, vous voilà {éliminé|éliminée}.`;
}
