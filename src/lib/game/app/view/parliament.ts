/**
 * Parlement et Matignon (B-37) : l'Assemblée vue depuis l'onglet Le Parlement
 * (député, sénateur) ou Le Gouvernement (ministre, Premier ministre). Majorité
 * et cohésion en mots et en hémicycle, texte en discussion et ce qu'il change,
 * motion de censure, dissolution, derniers scrutins, passages à Matignon.
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée (les prévisions sont celles d'un décompte de
 * couloir, sans l'aléa du scrutin). Point d’entrée : `../view-model.ts`.
 */
import type { Content } from '../../content/types.ts';
import {
	activeMandates,
	billDefinition,
	expectedBillVotes,
	expectedCensureVotes,
	formatTurn,
	inMajority,
	isDeputy,
	isPrimeMinister,
	majoritySeats,
	scheduledBallot,
	type GameState,
	type ParliamentVoteRecord
} from '../../engine/index.ts';
import { countOf } from '../format.ts';
import { seriesColor } from './candidacy.ts';
import { MANDATE_END_LABELS, parliamentVoteText } from './shared.ts';

export type ParliamentTone = 'good' | 'warning' | 'danger';

/** Groupe touché par un texte : ce que lui fait un vote pour. */
export interface BillStakeView {
	readonly label: string;
	readonly value: number;
}

export interface BillView {
	readonly title: string;
	readonly summary: string;
	/** « Vote au 2e trimestre 2008 » ou « 49.3 engagé ». */
	readonly status: string;
	/** Prévision qualitative du vote (décompte de couloir), sans l'aléa. */
	readonly forecast: string;
	readonly forecastTone: ParliamentTone;
	/** Effets sur le pays s'il est adopté. */
	readonly adopted: string;
	/** Soutiens qui aiment ou détestent le texte (un vote pour les réjouit ou les fâche). */
	readonly stakes: readonly BillStakeView[];
	/** Votre vote, une fois décidé. */
	readonly yourVote: string | null;
	/** Ce que le joueur peut y faire. */
	readonly yourPart: string;
}

export interface CensureView {
	readonly dateLabel: string;
	readonly cause: string;
	readonly forecast: string;
	readonly forecastTone: ParliamentTone;
	readonly yourPart: string | null;
}

export interface ParliamentVoteView {
	readonly key: string;
	readonly dateLabel: string;
	readonly kind: string;
	readonly text: string;
	readonly passed: boolean;
	readonly decisive: boolean;
}

export interface MatignonView {
	readonly current: boolean;
	readonly period: string;
	readonly duration: string;
	readonly adopted: number;
	readonly forced: number;
	readonly censuresSurvived: number;
	readonly confidenceWon: number;
	readonly end: string | null;
}

export interface ParliamentView {
	/** Ligne de résumé de la section (onglets Le Parlement, Le Gouvernement). */
	readonly summary: string;
	/** Votre place : « Vous siégez dans la majorité », « Vous êtes à Matignon »… */
	readonly role: string;
	readonly majority: { readonly party: string; readonly acronym: string; readonly color: string };
	readonly cohesion: number;
	readonly cohesionLabel: string;
	readonly cohesionTone: ParliamentTone;
	readonly cohesionHint: string;
	/** Hémicycle de couloir : fidèles, hésitants, opposition (sièges arrondis). */
	readonly seats: {
		readonly total: number;
		readonly majority: number;
		readonly loyal: number;
		readonly wavering: number;
		readonly opposition: number;
	};
	readonly bill: BillView | null;
	readonly nextBill: string | null;
	readonly censure: CensureView | null;
	readonly confidence: string | null;
	readonly dissolution: string | null;
	readonly votes: readonly ParliamentVoteView[];
	readonly matignon: readonly MatignonView[];
}

function capitalize(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Cohésion en mots (pas de chiffre au premier coup d'œil). */
export function cohesionWords(cohesion: number): { label: string; tone: ParliamentTone } {
	if (cohesion >= 65) return { label: 'Majorité soudée', tone: 'good' };
	if (cohesion >= 50) return { label: 'Majorité solide', tone: 'good' };
	if (cohesion >= 40) return { label: 'Majorité divisée', tone: 'warning' };
	return { label: 'Majorité au bord de la rupture', tone: 'danger' };
}

/** Prévision d'un vote d'après l'écart attendu à la majorité absolue. */
function forecastWords(
	margin: number,
	noise: number,
	words: readonly [string, string, string]
): { forecast: string; tone: ParliamentTone } {
	if (margin > noise) return { forecast: words[0], tone: 'good' };
	if (margin >= -noise) return { forecast: words[1], tone: 'warning' };
	return { forecast: words[2], tone: 'danger' };
}

const VOTE_KIND_LABELS: Readonly<Record<ParliamentVoteRecord['kind'], string>> = {
	bill: 'Texte adopté',
	rejected: 'Texte rejeté',
	forced: '49.3',
	censure: 'Censure',
	confidence: 'Confiance'
};

const PLAYER_VOTE_LABELS: Readonly<
	Record<NonNullable<ParliamentVoteRecord['playerVote']>, string>
> = {
	for: 'Vous votez pour.',
	against: 'Vous votez contre.',
	abstain: 'Vous vous abstenez.',
	censure: 'Vous votez la censure.',
	spare: 'Vous ne votez pas la censure.'
};

const DEFENSE_LABELS = {
	combat: 'Vous monterez à la tribune pour un discours de combat.',
	concessions: 'Vous négociez avec les hésitants, texte par texte.',
	threaten: 'Vous menacez de dissolution : si la censure passe, le président dissoudra.'
} as const;

export function buildParliament(state: GameState, content: Content): ParliamentView | null {
	const parliament = state.world.parliament;
	if (!parliament) return null;
	const rules = content.balance.parliament;
	const mandates = state.mandates;
	const deputy = isDeputy(mandates);
	const pm = isPrimeMinister(mandates);
	const government = activeMandates(mandates).some(
		(mandate) => content.mandates[mandate.mandateId]?.endsWithGovernment === true
	);
	const senator = activeMandates(mandates).some(
		(mandate) => mandate.mandateId === 'mandate.senator'
	);
	const majority = inMajority(state.player, state.world);
	const governing = content.parties[state.world.governingPartyId];
	const role = pm
		? 'Vous êtes à Matignon : la majorité est la vôtre, ses humeurs aussi.'
		: government
			? 'Vous êtes au gouvernement : sa survie dépend de la majorité.'
			: deputy
				? majority
					? 'Vous siégez dans la majorité.'
					: 'Vous siégez dans l’opposition.'
				: senator
					? 'Vous siégez au Sénat : l’Assemblée a le dernier mot.'
					: 'Vous suivez les débats depuis les tribunes.';
	const words = cohesionWords(parliament.cohesion);
	const majoritySeatsCount = majoritySeats(content);
	const expected = expectedBillVotes(parliament.cohesion, { divisive: 0 }, content);
	const total = rules.seats;
	const loyal = Math.max(0, Math.min(total, expected - rules.voteNoise));
	const wavering = Math.max(0, Math.min(total - loyal, rules.voteNoise * 2));

	const billState = parliament.bill;
	const definition = billState ? billDefinition(content, billState.billId) : undefined;
	let bill: BillView | null = null;
	if (billState && definition) {
		const margin = expectedBillVotes(parliament.cohesion, definition, content) - majoritySeatsCount;
		const forecast = forecastWords(margin, rules.voteNoise, [
			'Majorité assurée',
			'Vote serré',
			'Majorité introuvable'
		]);
		const adopted = (['economy', 'socialClimate', 'stability'] as const)
			.filter((indicator) => (definition.adopted[indicator] ?? 0) !== 0)
			.map((indicator) => {
				const value = definition.adopted[indicator] ?? 0;
				const name = {
					economy: 'économie',
					socialClimate: 'climat social',
					stability: 'stabilité'
				}[indicator];
				return `${name} ${value > 0 ? '+' : '−'} ${Math.abs(value)}`;
			})
			.join(', ');
		bill = {
			title: capitalize(definition.title),
			summary: definition.summary,
			status: billState.forced
				? '49.3 engagé : adopté sans vote à la fin du trimestre'
				: `Vote au ${formatTurn(billState.voteTurn)}${billState.obstructed ? ', après l’obstruction' : ''}`,
			forecast: forecast.forecast,
			forecastTone: forecast.tone,
			adopted: adopted ? `S’il est adopté : ${adopted}.` : 'Sans effet notable sur le pays.',
			stakes: definition.voters.map((voter) => ({
				label: content.supportGroups[voter.group]?.label ?? voter.group,
				value: voter.value
			})),
			yourVote: billState.playerVote ? PLAYER_VOTE_LABELS[billState.playerVote] : null,
			yourPart: pm
				? billState.forced
					? 'Vous avez engagé la responsabilité du gouvernement : la censure suit.'
					: 'Vote incertain ? Le 49.3 le fait passer sans vote, au prix d’une motion de censure (carte « Engager la responsabilité »).'
				: deputy
					? billState.forced
						? 'Le gouvernement passe en force : la motion de censure viendra.'
						: 'Vous voterez au début du trimestre du vote : pour, contre, ou autrement.'
					: 'Seuls les députés votent ; le Sénat a déjà donné son avis, que personne n’a lu.'
		};
	}

	const censureState = parliament.censure;
	let censure: CensureView | null = null;
	if (censureState) {
		const defense = pm && censureState.defense ? rules.defenseVotes[censureState.defense] : 0;
		const margin =
			majoritySeatsCount - (expectedCensureVotes(parliament.cohesion, content) - defense);
		const forecast = forecastWords(margin, rules.voteNoise, [
			'Censure en échec',
			'Vote serré',
			'Chute probable'
		]);
		censure = {
			dateLabel: `Vote au ${formatTurn(censureState.turn)}`,
			cause:
				censureState.cause === 'forced'
					? 'Déposée après le 49.3.'
					: censureState.cause === 'player'
						? 'Déposée par votre groupe, à votre initiative.'
						: `Déposée par l’opposition contre le gouvernement ${governing?.acronym ?? ''}.`.replace(
								' .',
								'.'
							),
			forecast: forecast.forecast,
			forecastTone: forecast.tone,
			yourPart: censureState.playerVote
				? PLAYER_VOTE_LABELS[censureState.playerVote]
				: censureState.defense
					? DEFENSE_LABELS[censureState.defense]
					: pm
						? 'Vous choisirez votre défense au début du trimestre du vote.'
						: deputy
							? 'Vous voterez au début du trimestre du vote.'
							: null
		};
	}

	const legislative = content.electionIds.find(
		(id) => content.elections[id]?.decidesGovernment === true
	);
	const early = legislative ? scheduledBallot(state.ballots, legislative) : null;
	const now = state.turn;
	const matignon = parliament.matignon
		.map((entry, index) => {
			const until = entry.until ?? now;
			const quarters = Math.max(1, until - entry.since);
			return {
				key: index,
				view: {
					current: entry.until === null,
					period:
						entry.until === null
							? `Depuis le ${formatTurn(entry.since)}`
							: `${formatTurn(entry.since)} – ${formatTurn(entry.until)}`,
					duration: countOf(quarters, 'trimestre'),
					adopted: entry.adopted,
					forced: entry.forced,
					censuresSurvived: entry.censuresSurvived,
					confidenceWon: entry.confidenceWon,
					end: entry.end ? capitalize(MANDATE_END_LABELS[entry.end]) : null
				}
			};
		})
		.reverse()
		.map((entry) => entry.view);

	const affair = parliament.dissolution
		? 'Assemblée dissoute'
		: censure
			? 'motion de censure déposée'
			: bill
				? `${definition?.title ?? 'un texte'} en discussion`
				: 'pas de texte en séance';
	return {
		summary: `${words.label}, ${affair}.`,
		role,
		majority: {
			party: governing?.name ?? state.world.governingPartyId,
			acronym: governing?.acronym ?? state.world.governingPartyId,
			color: seriesColor(state.world.governingPartyId, content)
		},
		cohesion: parliament.cohesion,
		cohesionLabel: words.label,
		cohesionTone: words.tone,
		cohesionHint:
			words.tone === 'danger'
				? 'Les frondeurs ne se cachent plus ; une motion de censure peut passer.'
				: words.tone === 'warning'
					? 'Les textes difficiles passent de justesse ; l’opposition flaire la faille.'
					: 'Les textes passent, les frondeurs se taisent ou presque.',
		seats: {
			total,
			majority: majoritySeatsCount,
			loyal,
			wavering,
			opposition: Math.max(0, total - loyal - wavering)
		},
		bill,
		nextBill:
			bill === null && !parliament.dissolution
				? `Prochain texte inscrit au ${formatTurn(Math.max(now, parliament.nextBillTurn))}.`
				: null,
		censure,
		confidence:
			parliament.confidenceTurn !== null
				? 'Question de confiance posée : l’Assemblée vote à la fin du trimestre.'
				: null,
		dissolution: parliament.dissolution
			? `Assemblée dissoute${parliament.dissolution.byPlayer ? ' à votre demande' : ' par le président'} : législatives anticipées${early ? ` au ${formatTurn(early.turn)}` : ''}.`
			: null,
		votes: [...parliament.votes].reverse().map((vote, index) => ({
			key: `${vote.turn}-${index}`,
			dateLabel: formatTurn(vote.turn),
			kind: VOTE_KIND_LABELS[vote.kind],
			text: capitalize(parliamentVoteText(vote, content)),
			passed: vote.kind === 'censure' ? !vote.passed : vote.passed,
			decisive: vote.decisive
		})),
		matignon
	};
}

/** Passages à Matignon en une ligne de bilan (B-37), `null` sans passage. */
export function matignonSummary(state: GameState): string | null {
	const entries = state.world.parliament?.matignon ?? [];
	if (entries.length === 0) return null;
	const quarters = entries.reduce(
		(total, entry) => total + Math.max(1, (entry.until ?? state.turn) - entry.since),
		0
	);
	const adopted = entries.reduce((total, entry) => total + entry.adopted, 0);
	const forced = entries.reduce((total, entry) => total + entry.forced, 0);
	const survived = entries.reduce((total, entry) => total + entry.censuresSurvived, 0);
	return `${countOf(quarters, 'trimestre')}, ${countOf(adopted, 'texte adopté', 'textes adoptés')}${forced > 0 ? ` dont ${forced} au 49.3` : ''}, ${countOf(survived, 'censure surmontée', 'censures surmontées')}`;
}
