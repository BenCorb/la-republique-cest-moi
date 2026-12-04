/**
 * Projection de la note de cabinet et du résultat des décisions (fiche tour-et-acceleration).
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Point d’entrée : `../view-model.ts`.
 */
import { OUTCOME_TITLES, outcomeSentence } from './levers.ts';
import type { Content } from '../../content/types.ts';
import { RESOURCE_IDS } from '../../content/types.ts';
import type { ChoiceRecord, GameState, HistoryEntry, QuarterSnapshot } from '../../engine/index.ts';
import {
	START_TURN,
	agendaThemeOf,
	caseStepMessage,
	displayName,
	formatTurn,
	renderTemplate
} from '../../engine/index.ts';
import type { ActionIcon } from '../../content/types.ts';
import { formatCompactRange, formatResource, quoteLabel } from '../format.ts';
import type { BallotReportView } from './career.ts';
import type { CandidacyTicketView } from './candidacy.ts';
import { quarterTickets, ticketsOf } from './candidacy.ts';
import { ballotReportView, runoffReport } from './career.ts';
import { mergeRefusalText } from './merges.ts';
import type { PlanAdjustment } from './journal.ts';
import {
	bestActivity,
	characterLines,
	familyLines,
	journalOfQuarter,
	staffLines,
	worldLines
} from './journal.ts';
import type { ChipSense, ChipView } from './shared.ts';
import {
	activistsWord,
	effectChips,
	electionName,
	eventTitle,
	lowerFirstUpper,
	mandateName,
	politicsText,
	articleTitle,
	senseOf,
	textHash
} from './shared.ts';

/**
 * Résultat du dernier choix (P3-14) : récit, variations réellement appliquées
 * (aléas compris) et détail. Tiré de l'entrée `event.resolved` du journal :
 * aucune suite programmée ni information cachée n'y figure.
 */
export interface OutcomeView {
	readonly instanceId: string;
	readonly dateLabel: string;
	readonly title: string;
	readonly choice: string;
	/** Récit du catalogue (`outcome`) ou texte de repli tiré des effets. */
	readonly text: string;
	/** Récit écrit au catalogue (sinon repli généré). */
	readonly written: boolean;
	/** Ressources, jauges, soutiens, préparation et faits, en pastilles. */
	readonly chips: readonly ChipView[];
	/** Autres conséquences constatées (mandats, partis, personnes…). */
	readonly details: readonly string[];
	/** Procès-verbal définitif après une décision d'entre-deux-tours (P3-29). */
	readonly report: BallotReportView | null;
	/** Candidature tranchée par ce choix (place sur la liste, dissidence…). */
	readonly tickets: readonly CandidacyTicketView[];
}

/** Statistique de la note : variation du trimestre et valeur atteinte (P3-14). */
export interface NoteVariationView {
	readonly identity: string;
	readonly label: string;
	/** « +3 », « −120 € », « 0 » ; `null` au premier trimestre (pas de point de départ). */
	readonly change: string | null;
	/** Valeur atteinte (« 14 », « 3 800 € »). */
	readonly value: string;
	readonly sense: ChipSense;
}

/** Graphique d'un fait marquant : procès-verbal du joueur ou parts d'un scrutin. */
export type NoteChartView =
	| { readonly kind: 'report'; readonly report: BallotReportView }
	| {
			readonly kind: 'shares';
			readonly rows: readonly {
				readonly label: string;
				readonly percent: number;
				readonly mine: boolean;
			}[];
	  };

/**
 * Fait marquant entre deux trimestres (P3-14) : élection, alternance, mandat,
 * dirigeant de parti, justice, entourage, événement. Titre court, une phrase,
 * graphique éventuel ; uniquement des faits publics déjà inscrits au journal.
 */
export interface NoteHighlightView {
	readonly key: string;
	readonly kind:
		| 'victory'
		| 'defeat'
		| 'ballot'
		| 'mandate'
		| 'party'
		| 'justice'
		| 'people'
		| 'event'
		| 'institution'
		| 'activity'
		| 'press';
	readonly tone: ChipSense;
	readonly title: string;
	readonly text: string;
	readonly chart: NoteChartView | null;
	/** Bilan électoral de la carrière, joint au résultat d'une candidature. */
	readonly record: { readonly won: number; readonly lost: number } | null;
	/**
	 * Effets observables propres au fait (PT-B1-003) : pastilles de l'événement
	 * lui-même, jamais la variation nette du trimestre ; vide pour les autres faits.
	 */
	readonly chips: readonly ChipView[];
	/** Autres conséquences de l'événement (mandats, partis, personnes…), repliées. */
	readonly details: readonly string[];
	/** Écran où poursuivre (piste UI 11), sinon `null`. */
	readonly link?: { readonly tab: 'france' | 'quarter'; readonly label: string } | null;
	/** Article de presse (B-21) : titre du journal, pour la coupure. */
	readonly source?: string | null;
	/** « Le coup du trimestre » (B-21) : la carte jouée, au gabarit de l'agenda. */
	readonly card?: {
		readonly label: string;
		readonly icon: ActionIcon | null;
		readonly theme: string | null;
		readonly timeCost: number;
	} | null;
}

/**
 * Activité jouée au trimestre (B-26) : la carte retournée au dépouillement de la
 * note, avec ses variations réelles et son issue contrastée éventuelle.
 */
export interface PlayedCardView {
	readonly key: string;
	readonly label: string;
	readonly icon: ActionIcon | null;
	readonly theme: string | null;
	readonly timeCost: number;
	/** Variations réelles de l'activité, les plus visibles d'abord. */
	readonly chips: readonly ChipView[];
	/** Issue contrastée (B-24) : coup de chance, raté, ou `null` (normale). */
	readonly outcome: 'lucky' | 'flop' | null;
	/** Mot du tampon de l'issue (« Heureux hasard », « Raté »), sinon `null`. */
	readonly outcomeLabel: string | null;
	/** L'activité qui a le plus rapporté (« Le coup du trimestre »). */
	readonly best: boolean;
}

/**
 * Palier franchi au trimestre (B-26) : tampon officiel posé en travers de la note.
 * Base militante qui monte d'un palier, promotion ou victoire au congrès du parti.
 */
export interface NoteMilestoneView {
	readonly key: string;
	/** Mot du tampon (« Comité local »). */
	readonly stamp: string;
	/** Phrase pour le lecteur d'écran et la légende (« Palier franchi : … »). */
	readonly caption: string;
}

/**
 * Note de cabinet du dernier trimestre (P3-14, version « suivi de partie ») :
 * nouvelle date, évolution des statistiques, faits marquants entre les deux
 * trimestres. Tirée du journal sauvegardé : rouvrable, jamais rejouée.
 */
export interface QuarterNoteView {
	readonly key: string;
	/** Trimestre qui commence (« T2 2004 »). */
	readonly dateLabel: string;
	/** Trimestre écoulé. */
	readonly endedLabel: string;
	/** Premier trimestre : valeurs atteintes sans variation. */
	readonly first: boolean;
	readonly variations: readonly NoteVariationView[];
	/** Soutiens des groupes qui ont bougé au trimestre (playtest 0.3.0), dans l'ordre du catalogue. */
	readonly supports: readonly NoteVariationView[];
	readonly highlights: readonly NoteHighlightView[];
	/** Autres faits du trimestre laissés au journal. */
	readonly journalLines: number;
	/** Activités retirées du plan reconduit (P3-11). */
	readonly adjustments: readonly string[];
	/** Activités jouées, dans l'ordre du plan (B-26, dépouillement). */
	readonly played: readonly PlayedCardView[];
	/** Palier le plus marquant du trimestre (B-26), sinon `null`. */
	readonly milestone: NoteMilestoneView | null;
	/** Candidatures déclarées ou tranchées au trimestre : rang, parti, investiture. */
	readonly candidacies: readonly CandidacyTicketView[];
}

/** Activités du trimestre en cartes (B-26), dans l'ordre d'exécution. */
function playedCards(entry: HistoryEntry, state: GameState, content: Content): PlayedCardView[] {
	const best = bestActivity(entry);
	return entry.steps.flatMap((step, index): PlayedCardView[] => {
		const definition = content.actions[step.id];
		// Démarches sans temps (B-05) : signées, pas jouées ; elles restent au journal.
		if (step.kind !== 'action' || (definition?.timeCost ?? 0) === 0) return [];
		const { chips } = effectChips({ ...step, people: [] }, state, content);
		return [
			{
				key: `${index}:${step.id}`,
				label: definition?.label ?? step.id,
				icon: definition?.icon ?? null,
				theme: agendaThemeOf(definition, content),
				timeCost: definition?.timeCost ?? 0,
				chips,
				outcome: step.outcome,
				outcomeLabel: step.outcome ? OUTCOME_TITLES[step.outcome] : null,
				best: step === best
			}
		];
	});
}

/**
 * Palier du trimestre (B-26) : chef du parti, puis cadre, puis base militante qui
 * monte. Une seule cérémonie par note ; les reculs restent des faits ordinaires.
 */
function quarterMilestone(entry: HistoryEntry, content: Content): NoteMilestoneView | null {
	const ranks = (entry.deadlines?.mandates ?? []).flatMap((change) =>
		change.kind === 'partyRank' ? [change] : []
	);
	const party = (partyId: string): string => content.parties[partyId]?.acronym ?? partyId;
	const leader = ranks.find(
		(change) => change.rank === 'leader' && change.reason === 'congress_won'
	);
	if (leader)
		return {
			key: `party:${leader.partyId}:leader`,
			stamp: 'Chef du parti',
			caption: `Palier franchi : le congrès vous porte à la tête du ${party(leader.partyId)}.`
		};
	const cadre = ranks.find((change) => change.rank === 'cadre' && change.reason === 'promotion');
	if (cadre)
		return {
			key: `party:${cadre.partyId}:cadre`,
			stamp: 'Cadre du parti',
			caption: `Palier franchi : le ${party(cadre.partyId)} vous compte parmi ses cadres.`
		};
	const base = entry.activists;
	if (base && base.tierAfter !== base.tierBefore) {
		const tiers = content.balance.activists.tiers;
		const after = tiers.findIndex((tier) => tier.id === base.tierAfter);
		if (after > tiers.findIndex((tier) => tier.id === base.tierBefore)) {
			const label = tiers[after]?.label ?? base.tierAfter;
			return {
				key: `activists:${base.tierAfter}`,
				stamp: label,
				caption: `Palier franchi : votre base militante devient « ${label} ».`
			};
		}
	}
	return null;
}

/** Phrase de repli (choix sans récit au catalogue) : sobre, tirée de l'effet le plus visible. */
function fallbackOutcome(entry: ChoiceRecord, label: string): string {
	const opening = `Vous tranchez : ${quoteLabel(label)}.`;
	const money = entry.changes.find((change) => change.resource !== 'influence');
	const influence = entry.changes.find((change) => change.resource === 'influence');
	const stress = entry.gauges.find((change) => change.gauge === 'player.stress');
	const support = entry.politics.find((change) => change.kind === 'support');
	if (money && money.delta < 0)
		return `${opening} La dépense est actée ; le service comptable soupire, mais signe.`;
	if (money && money.delta > 0)
		return `${opening} Les fonds arrivent ; personne ne demande trop d’où.`;
	if (influence && influence.delta > 0)
		return `${opening} Quelques portes s’entrouvrent ; on retient votre nom.`;
	if (influence && influence.delta < 0) return `${opening} Quelques portes se referment, poliment.`;
	if (support?.kind === 'support')
		return support.delta > 0
			? `${opening} L’écho est plutôt bon chez ceux qui comptent.`
			: `${opening} Certains électeurs froncent les sourcils.`;
	if (stress && stress.delta > 0) return `${opening} Vous le sentez passer.`;
	if (stress && stress.delta < 0) return `${opening} Vous respirez un peu mieux.`;
	return `${opening} L’affaire est classée, pour l’instant.`;
}

export function buildOutcome(state: GameState, content: Content): OutcomeView | null {
	const entry = state.history.findLast(
		(candidate): candidate is ChoiceRecord => candidate.type === 'event.resolved'
	);
	if (!entry) return null;
	const definition = content.events[entry.eventId];
	const quarter = state.history.find(
		(candidate): candidate is HistoryEntry =>
			candidate.type === 'turn.resolved' &&
			candidate.events.some((event) => event.instanceId === entry.instanceId)
	);
	const actors =
		quarter?.events.find((event) => event.instanceId === entry.instanceId)?.actors ?? {};
	const render = (text: string): string => renderTemplate(text, actors, content, state.characters);
	const choice =
		definition?.blocking === true
			? definition.choices.find((candidate) => candidate.id === entry.choiceId)
			: undefined;
	const label = choice ? render(choice.label) : entry.choiceId;
	const variants = choice?.outcome ?? [];
	const written = variants.length > 0;
	// Fusion refusée (B-15) : le récit du catalogue suppose l'accord, on le remplace.
	const runoff = entry.politics.find((change) => change.kind === 'runoff');
	const refused = runoff?.merge && !runoff.merge.accepted ? runoff : null;
	const text = refused
		? mergeRefusalText(refused.campaignId, refused.merge!, state, content)
		: written
			? render(variants[textHash(entry.instanceId) % variants.length]!)
			: fallbackOutcome(entry, label);
	const { chips, details } = effectChips(entry, state, content);
	if (entry.deathCause) details.push('Fin de carrière.');
	return {
		instanceId: entry.instanceId,
		dateLabel: formatTurn(entry.turn),
		title: definition ? render(definition.title) : entry.eventId,
		choice: label,
		text,
		written,
		chips,
		details,
		report: runoffReport(entry, state, content),
		tickets: ticketsOf(entry.politics, state, content)
	};
}

const NOTE_VARIATIONS: readonly {
	readonly key: keyof QuarterSnapshot;
	readonly identity: string;
	readonly label: string;
	/** 1 : une hausse est un gain ; −1 : une hausse est un coût. */
	readonly good: 1 | -1;
}[] = [
	{ key: 'influence', identity: 'influence', label: 'Influence', good: 1 },
	{
		key: 'politicalBudgetCents',
		identity: 'politicalBudgetCents',
		label: 'Budget politique',
		good: 1
	},
	{ key: 'personalCashCents', identity: 'personalCashCents', label: 'Argent personnel', good: 1 },
	{ key: 'popularity', identity: 'popularity', label: 'Popularité', good: 1 },
	{ key: 'health', identity: 'player.health', label: 'Santé', good: 1 },
	{ key: 'stress', identity: 'player.stress', label: 'Stress', good: -1 }
];

/** Faits marquants retenus dans la note ; les autres restent au journal. */
const MAX_HIGHLIGHTS_IN_NOTE = 5;

/** Phrase d'un résultat de candidature, selon l'écart (variante fixe, pas de hasard). */
function campaignSentence(won: boolean, percent: number, rival: string): string {
	const against = rival ? ` face à ${rival}` : '';
	if (won) {
		if (percent >= 60)
			return `Raz-de-marée : ${percent} % des voix${against}. Les militants n’ont même pas eu le temps de s’inquiéter.`;
		if (percent < 53)
			return `D’un cheveu : ${percent} %${against}. Le recomptage n’y changera rien, l’écharpe est à vous.`;
		return `Vous l’emportez avec ${percent} %${against}. La soirée électorale se prolonge tard.`;
	}
	if (percent >= 47)
		return `Défaite d’un souffle : ${percent} %${against}. La notoriété progresse, la fatigue aussi.`;
	return `Défaite nette : ${percent} %${against}. Les affiches restent sur les murs, les militants rentrent chez eux.`;
}

function reportChart(
	ballotIdValue: string | null,
	state: GameState,
	content: Content
): NoteChartView | null {
	const ballot = state.ballots.find((entry) => entry.ballotId === ballotIdValue);
	const report = ballot ? ballotReportView(ballot, state, content) : null;
	return report ? { kind: 'report', report } : null;
}

function noteHighlights(
	entry: HistoryEntry,
	state: GameState,
	content: Content
): NoteHighlightView[] {
	const items: NoteHighlightView[] = [];
	// Objectif de carrière (P3-38, B-22) : salué, ou constaté trahi, au trimestre où il se joue.
	const ambition = state.player.ambition;
	const ambitionLabel = ambition ? content.ambitions[ambition.ambitionId]?.label : undefined;
	if (ambition && ambitionLabel && ambition.achievedTurn === entry.turn + 1) {
		items.push({
			key: `ambition:${ambition.ambitionId}`,
			kind: 'victory',
			tone: 'gain',
			title: `Objectif atteint en ${ambition.achievedTurn - START_TURN} trimestres — ${ambitionLabel}`,
			text: 'Le cap fixé à trente ans est atteint. La carrière peut continuer, ou s’arrêter là : la retraite se signe en démarche.',
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	} else if (ambition && ambitionLabel && ambition.betrayedTurn === entry.turn + 1) {
		items.push({
			key: `ambition:${ambition.ambitionId}`,
			kind: 'defeat',
			tone: 'cost',
			title: `Objectif trahi — ${ambitionLabel}`,
			text: 'Le militant de trente ans ne s’y serait pas reconnu. Le bilan s’en souviendra.',
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	const record = {
		won: state.campaigns.filter((campaign) => campaign.status === 'won').length,
		lost: state.campaigns.filter((campaign) => campaign.status === 'lost').length
	};
	const deadlines = entry.deadlines;
	const ownBallots = new Set<string>();
	for (const result of deadlines?.campaigns ?? []) {
		const campaign = state.campaigns.find(
			(candidate) => candidate.campaignId === result.campaignId
		);
		if (campaign) ownBallots.add(campaign.ballotId);
		const label = electionName(campaign?.electionId ?? '', state, content);
		const rival = result.opponentId ? state.characters[result.opponentId] : undefined;
		const rivalName = rival ? displayName(rival) : '';
		if (result.status === 'disqualified' || result.playerPercent === null) {
			items.push({
				key: `campaign:${result.campaignId}`,
				kind: 'defeat',
				tone: 'cost',
				title: `Candidature invalidée — ${label}`,
				text: `Votre candidature n’a pas été retenue : ${result.reason ?? 'conditions non remplies'}.`,
				chart: null,
				record,
				chips: [],
				details: []
			});
			continue;
		}
		const won = result.status === 'won';
		items.push({
			key: `campaign:${result.campaignId}`,
			kind: won ? 'victory' : 'defeat',
			tone: won ? 'gain' : 'cost',
			title: `${won ? 'Victoire' : 'Défaite'} — ${label}`,
			text: campaignSentence(won, result.playerPercent, rivalName),
			chart: reportChart(campaign?.ballotId ?? null, state, content),
			record,
			chips: [],
			details: []
		});
	}
	// Premier tour sans vainqueur : le second attend la décision du joueur (P3-29).
	for (const campaignIdValue of deadlines?.runoffs ?? []) {
		const campaign = state.campaigns.find((candidate) => candidate.campaignId === campaignIdValue);
		if (!campaign) continue;
		ownBallots.add(campaign.ballotId);
		items.push({
			key: `runoff:${campaignIdValue}`,
			kind: 'ballot',
			tone: 'risk',
			title: `Premier tour — ${electionName(campaign.electionId, state, content)}`,
			text: 'Aucune majorité au premier tour : le second se joue dans quelques jours, et la décision vous revient.',
			chart: reportChart(campaign.ballotId, state, content),
			record: null,
			chips: [],
			details: []
		});
	}
	for (const result of deadlines?.ballots ?? []) {
		if (ownBallots.has(result.ballotId)) continue;
		const ballot = state.ballots.find((entry) => entry.ballotId === result.ballotId);
		const winner = content.parties[result.winnerPartyId]?.name ?? result.winnerPartyId;
		const alternance = result.governingAfter !== result.governingBefore;
		const mine = state.player.partyId;
		items.push({
			key: `ballot:${result.ballotId}`,
			kind: 'ballot',
			tone: alternance ? 'risk' : 'neutral',
			title: `${alternance ? 'Alternance' : 'Scrutin'} — ${electionName(result.electionId, state, content)}`,
			text: alternance
				? `Le ${content.parties[result.governingAfter]?.name ?? result.governingAfter} forme le nouveau gouvernement ; le ${content.parties[result.governingBefore]?.name ?? result.governingBefore} passe dans l’opposition.`
				: `Le ${winner} arrive en tête.`,
			// Procès-verbal du territoire, comme pour une candidature (P3-29) ; à défaut, les parts.
			chart: ballot?.report
				? reportChart(ballot.ballotId, state, content)
				: ballot?.shares
					? {
							kind: 'shares',
							rows: ballot.shares.slice(0, 5).map((share) => ({
								label: content.parties[share.partyId]?.acronym ?? share.partyId,
								percent: share.percent,
								mine: share.partyId === mine
							}))
						}
					: null,
			record: null,
			chips: [],
			details: []
		});
	}
	for (const change of deadlines?.mandates ?? []) {
		if (change.kind !== 'mandateEnded') continue;
		items.push({
			key: `mandate:${change.instanceId}`,
			kind: 'mandate',
			tone: 'neutral',
			title: `Fin de mandat — ${mandateName(change.mandateId, state, content)}`,
			text: 'Le mandat arrive à son terme ; le bureau se vide, les cartons se remplissent.',
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	for (const step of entry.justice?.cases ?? []) {
		items.push({
			key: `case:${step.caseId}:${step.kind}`,
			kind: 'justice',
			tone: 'risk',
			title: 'Justice',
			text: caseStepMessage(step.caseId, step.kind, state, content),
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	// Recrutement tenté au trimestre (PT-B1-005) : acceptation ou refus du candidat.
	for (const change of entry.steps.flatMap((step) => step.politics)) {
		if (change.kind !== 'hired' && change.kind !== 'hireRefused') continue;
		const character = state.characters[change.characterId];
		const name = character ? displayName(character) : 'Le candidat';
		const post = content.posts[change.postId]?.label ?? change.postId;
		const member = state.staff.find(
			(entry) => entry.characterId === change.characterId && entry.postId === change.postId
		);
		items.push({
			key: `recruitment:${change.characterId}`,
			kind: 'people',
			tone: change.kind === 'hired' ? 'gain' : 'cost',
			title: change.kind === 'hired' ? 'Recrutement conclu' : 'Offre déclinée',
			text:
				change.kind === 'hired'
					? `${name} accepte le poste « ${post} »${member ? ` pour ${formatResource('politicalBudgetCents', member.salaryCents)} par trimestre` : ''} et se met au travail dès ce trimestre.`
					: change.counterCents === null
						? `${name} décline le poste « ${post} » et quitte la présélection. Aucune prime n’a été versée ; le poste reste à pourvoir.`
						: `${name} décline le poste « ${post} », mais fait savoir qu’il accepterait ${formatResource('politicalBudgetCents', change.counterCents)} par trimestre. La proposition tient un trimestre ; sans réponse, il partira.`,
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	// Cartes ciblées sur un rival (B-33) et scandales offensifs (B-34) : l'issue de chaque carte.
	for (const [index, step] of entry.steps.entries()) {
		const changes = step.politics.filter((change) => change.kind === 'rival');
		if (changes.length === 0) continue;
		const setback = changes.some((change) =>
			['leakTraced', 'denied', 'backfire', 'pactRefused', 'rallyRefused'].includes(change.change)
		);
		items.push({
			key: `rival-card:${index}`,
			kind: 'people',
			tone: setback ? 'cost' : 'gain',
			title: content.actions[step.id]?.label ?? 'Rivaux',
			text: lowerFirstUpper(politicsText(changes, content, state.characters)) + '.',
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	for (const line of worldLines(entry.world, state, content)) {
		items.push({
			key: `party:${items.length}`,
			kind: 'party',
			tone: 'neutral',
			title: 'Vie des partis',
			text: line.text,
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	for (const line of [
		...staffLines(entry.staff, state, content),
		...familyLines(entry.family, state),
		...characterLines(entry.characters, state)
	]) {
		if (line.kind !== 'people' && line.kind !== 'career') continue;
		items.push({
			key: `people:${items.length}`,
			kind: 'people',
			tone: 'neutral',
			title: 'Entourage',
			text: line.text,
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	// Rivaux incarnés (B-33) : révélations, scrutins, ralliements, trahisons, sorties.
	if (entry.rivals && entry.rivals.length > 0) {
		items.push({
			key: 'rivals',
			kind: 'people',
			tone: 'neutral',
			title: 'Rivaux',
			text: lowerFirstUpper(politicsText(entry.rivals, content, state.characters)) + '.',
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	const base = entry.activists;
	if (base && base.tierAfter !== base.tierBefore) {
		const tiers = content.balance.activists.tiers;
		const rise =
			tiers.findIndex((tier) => tier.id === base.tierAfter) >
			tiers.findIndex((tier) => tier.id === base.tierBefore);
		const label = tiers.find((tier) => tier.id === base.tierAfter)?.label ?? base.tierAfter;
		items.push({
			key: 'activists',
			kind: 'people',
			tone: rise ? 'gain' : 'cost',
			title: 'Base militante',
			text: rise
				? `Votre base devient : ${label} (${activistsWord(base.total)}). Les tracts partent plus vite.`
				: `Votre base retombe : ${label} (${activistsWord(base.total)}). Les permanences sonnent creux.`,
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	if (entry.institutions && entry.institutions.politics.length > 0) {
		items.push({
			key: 'institutions',
			kind: 'institution',
			tone: 'neutral',
			title: 'Institutions',
			text: lowerFirstUpper(politicsText(entry.institutions.politics, content)) + '.',
			chart: null,
			record: null,
			chips: [],
			details: []
		});
	}
	for (const event of entry.events) {
		if (event.outcome !== 'applied') continue;
		const { chips, details } = effectChips(event, state, content);
		items.push({
			key: `event:${event.instanceId}`,
			kind: 'event',
			tone: 'neutral',
			title: 'Événement',
			text: `${eventTitle(event.eventId, event.actors, state, content)}.`,
			chart: null,
			record: null,
			chips,
			details
		});
	}
	return items;
}

/**
 * Faits qui racontent le trimestre (piste UI 11) : l'activité qui a le plus
 * rapporté, puis l'article de presse qui vous concerne. Tirés du journal
 * sauvegardé, sans rien révéler de caché.
 */
function storyHighlights(
	entry: HistoryEntry,
	state: GameState,
	content: Content
): NoteHighlightView[] {
	const items: NoteHighlightView[] = [];
	// Issue contrastée (B-24) : le coup de chance d'abord, sinon le raté.
	const marked =
		entry.steps.find((step) => step.kind === 'action' && step.outcome === 'lucky') ??
		entry.steps.find((step) => step.kind === 'action' && step.outcome === 'flop');
	if (marked?.outcome) {
		const { chips, details } = effectChips({ ...marked, people: [] }, state, content);
		const definition = content.actions[marked.id];
		const label = definition?.label ?? marked.id;
		items.push({
			key: `outcome:${marked.id}`,
			kind: 'activity',
			tone: marked.outcome === 'lucky' ? 'gain' : 'cost',
			title: OUTCOME_TITLES[marked.outcome],
			text: `${label} : ${outcomeSentence(marked.id, marked.outcome, entry.turn, content)}`,
			chart: null,
			record: null,
			chips,
			details,
			card: {
				label,
				icon: definition?.icon ?? null,
				theme: agendaThemeOf(definition, content),
				timeCost: definition?.timeCost ?? 0
			}
		});
	}
	const best = bestActivity(entry);
	if (best && best !== marked) {
		const { chips, details } = effectChips({ ...best, people: [] }, state, content);
		const definition = content.actions[best.id];
		items.push({
			key: `activity:${best.id}`,
			kind: 'activity',
			tone: 'gain',
			title: 'Le coup du trimestre',
			text: `${definition?.label ?? best.id} : ce qui vous a le plus rapporté.`,
			chart: null,
			record: null,
			chips,
			details,
			card: {
				label: definition?.label ?? best.id,
				icon: definition?.icon ?? null,
				theme: agendaThemeOf(definition, content),
				timeCost: definition?.timeCost ?? 0
			}
		});
	}
	const article =
		entry.press?.articles.find((item) => item.tone !== 'neutral') ?? entry.press?.articles[0];
	if (article) {
		items.push({
			key: `press:${article.headlineId}:${article.mediaId}`,
			kind: 'press',
			tone:
				article.tone === 'favorable' ? 'gain' : article.tone === 'critical' ? 'cost' : 'neutral',
			title: `${content.media[article.mediaId]?.name ?? 'La presse'} parle de vous`,
			text: `« ${articleTitle(article, state, content)} »`,
			source: content.media[article.mediaId]?.name ?? 'La presse',
			chart: null,
			record: null,
			chips: [],
			details: [],
			link: { tab: 'france', label: 'Voir la presse' }
		});
	}
	return items;
}

export function buildQuarterNote(
	state: GameState,
	content: Content,
	adjustments: readonly PlanAdjustment[]
): QuarterNoteView | null {
	const quarters = state.history.filter(
		(entry): entry is HistoryEntry => entry.type === 'turn.resolved'
	);
	const entry = quarters.at(-1);
	if (!entry) return null;
	const previous = quarters.at(-2)?.snapshot ?? null;
	const now = entry.snapshot;
	const variations = NOTE_VARIATIONS.map(({ key, identity, label, good }): NoteVariationView => {
		const resource = RESOURCE_IDS.find((id) => id === key) ?? null;
		const value = resource ? formatResource(resource, now[key]) : String(now[key]);
		if (!previous) return { identity, label, change: null, value, sense: 'neutral' };
		const change = now[key] - previous[key];
		return {
			identity,
			label,
			change: formatCompactRange(resource, change, change),
			value,
			sense: senseOf(change * good)
		};
	});
	const supports = previous
		? content.supportGroupIds.flatMap((groupId): NoteVariationView[] => {
				const before = quarters.at(-2)?.supportSnapshot[groupId];
				const after = entry.supportSnapshot[groupId];
				if (before === undefined || after === undefined || after === before) return [];
				const change = after - before;
				return [
					{
						identity: groupId,
						label: content.supportGroups[groupId]?.label ?? groupId,
						change: formatCompactRange(null, change, change),
						value: String(after),
						sense: senseOf(change)
					}
				];
			})
		: [];
	const highlights = noteHighlights(entry, state, content);
	const journalLines = journalOfQuarter(entry, state, content).filter(
		(line) => line.kind !== 'step' && line.text !== 'Trimestre calme : rien à signaler.'
	).length;
	// Trois faits du trimestre au plus, puis l'activité phare et la presse (piste UI 11).
	const shown = [...highlights.slice(0, 3), ...storyHighlights(entry, state, content)].slice(
		0,
		MAX_HIGHLIGHTS_IN_NOTE
	);
	return {
		key: `t${entry.turn}`,
		dateLabel: formatTurn(entry.turn + 1),
		endedLabel: formatTurn(entry.turn),
		first: previous === null,
		variations,
		supports,
		highlights: shown,
		journalLines: Math.max(0, journalLines - shown.length),
		adjustments: adjustments.find((adjustment) => adjustment.turn === state.turn)?.lines ?? [],
		played: playedCards(entry, state, content),
		milestone: quarterMilestone(entry, content),
		candidacies: quarterTickets(entry, state, content)
	};
}
