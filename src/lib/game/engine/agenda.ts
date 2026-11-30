/**
 * Agenda en cartes (B-11, D-02 ; fiche docs/features/agenda.md, ARCHITECTURE.md §6).
 *
 * Chaque thème de l'agenda présente ses classiques (cartes « toujours là » et de
 * contexte dont la condition est remplie), tous et sans limite, puis une **main**
 * garantie d'au plus `balance.agenda.handSize` cartes tirées (opportunités, puis
 * rotation), qui ne partage pas ses places avec les classiques (décision du
 * créateur du 30 novembre 2026, qui remplace les « cinq cartes par thème » de
 * D-02). Une opportunité ne se présente qu'à certains trimestres
 * (`balance.agenda.opportunityChancePercent`, B-16b) ; présente, elle passe avant
 * la rotation.
 *
 * Le tirage de la rotation est un ordre de priorité dérivé de la graine de la
 * partie, du trimestre et de la carte (hachage FNV-1a, `hashSeed`) : renouvelé à
 * chaque trimestre, stable pendant le trimestre (calculé sur l'état figé de la
 * planification, pas sur le plan), reproductible, sans avancer `GameState.rng`
 * ni rien écrire dans l'état. Fonctions pures.
 */
import type { ActionDefinition, AgendaCardKind, Content } from '../content/types.ts';
import { evaluateCondition } from './conditions.ts';
import { eraReached } from './eras.ts';
import { hashSeed } from './random.ts';
import { occupantOf, postUnlocked } from './staff.ts';
import type { GameState } from './state.ts';

/** Cartes d'un thème pour le trimestre, dans l'ordre d'affichage. */
export interface AgendaThemeDraw {
	readonly themeId: string;
	/**
	 * Action qui porte chaque carte (format modeste pour une famille à l'échelle) :
	 * « toujours là », puis contexte, puis rotation et opportunités tirées.
	 */
	readonly cards: readonly string[];
}

/** Carte qui ne revient pas forcément au trimestre suivant : ni épinglée ni reconduite. */
export function isDrawnCard(kind: AgendaCardKind | undefined): boolean {
	return kind === 'rotation' || kind === 'opportunity';
}

/** Une action s'épingle si elle n'est pas une carte tirée (rotation, opportunité). */
export function pinnableAction(definition: ActionDefinition | undefined): boolean {
	return definition !== undefined && definition.procedure !== true && !isDrawnCard(definition.card);
}

/** Thème de l'agenda d'une action (celui de sa catégorie), ou `null`. */
export function agendaThemeOf(
	definition: ActionDefinition | undefined,
	content: Content
): string | null {
	if (!definition?.card || definition.category === undefined) return null;
	return (
		content.actionCategories.find((category) => category.id === definition.category)?.theme ?? null
	);
}

/** Clé de la carte : la famille pour les formats à l'échelle, sinon l'action. */
function cardKey(definition: ActionDefinition): string {
	return definition.scale?.family ?? definition.id;
}

/**
 * Une carte ciblée a-t-elle au moins une cible ce trimestre ? Sans cible (aucun
 * poste à pourvoir, aucun candidat présélectionné), l'interface la range hors de
 * portée : elle ne doit donc pas occuper d'emplacement (playtest B-18). Mêmes
 * cibles que la projection (`agendaTargets`).
 */
function hasTarget(definition: ActionDefinition, state: GameState, content: Content): boolean {
	const vacant = (postId: string): boolean => occupantOf(state.staff, postId) === null;
	if (definition.target === 'search')
		return content.postIds.some(
			(postId) =>
				vacant(postId) &&
				postUnlocked(postId, state, content) &&
				!state.searches.some((search) => search.postId === postId)
		);
	if (definition.target === 'candidate')
		return content.postIds.some(
			(postId) =>
				vacant(postId) &&
				(state.shortlists[postId] ?? []).some(
					(entry) => state.characters[entry.characterId]?.status === 'active'
				)
		);
	return true;
}

/** Rang de tirage d'une carte au trimestre : plus petit, plus prioritaire. */
export function rotationRank(seed: string, turn: number, key: string): number {
	return hashSeed(`${seed}:agenda:${turn}:${key}`);
}

/**
 * Une opportunité se présente-t-elle ce trimestre ? Tirage dérivé de la graine,
 * du trimestre et de la carte (B-16b), indépendant du rang de rotation.
 */
export function opportunityOffered(
	seed: string,
	turn: number,
	key: string,
	chancePercent: number
): boolean {
	return hashSeed(`${seed}:opportunity:${turn}:${key}`) % 100 < chancePercent;
}

/**
 * Cartes de l'agenda du trimestre, par thème, dans l'ordre des thèmes du
 * catalogue ; un thème sans carte n'apparaît pas. Les conditions sont évaluées
 * sur l'état de la planification : une carte hors de portée n'occupe aucun
 * emplacement (l'interface la range dans le repli « hors de portée »).
 */
export function agendaDraw(state: GameState, content: Content): AgendaThemeDraw[] {
	// L'état est immuable : même état et même contenu, même tirage. Le cache évite de
	// recomposer l'agenda à chaque prévision (simulation, ajout au plan) ; résultat inchangé.
	let byContent = drawCache.get(state);
	if (!byContent) {
		byContent = new WeakMap();
		drawCache.set(state, byContent);
	}
	const cached = byContent.get(content);
	if (cached) return cached;
	const draw = composeDraw(state, content);
	byContent.set(content, draw);
	return draw;
}

const drawCache = new WeakMap<GameState, WeakMap<Content, AgendaThemeDraw[]>>();

function composeDraw(state: GameState, content: Content): AgendaThemeDraw[] {
	// Une carte par famille, portée par son premier format au catalogue.
	const groups = new Map<string, ActionDefinition[]>();
	for (const id of content.actionIds) {
		const definition = content.actions[id];
		if (!definition?.card) continue;
		const key = cardKey(definition);
		groups.set(key, [...(groups.get(key) ?? []), definition]);
	}
	const reachable = (members: readonly ActionDefinition[]): boolean =>
		members.some(
			(definition) =>
				eraReached(definition.fromEra, state.turn, content) &&
				(definition.requires === undefined || evaluateCondition(state, definition.requires))
		);
	const representative = (members: readonly ActionDefinition[]): ActionDefinition =>
		members.find((definition) => definition.scale?.format === 'modest') ?? members[0]!;

	return content.agendaThemes.flatMap((theme): AgendaThemeDraw[] => {
		const members = [...groups.entries()].filter(
			([, definitions]) => agendaThemeOf(definitions[0], content) === theme.id
		);
		const present = members.filter(([, definitions]) => reachable(definitions));
		const ofKind = (...kinds: AgendaCardKind[]) =>
			present.filter(([, definitions]) => kinds.includes(definitions[0]!.card!));
		// Une carte ciblée sans cible est hors de portée : elle laisse sa place à la rotation.
		const fixed = [...ofKind('always'), ...ofKind('context')].filter(([, definitions]) =>
			definitions.some((definition) => hasTarget(definition, state, content))
		);
		const seed = state.rng.seed;
		const ranked = (entries: [string, ActionDefinition[]][]) =>
			entries
				.map(([key, definitions]) => ({
					key,
					definitions,
					rank: rotationRank(seed, state.turn, key)
				}))
				.sort((left, right) => left.rank - right.rank || left.key.localeCompare(right.key))
				.map(({ key, definitions }): [string, ActionDefinition[]] => [key, definitions]);
		// Une opportunité ne se présente qu'à certains trimestres ; présente, elle passe avant la rotation.
		const chance = content.balance.agenda.opportunityChancePercent;
		const opportunities = ofKind('opportunity').filter(([key]) =>
			opportunityOffered(seed, state.turn, key, chance)
		);
		// Main garantie : ses places ne dépendent pas du nombre de classiques.
		const drawn = [...ranked(opportunities), ...ranked(ofKind('rotation'))].slice(
			0,
			content.balance.agenda.handSize
		);
		const cards = [...fixed, ...drawn].map(([, definitions]) => representative(definitions).id);
		return cards.length === 0 ? [] : [{ themeId: theme.id, cards }];
	});
}

/**
 * L'action figure-t-elle à l'agenda du trimestre ? Toujours vrai pour une action
 * qui n'est pas une carte tirée ; pour la rotation et les opportunités, la carte
 * (sa famille) doit avoir été tirée.
 */
export function drawnThisQuarter(
	state: GameState,
	actionId: string,
	content: Content,
	draw: readonly AgendaThemeDraw[] = agendaDraw(state, content)
): boolean {
	const definition = content.actions[actionId];
	if (!definition || !isDrawnCard(definition.card)) return true;
	const key = cardKey(definition);
	return draw.some((theme) =>
		theme.cards.some((id) => {
			const card = content.actions[id];
			return card !== undefined && cardKey(card) === key;
		})
	);
}
