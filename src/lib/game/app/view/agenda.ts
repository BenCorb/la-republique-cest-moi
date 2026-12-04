/**
 * Projection de l’agenda : plan du trimestre, catalogue d’actions et d’améliorations, formats (fiche docs/features/agenda.md).
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Point d’entrée : `../view-model.ts`.
 */
import type { ActionIcon, AgendaCardKind, Condition, Content } from '../../content/types.ts';
import type { AgendaThemeDraw, GameState, PlanStep } from '../../engine/index.ts';
import {
	agendaThemeOf,
	isDrawnCard,
	pocketWarning,
	previewPlan,
	relocationOffers,
	searchTarget
} from '../../engine/index.ts';
import { formatMoney } from '../format.ts';
import type { GaugeDescription } from '../format.ts';
import type { EntourageView } from './entourage.ts';
import type { LastTimeView } from './forecast.ts';
import type { MediaView } from './media.ts';
import type { ChipView } from './shared.ts';

export interface PlanStepView {
	readonly index: number;
	readonly kind: PlanStep['kind'];
	readonly label: string;
	readonly timeCost: number;
	readonly details: readonly string[];
	/** Coûts et effets de l'étape en pastilles (P3-26), dans l'ordre de `details`. */
	readonly chips: readonly ChipView[];
	readonly issues: readonly string[];
	/** Achat : rappel que la production commence au trimestre suivant. */
	readonly note: string | null;
	/** Épinglée : répétée chaque trimestre (P3-11) ; ni un achat ni une démarche ne l'est. */
	readonly pinned: boolean;
	/** Démarche signée (B-05) : sans temps, appliquée avant les activités, jamais reconduite. */
	readonly procedure: boolean;
	/** Catégorie du catalogue de l'action ; `null` sinon. */
	readonly category: string | null;
	/** Thème de l'agenda (B-11, couleur de la barre de temps) ; `null` hors agenda. */
	readonly theme: string | null;
	/**
	 * Épinglable (B-11, D-02) : activité qui n'est ni une carte tirée (rotation,
	 * opportunité) ni une démarche ; un achat ne l'est jamais.
	 */
	readonly pinnable: boolean;
	/** Carte de contexte : épinglée tant que son contexte dure (B-11). */
	readonly contextual: boolean;
	/** Icône de la carte (mini-carte du carnet), `null` hors agenda. */
	readonly icon: ActionIcon | null;
	/** Rattachement de mandat affiché sur la carte, `null` sinon. */
	readonly group: string | null;
}

export interface PlanView {
	/** Activités du plan, dans l'ordre (démarches exclues). */
	readonly steps: readonly PlanStepView[];
	/** « Démarches signées » (B-05) : sans temps, hors barre de temps, annulables. */
	readonly procedures: readonly PlanStepView[];
	/** Étapes épinglées, seules répétées aux trimestres suivants (P3-11). */
	readonly pinnedCount: number;
	/** Le plan contient la retraite (P3-37, annoncée depuis la barre du bas, D-08). */
	readonly retiring: boolean;
	/**
	 * Retraite (D-08) : action du catalogue, position au plan si elle est annoncée,
	 * possibilité de l'annoncer ; `null` si le catalogue n'en a pas.
	 */
	readonly retirement: {
		readonly actionId: string;
		readonly planIndex: number | null;
		readonly addable: boolean;
		readonly reason: string | null;
	} | null;
	/** Retraits automatiques du trimestre en cours, avec leur motif (P3-11). */
	readonly adjustments: readonly string[];
	readonly timeAvailable: number;
	/** Temps réservé par les mandats et l'emploi, déjà retiré du temps disponible. */
	readonly timeReserved: number;
	/** Part du temps réservé qui revient à l'emploi (B-10). */
	readonly timeEmployed: number;
	readonly timeUsed: number;
	readonly timeRemaining: number;
	readonly valid: boolean;
	readonly issues: readonly string[];
	readonly warnings: readonly string[];
	readonly changes: readonly { readonly name: string; readonly text: string }[];
	/** Mêmes variations prévues, en pastilles (P3-26). */
	readonly changeChips: readonly ChipView[];
	readonly stressAfter: GaugeDescription;
	readonly healthAfter: { readonly min: number; readonly max: number };
	/**
	 * Temps laissé vide, compté en repos (playtest 0.3.0) : ses points et le stress
	 * qu'il retire au trimestre (0 si le stress est déjà au plancher).
	 */
	readonly rest: { readonly points: number; readonly stress: number };
}

export interface CatalogItemView {
	readonly kind: PlanStep['kind'];
	readonly id: string;
	readonly label: string;
	readonly description: string;
	readonly timeCost: number;
	readonly costs: readonly string[];
	readonly effects: readonly string[];
	/** Coûts en pastilles (P3-26), dans l'ordre de `costs`. */
	readonly costChips: readonly ChipView[];
	/** Effets en pastilles (P3-26), dans l'ordre de `effects`, puis le bonus de terrain. */
	readonly effectChips: readonly ChipView[];
	/** Bonus de la base militante pour une action de terrain (P3-19), en clair. */
	readonly fieldBonus?: string | null;
	/** Bonus de l'origine sur les gains de ce thème (B-13), en clair, déjà compris dans les effets. */
	readonly originBonus?: string | null;
	/** Lecture des fourchettes par l'entourage (B-12), en clair ; `null` pour une action exacte. */
	readonly forecastNote?: string | null | undefined;
	/** Levier de progression (B-24), en clair ; `null` sans levier. */
	readonly leverNote?: string | null | undefined;
	/** Campagne de colistier (B-31) : ce que vaut la préparation pour la liste ; `null` hors liste. */
	readonly colistierNote?: string | null | undefined;
	/** Issues contrastées (B-24), en clair ; `null` sans gain incertain. */
	readonly outcomeNote?: string | null | undefined;
	/** « La dernière fois » (B-12, D-03) : résultat réel de la dernière exécution. */
	readonly lastTime?: LastTimeView | null | undefined;
	/** Thème de l'agenda (catégorie du catalogue), pour l'icône et la couleur. */
	readonly category: string | null;
	/** Occurrences déjà dans le plan. */
	readonly planned: number;
	readonly addable: boolean;
	/** Raison pour laquelle l'élément ne peut pas être ajouté au plan. */
	readonly reason: string | null;
	/**
	 * Hors de portée : une condition n'est pas remplie (autre terrain d’engagement, pas
	 * d'adhésion, pas de campagne, influence insuffisante…), par opposition à un
	 * blocage du trimestre (temps, argent, limite atteinte).
	 */
	readonly outOfReach: boolean;
	/** Payer de sa poche (B-09, D-04) : possible quand seul le budget politique manque. */
	readonly pocket?: PocketOffer | null | undefined;
	/**
	 * Famille à l'échelle (P3-23) : les trois formats sous cette seule ligne, du
	 * modeste au majeur ; absent pour une action ordinaire.
	 */
	readonly formats?: readonly ActionFormatView[] | undefined;
	/** Plafond annuel de la famille et dépense de l'année, en clair (P3-23). */
	readonly familyNote?: string | null | undefined;
	/**
	 * Carte ciblée (B-11, décision du créateur) : cibles proposées dans le panneau
	 * de détail (média, poste à pourvoir, candidat) ; absent pour une action sans cible.
	 */
	readonly targets?: readonly AgendaTargetView[] | undefined;
}

/** Cible proposée par une carte ciblée (B-11). */
export interface AgendaTargetView {
	readonly target: string;
	readonly label: string;
	readonly detail: string | null;
	readonly planned: boolean;
	readonly addable: boolean;
	readonly reason: string | null;
}

/** Libellés des types de carte (D-02, maquette de la coque). */
export const CARD_KIND_LABELS: Readonly<Record<AgendaCardKind, string>> = {
	always: 'Toujours là',
	context: 'Contexte',
	rotation: 'Rotation',
	opportunity: 'Ce trimestre'
};

/** Carte de l'agenda (B-11) : gabarit unique, détail porté par `item`. */
export interface AgendaCardView {
	readonly id: string;
	readonly kind: AgendaCardKind;
	readonly kindLabel: string;
	/** Nom d'icône Lucide de la liste fermée du catalogue. */
	readonly icon: ActionIcon;
	/** Carte de contexte : situation qui la fait apparaître ; `null` sinon. */
	readonly contextNote: string | null;
	/** Rappel du devenir de la carte au trimestre suivant, en clair. */
	readonly lifespan: string;
	/** Nombre de formats (1, ou 3 pour une famille à l'échelle). */
	readonly formatCount: number;
	readonly pinnable: boolean;
	/**
	 * Mandat ou portefeuille dont relève la carte (sa condition `holdsMandate` ou
	 * `holdsPortfolio`), pour regrouper les classiques du thème Mandat ; `null` sinon.
	 */
	readonly group: string | null;
	/** Ordre d'affichage du rattachement : du local au national, mandats liés rapprochés ; `null` sinon. */
	readonly groupRank: number | null;
	readonly item: CatalogItemView;
}

/**
 * Rattachement des cartes de mandat (retour du créateur, 30 novembre 2026) :
 * mention courte affichée sur la carte et ordre du local au national, la commune
 * d'abord (conseil municipal puis mairie), puis la région, le Parlement et le
 * gouvernement.
 */
const MANDATE_GROUPS: Readonly<Record<string, { readonly label: string; readonly order: number }>> =
	{
		'mandate.municipal_councillor': { label: 'Conseil municipal', order: 10 },
		'mandate.mayor': { label: 'Mairie', order: 20 },
		'mandate.regional_councillor': { label: 'Région', order: 30 },
		'mandate.deputy': { label: 'Assemblée', order: 40 },
		'mandate.senator': { label: 'Sénat', order: 50 },
		'mandate.secretary_of_state': { label: 'Secrétariat d’État', order: 60 },
		'mandate.minister': { label: 'Ministère', order: 70 },
		'mandate.prime_minister': { label: 'Matignon', order: 80 }
	};

/** Mandat ou portefeuille exigé par une condition (mention et ordre), s'il y en a un. */
export function mandateGroup(
	condition: Condition | undefined,
	content: Content
): { label: string; rank: number } | null {
	if (!condition) return null;
	if (condition.op === 'holdsMandate') {
		const known = MANDATE_GROUPS[condition.mandate];
		return {
			label: known?.label ?? content.mandates[condition.mandate]?.label ?? condition.mandate,
			rank: known?.order ?? 90
		};
	}
	if (condition.op === 'holdsPortfolio')
		return {
			label: content.portfolios[condition.portfolio]?.label ?? condition.portfolio,
			rank: MANDATE_GROUPS['mandate.minister']!.order
		};
	if (condition.op === 'all' || condition.op === 'any') {
		for (const inner of condition.conditions) {
			const found = mandateGroup(inner, content);
			if (found) return found;
		}
	}
	return null;
}

/**
 * Thème de l'agenda (B-11 ; décision du créateur du 30 novembre 2026) : les
 * classiques, tous, puis la main de cartes tirées (`kind` rotation ou opportunité).
 */
export interface AgendaThemeView {
	readonly id: string;
	readonly label: string;
	readonly cards: readonly AgendaCardView[];
	/** Occurrences du thème déjà au plan. */
	readonly planned: number;
}

/**
 * Agenda en cartes (B-11) : thèmes non vides. Les cartes hors de portée ne sont
 * plus montrées : le joueur les découvre en jouant (retour du créateur, 30 novembre 2026).
 */
export interface AgendaView {
	readonly themes: readonly AgendaThemeView[];
}

/** Format d'une famille d'actions à l'échelle (P3-23), avec son coût et son prérequis. */
export interface ActionFormatView {
	readonly id: string;
	readonly format: string;
	readonly label: string;
	readonly timeCost: number;
	readonly costChips: readonly ChipView[];
	readonly effectChips: readonly ChipView[];
	readonly planned: number;
	readonly addable: boolean;
	readonly reason: string | null;
	readonly outOfReach: boolean;
	readonly pocket?: PocketOffer | null | undefined;
}

/** Thème de l'agenda : actions à portée, et actions hors de portée affichées à la demande. */
export interface ActionGroupView {
	readonly id: string;
	readonly label: string;
	readonly actions: readonly CatalogItemView[];
	readonly outOfReach: readonly CatalogItemView[];
}

export interface UpgradeView extends CatalogItemView {
	readonly family: string;
	readonly treasury: string;
	readonly upkeep: readonly string[];
	/** Apport à la base militante (PT-B1-006) : places d'accueil et rétention, ou `null`. */
	readonly activists: string | null;
	readonly owned: number;
	readonly maxOwned: number;
}

/**
 * Offre de payer de sa poche (B-09, D-04) : étape à ajouter avec le complément,
 * montant exact et avertissement qualitatif (jamais de probabilité).
 */
export interface PocketOffer {
	readonly step: PlanStep;
	readonly label: string;
	readonly warning: string;
}

/**
 * Complément possible sur l'argent personnel d'une étape refusée faute de budget
 * politique, ou `null` : l'étape devient valide avec le drapeau `fromPocket`.
 */
export function pocketOffer(
	state: GameState,
	plan: readonly PlanStep[],
	step: PlanStep,
	content: Content
): PocketOffer | null {
	if (state.phase !== 'planning' || step.fromPocket) return null;
	const pocketStep: PlanStep = { ...step, fromPocket: true };
	const preview = previewPlan(state, { steps: [...plan, pocketStep] }, content);
	const last = preview.steps.at(-1);
	if (!last || last.issues.length > 0 || last.pocketCents <= 0) return null;
	return {
		step: pocketStep,
		label: `Payer ${formatMoney(last.pocketCents)} de ma poche`,
		warning: pocketWarning(state.staff, content)
	};
}

export function addability(
	state: GameState,
	plan: readonly PlanStep[],
	step: PlanStep,
	content: Content
) {
	if (state.phase !== 'planning')
		return {
			addable: false,
			reason: 'Aucune planification possible pour le moment.',
			outOfReach: false
		};
	const preview = previewPlan(state, { steps: [...plan, step] }, content);
	const last = preview.steps.at(-1);
	const issue = last?.issues[0];
	const outOfReach = last?.issues.some((item) => item.code === 'condition_not_met') ?? false;
	if (!issue) return { addable: true, reason: null, outOfReach: false, pocket: null };
	// Seul le budget manque (B-09) : la carte propose de compléter de sa poche.
	const pocket =
		last?.issues.every((item) => item.code === 'insufficient_resource') === true
			? pocketOffer(state, plan, step, content)
			: null;
	return { addable: false, reason: issue.message, outOfReach, pocket };
}

const OTHER_ACTIONS = { id: 'other', label: 'Autres actions' } as const;

/** Regroupe les actions de l'agenda par thème du catalogue ; « Autres actions » en dernier. */
export function groupActions(
	actions: readonly CatalogItemView[],
	content: Content
): ActionGroupView[] {
	const categoryOf = (id: string): string => content.actions[id]?.category ?? OTHER_ACTIONS.id;
	return [...content.actionCategories, OTHER_ACTIONS].flatMap((category) => {
		const members = actions.filter((action) => categoryOf(action.id) === category.id);
		if (members.length === 0) return [];
		return [
			{
				id: category.id,
				label: category.label,
				actions: members.filter((action) => !action.outOfReach),
				outOfReach: members.filter((action) => action.outOfReach)
			}
		];
	});
}

const LIFESPAN: Readonly<Record<AgendaCardKind, string>> = {
	always: 'Reste à l’agenda tant que sa condition est remplie.',
	context: 'Reste à l’agenda tant que son contexte dure.',
	rotation: 'Rotation : reviendra un autre trimestre ; elle ne s’épingle pas.',
	opportunity: 'Ce trimestre seulement : elle ne s’épingle pas.'
};

/**
 * Agenda en cartes (B-11, D-02) : cartes tirées par le moteur (`agendaDraw`),
 * habillées de leur élément de catalogue ; les cartes « toujours là » et de
 * contexte hors de portée du thème vont au repli, avec leur motif. Un thème sans
 * carte ni repli n'apparaît pas.
 */
export function buildAgenda(
	draw: readonly AgendaThemeDraw[],
	items: readonly CatalogItemView[],
	content: Content
): AgendaView {
	const itemOf = new Map(items.map((item) => [item.id, item]));
	const drawn = new Map(draw.map((theme) => [theme.themeId, theme.cards]));
	// Une carte ciblée sans cible possible (aucun poste à pourvoir, aucun candidat) est hors de portée.
	const withoutTarget = (item: CatalogItemView): boolean => item.targets?.length === 0;
	const themes: AgendaThemeView[] = [];
	for (const theme of content.agendaThemes) {
		const members = items.filter(
			(item) => agendaThemeOf(content.actions[item.id], content) === theme.id
		);
		const draft = drawn.get(theme.id) ?? [];
		// Une carte « toujours là » ou de contexte débloquée par une démarche signée ce
		// trimestre (adhésion…) apparaît aussitôt, avant la rotation, sans lui prendre de place.
		const unlocked = members
			.filter(
				(item) =>
					!item.outOfReach &&
					!draft.includes(item.id) &&
					!isDrawnCard(content.actions[item.id]?.card)
			)
			.map((item) => item.id);
		const firstDrawn = draft.findIndex((id) => isDrawnCard(content.actions[id]?.card));
		const order =
			firstDrawn < 0
				? [...draft, ...unlocked]
				: [...draft.slice(0, firstDrawn), ...unlocked, ...draft.slice(firstDrawn)];
		const cards = order.flatMap((id): AgendaCardView[] => {
			const definition = content.actions[id];
			const item = itemOf.get(id);
			if (!definition?.card || !definition.icon || !item || withoutTarget(item)) return [];
			return [
				{
					id,
					kind: definition.card,
					kindLabel: CARD_KIND_LABELS[definition.card],
					icon: definition.icon,
					contextNote: definition.contextNote ?? null,
					lifespan: LIFESPAN[definition.card],
					formatCount: item.formats?.length ?? 1,
					pinnable: !isDrawnCard(definition.card),
					group: mandateGroup(definition.requires, content)?.label ?? null,
					groupRank: mandateGroup(definition.requires, content)?.rank ?? null,
					item
				}
			];
		});
		if (cards.length === 0) continue;
		themes.push({
			id: theme.id,
			label: theme.label,
			cards,
			planned: members.reduce((total, item) => total + item.planned, 0)
		});
	}
	return { themes };
}

/** Villes proposées au déménagement (B-35) : taille, maire sortant. */
function cityTargets(
	state: GameState,
	content: Content
): { target: string; label: string; detail: string | null }[] {
	return relocationOffers(
		{
			turn: state.turn,
			player: state.player,
			mandates: state.mandates,
			campaigns: state.campaigns,
			ballots: state.ballots,
			seed: state.rng.seed,
			world: state.world,
			characters: state.characters
		},
		content
	).map((offer) => {
		const size = content.territory.sizes.find(
			(entry) => entry.id === offer.territory.homeTown.sizeId
		);
		const party = offer.mayor.partyId
			? (content.parties[offer.mayor.partyId]?.acronym ?? offer.mayor.partyId)
			: 'sans étiquette';
		return {
			target: offer.offerId,
			label: offer.territory.homeTown.name,
			detail: `${size?.label ?? ''} · maire ${offer.mayor.name} (${party}), ${offer.commune.mayorStandsDown ? 'ne se représente pas' : 'se représente'}`
		};
	});
}

/**
 * Cibles d'une carte ciblée (B-11) : médias de la région et nationaux non
 * possédés, postes à pourvoir (recherche sans trait exigé : le trait se choisit
 * dans Mon QG › Équipe), candidats des listes restreintes.
 */
export function agendaTargets(
	actionId: string,
	state: GameState,
	plan: readonly PlanStep[],
	content: Content,
	sources: { readonly media: MediaView; readonly entourage: EntourageView }
): AgendaTargetView[] {
	const kind = content.actions[actionId]?.target;
	const options: { target: string; label: string; detail: string | null }[] =
		kind === 'media'
			? sources.media.outlets
					.filter((outlet) => !outlet.owned)
					.map((outlet) => ({
						target: outlet.mediaId,
						label: outlet.name,
						detail: `${outlet.kindLabel} · ${outlet.audienceLabel}`
					}))
			: kind === 'search'
				? sources.entourage.posts
						.filter((post) => post.search !== null && post.search.inProgress === null)
						.map((post) => ({
							target: searchTarget(post.id, null),
							label: post.label,
							detail: 'Poste à pourvoir'
						}))
				: kind === 'candidate'
					? sources.entourage.posts.flatMap((post) =>
							post.candidates.map((candidate) => ({
								target: candidate.characterId,
								label: candidate.name,
								detail: `Candidat au poste : ${post.label}`
							}))
						)
					: kind === 'city'
						? cityTargets(state, content)
						: [];
	// Cibles possibles d'abord, dans l'ordre de leur fiche.
	return options
		.map((option) => {
			const step: PlanStep = { kind: 'action', id: actionId, target: option.target };
			const planned = plan.some(
				(entry) =>
					entry.kind === 'action' && entry.id === actionId && entry.target === option.target
			);
			const add = addability(state, plan, step, content);
			return { ...option, planned, addable: add.addable, reason: add.reason };
		})
		.sort((left, right) => Number(right.addable) - Number(left.addable));
}
