/**
 * Fusions de listes proposées par le joueur entre les deux tours (B-15, D-01).
 *
 * Le joueur choisit la liste partenaire parmi les listes qualifiées. Chacune a
 * une proximité en mots, tirée de l'écart de positions entre les étiquettes
 * (alliée naturelle, compatible, contre-nature, impensable ; le cordon rend
 * l'alliance impensable dans les deux sens), et une chance d'accepter : base
 * selon la proximité, rapport des scores du premier tour, relation avec la
 * tête de la liste partenaire, position du parti du joueur. Le parti interdit
 * les alliances contre-nature ; l'interdiction est connue avant le choix.
 *
 * Une seule tentative : la réponse est tirée sur le PRNG reçu. Un refus laisse
 * le joueur seul, maintenu s'il est qualifié, sinon éliminé. Le pourcentage
 * reste interne : l'interface n'en montre qu'une appréciation en mots.
 *
 * Fonctions pures : aucune lecture d'horloge, tirages sur le PRNG reçu.
 */
import type { Content } from '../content/types.ts';
import { partyDistance } from './ballots.ts';
import { nextInt, type RngState } from './random.ts';
import type {
	BallotContestant,
	BallotReport,
	MergeProximity,
	Relationship,
	WorldState
} from './state.ts';

export type { MergeProximity };

/** Facteur observable de la réponse d'une liste partenaire. */
export interface MergeFactor {
	readonly label: string;
	readonly favorable: boolean;
}

/** Liste qualifiée que le joueur peut solliciter, et ce qu'il en sait. */
export interface MergeOffer {
	readonly contestantId: string;
	readonly partyId: string | null;
	/** Tête de la liste partenaire : adversaire nommé ou chef du parti. */
	readonly leaderId: string | null;
	readonly proximity: MergeProximity;
	/** Chance d'accepter, en % (interne : l'interface la montre en mots). */
	readonly chancePercent: number;
	/** Le parti du joueur interdit cette alliance. */
	readonly forbidden: boolean;
	/** Raison pour laquelle la proposition est impossible, sinon `null`. */
	readonly issue: string | null;
	readonly factors: readonly MergeFactor[];
}

/** Ce que l'appréciation lit de la partie. */
export interface MergeContext {
	/** Parti du joueur (adhérent), juge de l'alliance ; `null` sans carte. */
	readonly playerPartyId: string | null;
	readonly world: Pick<WorldState, 'parties'>;
	readonly relationships: Readonly<Record<string, Relationship>>;
}

const cordoned = (partyId: string | null, content: Content): boolean =>
	partyId !== null && content.parties[partyId]?.cordon === true;

/** Proximité entre deux étiquettes : écart de positions et cordon (dans les deux sens). */
export function mergeProximity(
	left: string | null,
	right: string | null,
	content: Content
): MergeProximity {
	if (cordoned(left, content) || cordoned(right, content)) return 'unthinkable';
	const rules = content.balance.elections.contests.merge;
	const distance = partyDistance(left, right, content);
	if (distance <= rules.naturalDistance) return 'natural';
	if (distance <= rules.compatibleDistance) return 'compatible';
	if (distance <= rules.againstNatureDistance) return 'against_nature';
	return 'unthinkable';
}

/** Le parti du joueur interdit-il l'alliance avec cette étiquette ? */
export function mergeForbidden(
	playerPartyId: string | null,
	partnerPartyId: string | null,
	content: Content
): boolean {
	if (playerPartyId === null || playerPartyId === partnerPartyId) return false;
	const proximity = mergeProximity(playerPartyId, partnerPartyId, content);
	return proximity === 'against_nature' || proximity === 'unthinkable';
}

function partyLabel(partyId: string | null, content: Content): string {
	return partyId === null ? 'Sans étiquette' : (content.parties[partyId]?.acronym ?? partyId);
}

/** Appréciation d'une liste partenaire par le joueur. */
function appraise(
	own: BallotContestant,
	partner: BallotContestant,
	context: MergeContext,
	content: Content
): MergeOffer {
	const rules = content.balance.elections.contests.merge;
	const proximity = mergeProximity(own.partyId, partner.partyId, content);
	const forbidden = mergeForbidden(context.playerPartyId, partner.partyId, content);
	const leaderId =
		partner.leaderId ??
		(partner.partyId === null ? null : (context.world.parties[partner.partyId]?.leaderId ?? null));
	const base: MergeOffer = {
		contestantId: partner.contestantId,
		partyId: partner.partyId,
		leaderId,
		proximity,
		chancePercent: 0,
		forbidden,
		issue: null,
		factors: []
	};
	if (proximity === 'unthinkable') {
		const cordon = cordoned(own.partyId, content) || cordoned(partner.partyId, content);
		return {
			...base,
			issue: cordon
				? 'Le cordon sanitaire interdit toute alliance avec cette liste.'
				: 'Trop loin de vous : aucune négociation possible.',
			factors: [
				{ label: cordon ? 'Cordon sanitaire' : 'Positions inconciliables', favorable: false }
			]
		};
	}
	const factors: MergeFactor[] = [];
	let chance =
		proximity === 'natural'
			? rules.naturalChancePercent
			: proximity === 'compatible'
				? rules.compatibleChancePercent
				: rules.againstNatureChancePercent;
	factors.push({
		label:
			proximity === 'natural'
				? 'Alliée naturelle'
				: proximity === 'compatible'
					? 'Positions compatibles'
					: 'Alliance contre-nature',
		favorable: proximity !== 'against_nature'
	});
	// Rapport des scores : une liste qui apporte beaucoup de voix est plus courtisée.
	const ratio = own.firstRound / Math.max(1, partner.firstRound);
	const score = Math.max(
		-rules.scorePoints,
		Math.min(rules.scorePoints, Math.round((ratio - 1) * rules.scorePoints))
	);
	chance += score;
	if (score !== 0) {
		factors.push({
			label: score > 0 ? 'Votre liste pèse plus lourd' : 'Votre liste pèse moins lourd',
			favorable: score > 0
		});
	}
	// Relation avec la tête de liste, si le joueur la connaît.
	const relation = leaderId === null ? undefined : context.relationships[leaderId];
	if (relation) {
		const points = Math.round((relation.attitude * rules.relationPoints) / 100);
		chance += points;
		if (points !== 0) {
			factors.push({
				label: points > 0 ? 'Bonnes relations avec sa tête' : 'Relations tendues avec sa tête',
				favorable: points > 0
			});
		}
	}
	// Position du parti du joueur : une alliance interdite inquiète le partenaire.
	if (forbidden) {
		chance -= rules.vetoPoints;
		factors.push({
			label: `Interdite par le ${partyLabel(context.playerPartyId, content)}`,
			favorable: false
		});
	}
	return {
		...base,
		chancePercent: Math.max(rules.minChancePercent, Math.min(rules.maxChancePercent, chance)),
		factors
	};
}

/**
 * Listes qualifiées que le joueur peut solliciter, par part du premier tour
 * décroissante ; vide si le joueur ne peut pas fusionner à ce scrutin.
 */
export function mergeOffers(
	report: BallotReport,
	context: MergeContext,
	content: Content
): MergeOffer[] {
	const own = report.contestants.find((contestant) => contestant.player);
	if (!own) return [];
	return report.contestants
		.filter((contestant) => !contestant.player && contestant.status === 'qualified')
		.sort((a, b) => b.firstRound - a.firstRound || a.contestantId.localeCompare(b.contestantId))
		.map((partner) => appraise(own, partner, context, content));
}

/** Réponse de la liste sollicitée : un tirage unique sur le PRNG. */
export function drawMerge(offer: MergeOffer, rng: RngState): { accepted: boolean; rng: RngState } {
	if (offer.issue !== null) return { accepted: false, rng };
	const draw = nextInt(rng, 1, 100);
	return { accepted: draw.value <= offer.chancePercent, rng: draw.rng };
}

/** Appréciation qualitative d'une chance d'acceptation. */
export function mergeChanceLabel(offer: Pick<MergeOffer, 'chancePercent' | 'issue'>): string {
	if (offer.issue !== null) return 'Exclue';
	const chance = offer.chancePercent;
	if (chance >= 75) return 'Très probable';
	if (chance >= 55) return 'Probable';
	if (chance >= 35) return 'Incertaine';
	if (chance >= 15) return 'Peu probable';
	return 'Très improbable';
}

export const MERGE_PROXIMITY_LABELS: Readonly<Record<MergeProximity, string>> = {
	natural: 'Alliée naturelle',
	compatible: 'Compatible',
	against_nature: 'Contre-nature',
	unthinkable: 'Impensable'
};
