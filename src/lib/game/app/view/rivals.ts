/**
 * Projection des rivaux incarnés (B-33, fiche personnages-et-relations).
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions
 * pures, sans PRNG. Le poids, les chances et l'attitude ne sont montrés qu'en
 * niveaux qualitatifs ; traits et dossiers cachés ne sont que comptés. Les
 * accords qui désignent le rival (`{Baron|Baronne}`) sont résolus d'après son
 * genre, avant ceux du joueur.
 */
import { RIVAL_ARENAS, type Content, type RivalArena } from '../../content/types.ts';
import type { GameState, PlanStep, Rival } from '../../engine/index.ts';
import {
	agree,
	archetypeOf,
	characterGender,
	displayName,
	formatTurn,
	leakableDossier,
	rivalActionCosts,
	rivalChances,
	rivalsOf,
	scandalChances
} from '../../engine/index.ts';
import { addability } from './agenda.ts';
import { amounts, describeAttitude, RIVAL_EXIT_LABELS } from './shared.ts';

/** Carte ciblée sur un rival (enquêter, négocier, humilier, rallier, fuiter, inventer). */
export interface RivalActionView {
	readonly actionId: string;
	/** Famille de la carte, pour son icône. */
	readonly kind: 'investigate' | 'negotiate' | 'humiliate' | 'rally' | 'leak' | 'fabricate';
	readonly label: string;
	readonly description: string;
	readonly timeCost: number;
	readonly costs: readonly string[];
	/** Chance ou risque, en clair (« Bonnes chances »), `null` pour une issue certaine. */
	readonly odds: string | null;
	readonly planned: boolean;
	readonly addable: boolean;
	readonly reason: string | null;
	/** Seul le budget manque : compléter de sa poche (B-09), avec son avertissement. */
	readonly pocket: {
		readonly step: PlanStep;
		readonly label: string;
		readonly warning: string;
	} | null;
	/** Fuite : le dossier qui sortirait, sinon `null`. */
	readonly leakTarget: string | null;
}

export interface RivalCardView {
	readonly characterId: string;
	readonly arena: RivalArena;
	readonly arenaLabel: string;
	readonly name: string;
	readonly party: string;
	/** Poste réel, ou ce qu'il est sans poste (« Dans l'opposition municipale »). */
	readonly post: string;
	/** Ce qu'il vise. */
	readonly aim: string;
	readonly archetype: string;
	readonly archetypeDescription: string;
	readonly ally: boolean;
	readonly stanceLabel: string;
	readonly attitude: string;
	readonly attitudeTone: 'good' | 'neutral' | 'warning' | 'danger';
	/** Poids politique, en niveau. */
	readonly clout: string;
	readonly cloutTone: 'good' | 'neutral' | 'warning' | 'danger';
	readonly knownTraits: readonly { readonly label: string; readonly description: string }[];
	readonly unknownTraits: number;
	readonly dossiers: readonly {
		readonly label: string;
		readonly description: string;
		/** Déjà sorti dans la presse (B-34). */
		readonly leaked: boolean;
	}[];
	readonly unknownDossiers: number;
	/** Pacte de non-agression en cours, en clair, sinon `null`. */
	readonly pact: string | null;
	readonly sinceLabel: string;
	readonly actions: readonly RivalActionView[];
}

export interface RivalSlotView {
	readonly arena: RivalArena;
	readonly label: string;
	readonly rival: RivalCardView | null;
	/** Emplacement vide : comment le rival se révélera. */
	readonly hint: string;
}

export interface FormerRivalView {
	readonly characterId: string;
	readonly name: string;
	readonly arenaLabel: string;
	readonly outcome: string;
}

export interface RivalsView {
	/** Rivaux désactivés par le catalogue : rien à montrer. */
	readonly enabled: boolean;
	readonly slots: readonly RivalSlotView[];
	readonly former: readonly FormerRivalView[];
}

function cloutLevel(clout: number): Pick<RivalCardView, 'clout' | 'cloutTone'> {
	if (clout >= 75) return { clout: 'Incontournable', cloutTone: 'danger' };
	if (clout >= 55) return { clout: 'Poids lourd', cloutTone: 'warning' };
	if (clout >= 35) return { clout: 'Poids moyen', cloutTone: 'neutral' };
	return { clout: 'Poids léger', cloutTone: 'good' };
}

function chanceLabel(percent: number): string {
	if (percent >= 60) return 'Bonnes chances';
	if (percent >= 35) return 'Chances moyennes';
	return 'Peu de chances';
}

function denialLabel(percent: number): string {
	if (percent >= 50) return 'Démenti probable';
	if (percent >= 25) return 'Démenti possible';
	return 'Démenti peu probable';
}

function traceLabel(percent: number): string {
	if (percent >= 25) return 'Peut remonter à vous';
	return 'Peu de risque';
}

function riskLabel(percent: number): string {
	if (percent >= 40) return 'Gros risque';
	if (percent >= 20) return 'Risque réel';
	return 'Peu de risque';
}

function rivalCard(
	rival: Rival,
	state: GameState,
	plan: readonly PlanStep[],
	content: Content
): RivalCardView | null {
	const character = state.characters[rival.characterId];
	if (!character) return null;
	const gender = characterGender(character, content);
	const arena = content.rivals.arenas[rival.arena];
	const archetype = archetypeOf(rival, content);
	const attitude = state.relationships[character.id]?.attitude ?? 0;
	const chances = rivalChances(rival, rivalsOf(state.world), attitude, content);
	const scandal = scandalChances(rival, character, state.facts, state.turn, content);
	const leak = leakableDossier(rival, content);
	const actionIds = content.actionIds.filter((id) => content.actions[id]?.target === 'rival');
	const ally = rival.stance === 'ally';
	return {
		characterId: character.id,
		arena: rival.arena,
		arenaLabel: arena.label,
		name: displayName(character),
		party: character.partyId
			? (content.parties[character.partyId]?.acronym ?? character.partyId)
			: 'Sans étiquette',
		post: agree(rival.holdsPost ? arena.post : arena.withoutPost, gender),
		aim: ally
			? 'vous servir, tant que vous gagnez'
			: rival.holdsPost
				? arena.aimHolding
				: arena.aimChallenging,
		archetype: agree(archetype?.label ?? rival.archetypeId, gender),
		archetypeDescription: agree(archetype?.description ?? '', gender),
		ally,
		stanceLabel: ally ? 'Rallié à votre camp' : 'Rival',
		...describeAttitude(attitude),
		...cloutLevel(rival.clout),
		knownTraits: character.knownTraits.map((traitId) => ({
			label: content.traits[traitId]?.label ?? traitId,
			description: content.traits[traitId]?.description ?? ''
		})),
		unknownTraits: character.traits.length - character.knownTraits.length,
		dossiers: rival.dossiers
			.filter((dossier) => dossier.known)
			.map((dossier) => {
				const definition = content.rivals.dossiers.find((entry) => entry.id === dossier.dossierId);
				return {
					label: definition?.label ?? dossier.dossierId,
					description: definition?.description ?? '',
					leaked: dossier.leaked
				};
			}),
		unknownDossiers: rival.dossiers.filter((dossier) => !dossier.known).length,
		pact:
			rival.pactUntil !== null && rival.pactUntil >= state.turn
				? `Pacte de non-agression jusqu’au ${formatTurn(rival.pactUntil)}`
				: null,
		sinceLabel: `Rival depuis le ${formatTurn(rival.revealedTurn)}`,
		actions: actionIds.map((actionId) => {
			const action = content.actions[actionId]!;
			const step: PlanStep = { kind: 'action', id: actionId, target: character.id };
			const planned = plan.some(
				(entry) => entry.kind === 'action' && entry.id === actionId && entry.target === character.id
			);
			const add = planned
				? { addable: false, reason: null }
				: addability(state, plan, step, content);
			const ops = action.effects.map((effect) => effect.op);
			const kind = ops.includes('leakDossier')
				? 'leak'
				: ops.includes('fabricateScandal')
					? 'fabricate'
					: ops.includes('negotiateRival')
						? 'negotiate'
						: ops.includes('humiliateRival')
							? 'humiliate'
							: ops.includes('rallyRival')
								? 'rally'
								: 'investigate';
			return {
				actionId,
				kind,
				label: action.label,
				description: action.description,
				timeCost: action.timeCost,
				costs: amounts(rivalActionCosts(action.costs, rival, content), -1),
				odds: ops.includes('negotiateRival')
					? chanceLabel(chances.pact)
					: ops.includes('rallyRival')
						? chanceLabel(chances.rally)
						: ops.includes('humiliateRival')
							? riskLabel(chances.backfire)
							: kind === 'leak'
								? traceLabel(scandal.leakTraced)
								: kind === 'fabricate'
									? denialLabel(scandal.denial)
									: null,
				planned,
				addable: add.addable,
				reason: add.reason,
				pocket: 'pocket' in add ? (add.pocket ?? null) : null,
				leakTarget: kind === 'leak' && leak ? leak.label : null
			};
		})
	};
}

export function buildRivals(
	state: GameState,
	plan: readonly PlanStep[],
	content: Content
): RivalsView {
	const rivals = rivalsOf(state.world);
	const slots = RIVAL_ARENAS.map((arena) => {
		const active = rivals.find((rival) => rival.status === 'active' && rival.arena === arena);
		return {
			arena,
			label: content.rivals.arenas[arena].label,
			rival: active ? rivalCard(active, state, plan, content) : null,
			hint: content.rivals.arenas[arena].revealHint
		};
	});
	const former = rivals
		.filter((rival) => rival.status === 'ended')
		.flatMap((rival) => {
			const character = state.characters[rival.characterId];
			if (!character) return [];
			const reason = rival.endReason ? RIVAL_EXIT_LABELS[rival.endReason] : 'fin de la rivalité';
			return [
				{
					characterId: rival.characterId,
					name: displayName(character),
					arenaLabel: content.rivals.arenas[rival.arena].label,
					outcome: rival.endTurn === null ? reason : `${reason} (${formatTurn(rival.endTurn)})`
				}
			];
		})
		.reverse();
	return { enabled: content.rivals.archetypes.length > 0, slots, former };
}
