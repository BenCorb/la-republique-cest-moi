/**
 * Rivaux incarnés (B-33, décisions du créateur du 3 décembre 2026).
 *
 * - Trois arènes, un rival actif au plus dans chacune : la commune (le maire
 *   sortant, visible d'emblée, ou celui qui lui dispute la mairie), la
 *   circonscription (l'adversaire des premières législatives, député sortant),
 *   le parti (le numéro 2, révélé quand le joueur devient cadre). Les postes
 *   sont réels et limités aux arènes du joueur.
 * - Archétype satirique tiré à la révélation : poids de départ, manœuvres
 *   préférées, façon de se laisser négocier, humilier ou rallier.
 * - Environ une manœuvre par an, tous rivaux confondus, en événement à choix
 *   joué à la place d'un tirage ordinaire réussi (durée de partie inchangée).
 * - Cartes ciblées : enquêter (trait caché, puis dossier), négocier un pacte,
 *   humilier, rallier ; les issues sont tirées par la graine.
 * - Alliances : le vaincu qui tend la main, l'ennemi commun (ralliement plus
 *   facile), le changement de parti qui fait d'un rival un camarade ; le rallié
 *   peut trahir. Sorties : battu deux fois, retraite, décès, promotion, départ
 *   du parti. Les dossiers servent aux scandales offensifs (B-34).
 *
 * Fonctions pures. Tous les tirages passent par des PRNG dérivés de la graine
 * (`rivalRng`) ou par `hashSeed` : `GameState.rng` n'est jamais avancé.
 */
import {
	RIVAL_ARENAS,
	RIVAL_ROLE,
	type Content,
	type Gender,
	type PartyPosture,
	type RivalArchetypeDefinition,
	type ResourceAmount,
	type RivalArena,
	type RivalDossierDefinition
} from '../content/types.ts';
import { ageAt, TURNS_PER_YEAR, type Turn } from './calendar.ts';
import { addRelation, generatePerson, meet } from './characters.ts';
import { activeMayor } from './commune.ts';
import { applyGauge, type RivalEffect } from './effects.ts';
import { createRng, hashSeed, nextInt, type RngState } from './random.ts';
import type {
	Campaign,
	Character,
	Fact,
	LegalCase,
	PlayerState,
	PoliticalChange,
	Relationship,
	Rival,
	RivalChange,
	RivalChangeKind,
	RivalExit,
	ScheduledEvent,
	WorldState
} from './state.ts';
import { applyPoliticalEffect } from './world.ts';

/** PRNG dérivé de la graine pour un tirage des rivaux, de longueur bornée. */
export function rivalRng(seed: string, key: string): RngState {
	return createRng(`rv${hashSeed(`${seed}#${key}`).toString(36)}`);
}

/** Tirage de 0 à 99, dérivé de la graine (issues des cartes). */
function roll(seed: string, key: string): number {
	return hashSeed(`${seed}:rival:${key}`) % 100;
}

export function rivalsOf(world: Pick<WorldState, 'rivals'>): readonly Rival[] {
	return world.rivals ?? [];
}

/** Rival actif d'une arène, sinon `null`. */
export function activeRival(world: Pick<WorldState, 'rivals'>, arena: RivalArena): Rival | null {
	return (
		rivalsOf(world).find((rival) => rival.status === 'active' && rival.arena === arena) ?? null
	);
}

/** Rival actif porté par ce personnage, sinon `null`. */
export function rivalOf(world: Pick<WorldState, 'rivals'>, characterId: string): Rival | null {
	return (
		rivalsOf(world).find(
			(rival) => rival.status === 'active' && rival.characterId === characterId
		) ?? null
	);
}

/**
 * Genre d'un personnage, d'après son prénom (listes du catalogue de noms) :
 * sert aux accords des textes qui le désignent (archétype, poste).
 */
export function characterGender(character: Pick<Character, 'name'>, content: Content): Gender {
	const first = character.name.split(' ')[0] ?? '';
	return content.world.names.female.includes(first) ? 'female' : 'male';
}

export function archetypeOf(rival: Rival, content: Content): RivalArchetypeDefinition | null {
	return content.rivals.archetypes.find((archetype) => archetype.id === rival.archetypeId) ?? null;
}

function rivalsEnabled(content: Content): boolean {
	return content.rivals.archetypes.length > 0;
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

function change(
	rival: Pick<Rival, 'characterId' | 'arena'>,
	kind: RivalChangeKind,
	detail: string | null = null,
	value = 0
): RivalChange {
	return {
		kind: 'rival',
		characterId: rival.characterId,
		arena: rival.arena,
		change: kind,
		detail,
		value
	};
}

// ---------------------------------------------------------------------------
// Révélation
// ---------------------------------------------------------------------------

/**
 * Nouveau rival : archétype tiré au poids de l'arène, poids de départ (bonus du
 * poste, écart aléatoire), dossiers cachés, première manœuvre différée.
 */
export function drawRival(
	arena: RivalArena,
	characterId: string,
	holdsPost: boolean,
	turn: Turn,
	seed: string,
	content: Content
): Rival {
	const { archetypes, dossiers, rules } = content.rivals;
	let rng = rivalRng(seed, `rival#${characterId}#${turn}`);
	const pool = archetypes.filter((archetype) => (archetype.arenas[arena] ?? 0) > 0);
	const total = pool.reduce((sum, archetype) => sum + (archetype.arenas[arena] ?? 0), 0);
	const pick = nextInt(rng, 1, Math.max(1, total));
	rng = pick.rng;
	let cumulative = 0;
	const archetype =
		pool.find((entry) => {
			cumulative += entry.arenas[arena] ?? 0;
			return pick.value <= cumulative;
		}) ?? pool[0]!;
	const noise = nextInt(rng, -rules.cloutNoise, rules.cloutNoise);
	rng = noise.rng;
	const count = nextInt(rng, rules.dossiers.min, Math.min(rules.dossiers.max, dossiers.length));
	rng = count.rng;
	const remaining = dossiers.map((dossier) => dossier.id);
	const drawn: string[] = [];
	for (let index = 0; index < count.value && remaining.length > 0; index += 1) {
		const draw = nextInt(rng, 0, remaining.length - 1);
		rng = draw.rng;
		drawn.push(...remaining.splice(draw.value, 1));
	}
	const delay = nextInt(rng, rules.firstMoveTurns.min, rules.firstMoveTurns.max);
	return {
		characterId,
		arena,
		archetypeId: archetype.id,
		holdsPost,
		stance: 'rival',
		clout: clamp(archetype.clout + (holdsPost ? rules.postClout : 0) + noise.value, 0, 100),
		dossiers: drawn.sort().map((dossierId) => ({ dossierId, known: false, leaked: false })),
		lastFabricatedTurn: null,
		revealedTurn: turn,
		pactUntil: null,
		nextMoveTurn: turn + delay.value,
		defeats: 0,
		status: 'active',
		endTurn: null,
		endReason: null
	};
}

/**
 * Rivaux au début de la partie : le maire sortant, visible d'emblée, est le
 * rival local (rencontré, attitude neutre). Sans catalogue, l'état est inchangé.
 */
export function initialRivals(
	world: WorldState,
	characters: Readonly<Record<string, Character>>,
	relationships: Readonly<Record<string, Relationship>>,
	seed: string,
	turn: Turn,
	content: Content
): { world: WorldState; relationships: Readonly<Record<string, Relationship>> } {
	if (!rivalsEnabled(content)) return { world, relationships };
	const mayor = activeMayor(world.commune, characters);
	if (!mayor) return { world: { ...world, rivals: [] }, relationships };
	return {
		world: { ...world, rivals: [drawRival('local', mayor.id, true, turn, seed, content)] },
		relationships: meet(relationships, mayor.id, turn).relationships
	};
}

// ---------------------------------------------------------------------------
// Chances et effets sur les scrutins
// ---------------------------------------------------------------------------

export interface RivalChances {
	readonly pact: number;
	readonly rally: number;
	readonly backfire: number;
}

/** Un autre rival actif vous combat-il ? (ennemi commun) */
function commonEnemy(rivals: readonly Rival[], rival: Rival): boolean {
	return rivals.some(
		(other) =>
			other.status === 'active' &&
			other.stance === 'rival' &&
			other.characterId !== rival.characterId
	);
}

/**
 * Chances, en %, qu'un pacte soit accepté, qu'un ralliement réussisse et qu'une
 * humiliation se retourne contre le joueur. Le poids résiste au pacte et au
 * ralliement et mord en retour ; l'attitude, une défaite passée et un ennemi
 * commun aident à rallier. Valeurs internes : la vue n'en montre qu'un niveau.
 */
export function rivalChances(
	rival: Rival,
	rivals: readonly Rival[],
	attitude: number,
	content: Content
): RivalChances {
	const archetype = archetypeOf(rival, content);
	const { rules } = content.rivals;
	const resist = ((rival.clout - 50) * rules.cloutResistancePercent) / 100;
	const warmth = (attitude * rules.rallyAttitudePercent) / 100;
	const bounded = (value: number): number =>
		Math.round(clamp(value, rules.chance.min, rules.chance.max));
	return {
		pact: bounded((archetype?.pactPercent ?? 0) + warmth - resist),
		rally: bounded(
			(archetype?.rallyPercent ?? 0) +
				warmth +
				(rival.defeats > 0 ? rules.rallyBeatenBonus : 0) +
				(commonEnemy(rivals, rival) ? rules.rallyCommonEnemyBonus : 0) -
				resist
		),
		backfire: bounded((archetype?.backfirePercent ?? 0) + resist)
	};
}

/**
 * Force ajoutée à l'adversaire qu'est un rival actif : (poids − 50) / diviseur.
 * 0 pour un personnage qui n'est pas rival.
 */
export function rivalOpponentBonus(
	world: Pick<WorldState, 'rivals'> | undefined,
	characterId: string | null,
	content: Content
): number {
	if (!world || characterId === null) return 0;
	const rival = rivalOf(world, characterId);
	if (!rival || rival.stance !== 'rival') return 0;
	return Math.round((rival.clout - 50) / content.rivals.rules.opponentCloutDivisor);
}

/** Adversaire désigné d'un scrutin : le rival actif de l'arène de cette élection. */
export function designatedRival(
	world: Pick<WorldState, 'rivals'>,
	electionId: string,
	content: Content
): string | null {
	const rival = rivalsOf(world).find(
		(entry) =>
			entry.status === 'active' &&
			entry.stance === 'rival' &&
			content.rivals.arenas[entry.arena].election === electionId
	);
	return rival?.characterId ?? null;
}

/** Personnages ralliés au joueur : ils ne se présentent pas contre lui. */
export function alliedRivalIds(world: Pick<WorldState, 'rivals'>): ReadonlySet<string> {
	return new Set(
		rivalsOf(world)
			.filter((rival) => rival.status === 'active' && rival.stance === 'ally')
			.map((rival) => rival.characterId)
	);
}

/**
 * Poids du rival au parti dans un congrès : un rival du même parti brigue aussi
 * la direction (points en moins), un rallié vous soutient, un pacte le neutralise.
 * Au vote des motions (B-36), il porte le courant de son archétype (`current`)
 * avec un poids `push` ; rallié, il pousse la motion du joueur (`current` nul).
 */
export function congressRivalPoints(
	world: Pick<WorldState, 'rivals'>,
	characters: Readonly<Record<string, Character>>,
	player: Pick<PlayerState, 'partyId'>,
	turn: Turn,
	content: Content
): {
	readonly characterId: string;
	readonly name: string;
	readonly points: number;
	readonly pact: boolean;
	readonly current: PartyPosture | null;
	readonly push: number;
} | null {
	const rival = activeRival(world, 'party');
	const character = rival ? characters[rival.characterId] : undefined;
	if (!rival || !character || character.partyId !== player.partyId) return null;
	const { rules } = content.rivals;
	const push = Math.round(rival.clout / content.balance.partyCareer.congress.rivalCloutDivisor);
	if (rival.stance === 'ally') {
		return {
			characterId: rival.characterId,
			name: character.name,
			points: rules.congressAllyBonus,
			pact: false,
			current: null,
			push
		};
	}
	const pact = rival.pactUntil !== null && rival.pactUntil >= turn;
	return {
		characterId: rival.characterId,
		name: character.name,
		points: pact ? 0 : -Math.round(rival.clout / rules.congressCloutDivisor),
		pact,
		current: archetypeOf(rival, content)?.current ?? null,
		push: pact ? 0 : push
	};
}

// ---------------------------------------------------------------------------
// Cartes ciblées et manœuvres
// ---------------------------------------------------------------------------

/** Ce qui reste à découvrir : traits cachés, puis dossiers. */
export function hiddenCount(rival: Rival, character: Character | undefined): number {
	const traits = character
		? character.traits.filter((trait) => !character.knownTraits.includes(trait)).length
		: 0;
	return traits + rival.dossiers.filter((dossier) => !dossier.known).length;
}

// ---------------------------------------------------------------------------
// Scandales offensifs (B-34)
// ---------------------------------------------------------------------------

/** Dossier qu'une fuite sortirait : le plus grave des dossiers connus et pas encore sortis. */
export function leakableDossier(rival: Rival, content: Content): RivalDossierDefinition | null {
	const candidates = rival.dossiers
		.filter((entry) => entry.known && !entry.leaked)
		.flatMap((entry) => content.rivals.dossiers.filter((dossier) => dossier.id === entry.dossierId))
		.sort((a, b) => b.severity - a.severity || a.id.localeCompare(b.id));
	return candidates[0] ?? null;
}

/** Affaires inventées récentes du joueur (dénonciations calomnieuses inscrites). */
function recentFabrications(facts: readonly Fact[], turn: Turn, content: Content): number {
	const { offense, repeatWindowTurns } = content.rivals.scandals;
	return facts.filter((fact) => fact.offenseId === offense && turn - fact.turn < repeatWindowTurns)
		.length;
}

export interface ScandalChances {
	/** Une fuite remonte jusqu'au joueur, en %. */
	readonly leakTraced: number;
	/** Le rival dément l'affaire inventée, en %. */
	readonly denial: number;
}

/**
 * Chances internes des scandales : une fuite remonte plus souvent jusqu'à vous
 * face à un poids lourd ; une affaire inventée est démentie plus souvent par un
 * rival compétent, influent ou que les médias aiment (trait réel, même caché),
 * et d'autant plus que vous en avez déjà monté récemment. La vue n'en montre
 * qu'un niveau.
 */
export function scandalChances(
	rival: Rival,
	character: Pick<Character, 'competence' | 'traits'> | undefined,
	facts: readonly Fact[],
	turn: Turn,
	content: Content
): ScandalChances {
	const rules = content.rivals.scandals;
	const { chance } = content.rivals.rules;
	const bounded = (value: number): number => Math.round(clamp(value, chance.min, chance.max));
	const competence = character?.competence ?? 50;
	const media = character?.traits.includes(rules.mediaTrait) ?? false;
	return {
		leakTraced: bounded(
			rules.leakBackfireBase + ((rival.clout - 50) * rules.leakBackfireCloutPercent) / 100
		),
		denial: bounded(
			rules.denialBase +
				((competence - 50) * rules.denialCompetencePercent) / 100 +
				((rival.clout - 50) * rules.denialCloutPercent) / 100 +
				(media ? rules.mediaTraitBonus : 0) +
				recentFabrications(facts, turn, content) * rules.repeatDenialBonus
		)
	};
}

/** Gravité du fait de dénonciation calomnieuse : démenti, puis récidive récente (au plus 3). */
export function calumnySeverity(
	denied: boolean,
	facts: readonly Fact[],
	turn: Turn,
	content: Content
): number {
	const rules = content.rivals.scandals;
	const base = denied ? rules.deniedSeverity : rules.severity;
	return Math.min(3, base + (recentFabrications(facts, turn, content) > 0 ? 1 : 0));
}

/** Raison pour laquelle une carte ne peut viser ce rival ce trimestre, sinon `null`. */
export function rivalTargetIssue(
	op: RivalEffect['op'],
	target: string | null,
	world: Pick<WorldState, 'rivals'>,
	characters: Readonly<Record<string, Character>>,
	turn: Turn,
	content: Content
): string | null {
	const rival = target === null ? null : rivalOf(world, target);
	if (!rival) return 'choisissez un rival';
	switch (op) {
		case 'investigateRival':
			return hiddenCount(rival, characters[rival.characterId]) === 0
				? 'il n’y a plus rien à découvrir sur ce personnage'
				: null;
		case 'negotiateRival':
			if (rival.stance === 'ally') return 'ce personnage est déjà rallié';
			return rival.pactUntil !== null && rival.pactUntil >= turn
				? 'un pacte est déjà en cours'
				: null;
		case 'humiliateRival':
			return rival.stance === 'ally' ? 'on n’humilie pas un allié' : null;
		case 'rallyRival':
			return rival.stance === 'ally' ? 'ce personnage est déjà rallié' : null;
		case 'leakDossier':
			if (rival.stance === 'ally') return 'on ne livre pas un allié à la presse';
			return leakableDossier(rival, content) === null
				? 'aucun dossier en main : enquêtez d’abord'
				: null;
		case 'fabricateScandal': {
			if (rival.stance === 'ally') return 'on ne salit pas un allié';
			const cooldown = content.rivals.scandals.fabricateCooldownTurns;
			return rival.lastFabricatedTurn !== null && turn - rival.lastFabricatedTurn < cooldown
				? 'une affaire contre ce personnage traîne encore : la presse s’en méfierait'
				: null;
		}
		default:
			return null;
	}
}

/**
 * Coûts réels d'une carte de rival (playtest 0.3.0) : l'influence grandit avec
 * le poids du rival visé et le rang de son arène, arrondie au pas, jamais sous
 * le coût du catalogue. Sans rival désigné, les coûts du catalogue.
 */
export function rivalActionCosts(
	costs: readonly ResourceAmount[],
	rival: Pick<Rival, 'clout' | 'arena'> | null,
	content: Content
): readonly ResourceAmount[] {
	if (!rival) return costs;
	const rules = content.rivals.rules.influenceCost;
	return costs.map((cost) => {
		if (cost.resource !== 'influence') return cost;
		const raw =
			(cost.amount * rival.clout * rules.arenaPercent[rival.arena]) / rules.cloutDivisor / 100;
		const amount = Math.max(cost.amount, Math.round(raw / rules.step) * rules.step);
		return amount === cost.amount ? cost : { ...cost, amount };
	});
}

/** Fait de dénonciation calomnieuse à inscrire au dossier du joueur (B-34). */
export interface RivalCalumny {
	readonly offenseId: string;
	readonly severity: number;
	readonly victimId: string;
}

export interface RivalParts {
	readonly player: PlayerState;
	readonly world: WorldState;
	readonly characters: Readonly<Record<string, Character>>;
	readonly relationships: Readonly<Record<string, Relationship>>;
}

function replaceRival(world: WorldState, next: Rival): WorldState {
	return {
		...world,
		rivals: rivalsOf(world).map((rival) =>
			rival.status === 'active' && rival.characterId === next.characterId ? next : rival
		)
	};
}

/**
 * Applique une carte ciblée (`characterId` : la cible du plan) ou une manœuvre
 * (l'acteur `rival` de l'événement). Un rival parti entre-temps n'est plus
 * concerné. Les issues incertaines se tirent par `hashSeed`.
 */
export function applyRivalEffect(
	effect: RivalEffect,
	parts: RivalParts,
	characterId: string | null,
	turn: Turn,
	seed: string,
	content: Content,
	/** Faits du joueur déjà inscrits (récidive d'affaires inventées, B-34). */
	facts: readonly Fact[] = []
): { parts: RivalParts; changes: PoliticalChange[]; calumny: RivalCalumny | null } {
	const rival = characterId === null ? null : rivalOf(parts.world, characterId);
	const character = rival ? parts.characters[rival.characterId] : undefined;
	if (!rival || !character || character.status !== 'active') {
		return { parts, changes: [], calumny: null };
	}
	let calumny: RivalCalumny | null = null;
	const { rules } = content.rivals;
	let { player, world, characters, relationships } = parts;
	const changes: PoliticalChange[] = [];
	const relate = (value: number, memory: string | null): void => {
		const outcome = addRelation(relationships, character, value, memory, turn, content);
		relationships = outcome.relationships;
	};
	const set = (next: Rival): void => {
		world = replaceRival(world, next);
	};
	/** Le coup remonte jusqu'au joueur : soutien perdu et exposition médiatique. */
	const backfire = (
		current: PlayerState,
		currentWorld: WorldState,
		exposure: number
	): { player: PlayerState; world: WorldState } => {
		const outcome = applyPoliticalEffect(
			{ op: 'addSupport', group: rules.backfireGroup, value: -rules.backfireSupport },
			current,
			currentWorld,
			turn,
			null,
			content
		);
		changes.push(...outcome.changes);
		const applied = applyGauge(outcome.player.exposure, exposure);
		return { player: { ...outcome.player, exposure: applied.value }, world: outcome.world };
	};
	const attitude = relationships[character.id]?.attitude ?? 0;
	const chances = rivalChances(rival, rivalsOf(world), attitude, content);
	const key = `${turn}:${character.id}:${effect.op}`;
	switch (effect.op) {
		case 'investigateRival': {
			const hidden = character.traits.filter((trait) => !character.knownTraits.includes(trait));
			const traitId = [...hidden].sort()[0];
			if (traitId !== undefined) {
				characters = {
					...characters,
					[character.id]: {
						...character,
						knownTraits: [...character.knownTraits, traitId].sort()
					}
				};
				changes.push(change(rival, 'trait', traitId));
				break;
			}
			const dossier = rival.dossiers.find((entry) => !entry.known);
			if (dossier) {
				set({
					...rival,
					dossiers: rival.dossiers.map((entry) =>
						entry.dossierId === dossier.dossierId ? { ...entry, known: true } : entry
					)
				});
				changes.push(change(rival, 'dossier', dossier.dossierId));
			}
			break;
		}
		case 'negotiateRival': {
			if (roll(seed, key) < chances.pact) {
				set({ ...rival, pactUntil: turn + rules.pactTurns });
				relate(rules.pactAttitude, 'Vous avez conclu un pacte de non-agression.');
				changes.push(change(rival, 'pact', null, rules.pactTurns));
			} else {
				relate(-rules.refusalAttitude, null);
				changes.push(change(rival, 'pactRefused'));
			}
			break;
		}
		case 'humiliateRival': {
			const backfire = roll(seed, key) < chances.backfire;
			const loss = backfire ? Math.round(rules.humiliateClout / 3) : rules.humiliateClout;
			const clout = clamp(rival.clout - loss, 0, 100);
			set({ ...rival, clout });
			relate(-rules.humiliateAttitude, 'Une humiliation publique, de votre fait.');
			changes.push(change(rival, backfire ? 'backfire' : 'humiliated', null, clout - rival.clout));
			if (backfire) {
				const outcome = applyPoliticalEffect(
					{ op: 'addSupport', group: rules.backfireGroup, value: -rules.backfireSupport },
					player,
					world,
					turn,
					null,
					content
				);
				player = outcome.player;
				world = outcome.world;
				changes.push(...outcome.changes);
			}
			break;
		}
		case 'rallyRival': {
			if (roll(seed, key) < chances.rally) {
				set({ ...rival, stance: 'ally', pactUntil: null });
				relate(10, 'A rejoint votre camp.');
				changes.push(change(rival, 'rallied'));
			} else {
				relate(-rules.refusalAttitude, null);
				changes.push(change(rival, 'rallyRefused'));
			}
			break;
		}
		case 'leakDossier': {
			const dossier = leakableDossier(rival, content);
			if (!dossier) break;
			const scandals = content.rivals.scandals;
			const odds = scandalChances(rival, character, facts, turn, content);
			const traced = roll(seed, `${key}:traced`) < odds.leakTraced;
			const clout = clamp(rival.clout - scandals.leakCloutPerSeverity * dossier.severity, 0, 100);
			const fall =
				clout <= scandals.fallClout ||
				roll(seed, `${key}:fall`) < (scandals.leakFallPercent[dossier.severity - 1] ?? 0);
			const leaked: Rival = {
				...rival,
				clout,
				// Une fuite rompt le pacte : il ne vous doit plus rien.
				pactUntil: null,
				dossiers: rival.dossiers.map((entry) =>
					entry.dossierId === dossier.id ? { ...entry, leaked: true } : entry
				)
			};
			changes.push(change(rival, 'leaked', dossier.id, clout - rival.clout));
			relate(
				-(traced ? scandals.leakTracedAttitude : scandals.leakAttitude),
				traced ? 'Sait que la fuite venait de vous.' : 'Soupçonne que la fuite venait de vous.'
			);
			if (traced) {
				changes.push(change(rival, 'leakTraced'));
				({ player, world } = backfire(player, world, scandals.tracedExposure));
			}
			if (fall) {
				// Il démissionne et quitte la vie publique : un maire laisse sa succession au conseil.
				set({ ...leaked, status: 'ended', endTurn: turn, endReason: 'scandal' });
				characters = {
					...characters,
					[character.id]: { ...character, status: 'retired', leftTurn: turn + 1 }
				};
				changes.push(change(rival, 'ended', 'scandal'));
			} else {
				set(leaked);
			}
			break;
		}
		case 'fabricateScandal': {
			const scandals = content.rivals.scandals;
			const odds = scandalChances(rival, character, facts, turn, content);
			const denied = roll(seed, `${key}:denial`) < odds.denial;
			const fabrications = content.rivals.fabrications;
			const story =
				fabrications.length > 0
					? fabrications[hashSeed(`${seed}:fabrication:${key}`) % fabrications.length]!
					: null;
			const clout = clamp(
				rival.clout + (denied ? scandals.denialClout : -scandals.fabricateClout),
				0,
				100
			);
			set({
				...rival,
				clout,
				pactUntil: null,
				lastFabricatedTurn: turn,
				// Riposte : il prépare sa réponse.
				nextMoveTurn: Math.min(rival.nextMoveTurn, turn + scandals.retortTurns)
			});
			changes.push(
				change(rival, denied ? 'denied' : 'fabricated', story?.id ?? null, clout - rival.clout)
			);
			// Preuve ou pas, il sait d'où vient le coup.
			relate(
				-(denied ? scandals.denialAttitude : scandals.fabricateAttitude),
				denied
					? 'Une affaire montée contre lui, et il sait par qui.'
					: 'Vous soupçonne d’avoir monté l’affaire.'
			);
			if (denied) ({ player, world } = backfire(player, world, scandals.tracedExposure));
			calumny = {
				offenseId: scandals.offense,
				severity: calumnySeverity(denied, facts, turn, content),
				victimId: character.id
			};
			break;
		}
		case 'rivalClout': {
			const clout = clamp(rival.clout + effect.value, 0, 100);
			if (clout !== rival.clout) {
				set({ ...rival, clout });
				changes.push(change(rival, 'clout', null, clout - rival.clout));
			}
			break;
		}
		case 'rivalStance': {
			if (effect.stance !== rival.stance) {
				set({
					...rival,
					stance: effect.stance,
					pactUntil: null,
					nextMoveTurn: Math.max(rival.nextMoveTurn, turn + rules.moveIntervalTurns.min)
				});
				changes.push(change(rival, effect.stance === 'ally' ? 'ally' : 'betrayed'));
			}
			break;
		}
		case 'rivalPact': {
			set({ ...rival, pactUntil: turn + effect.turns });
			changes.push(change(rival, 'pact', null, effect.turns));
			break;
		}
		default: {
			const unknown: never = effect;
			throw new Error(`Effet de rival inconnu : ${JSON.stringify(unknown)}`);
		}
	}
	return { parts: { player, world, characters, relationships }, changes, calumny };
}

// ---------------------------------------------------------------------------
// Frontière du trimestre
// ---------------------------------------------------------------------------

export interface RivalFrontierInput {
	/** Nouveau trimestre (T+1). */
	readonly turn: Turn;
	readonly seed: string;
	readonly player: PlayerState;
	readonly world: WorldState;
	readonly characters: Readonly<Record<string, Character>>;
	readonly relationships: Readonly<Record<string, Relationship>>;
	/** Candidatures du joueur après les scrutins de T. */
	readonly campaigns: readonly Campaign[];
	/** Campagnes jugées à cette frontière. */
	readonly results: readonly {
		readonly campaignId: string;
		readonly opponentId: string | null;
		readonly status: Exclude<Campaign['status'], 'running'>;
	}[];
	/** L'événement de cette manœuvre peut-il survenir maintenant (condition `when`) ? */
	readonly eligible: (eventId: string) => boolean;
	/** Faits et dossiers judiciaires après la justice de T (rival blanchi, B-34). */
	readonly facts?: readonly Fact[];
	readonly cases?: readonly LegalCase[];
}

export interface RivalFrontierResult {
	readonly world: WorldState;
	readonly characters: Readonly<Record<string, Character>>;
	readonly relationships: Readonly<Record<string, Relationship>>;
	/** Main tendue ou trahison, au début de T+1. */
	readonly scheduled: readonly ScheduledEvent[];
	/**
	 * Manœuvre prête : elle prend la place d'un tirage ordinaire réussi de la
	 * frontière des événements (durée de partie), sinon attend le trimestre
	 * suivant. `commitManoeuvre` l'inscrit une fois jouée.
	 */
	readonly manoeuvre: RivalManoeuvre | null;
	readonly changes: readonly RivalChange[];
}

export interface RivalManoeuvre {
	readonly event: ScheduledEvent;
	readonly characterId: string;
	/** Prochaine manœuvre de ce rival, si celle-ci est jouée. */
	readonly nextMoveTurn: Turn;
}

/** Manœuvre jouée : prochaine échéance du rival et ligne du journal. */
export function commitManoeuvre(
	world: WorldState,
	manoeuvre: RivalManoeuvre,
	turn: Turn,
	content: Content
): { world: WorldState; change: RivalChange | null } {
	const rival = rivalOf(world, manoeuvre.characterId);
	if (!rival) return { world, change: null };
	// Environ une manœuvre par an en tout : les autres rivaux attendent leur tour.
	const gap = turn + content.rivals.rules.moveGapTurns;
	return {
		world: {
			...world,
			rivals: rivalsOf(world).map((entry) =>
				entry.status !== 'active'
					? entry
					: entry.characterId === rival.characterId
						? { ...entry, nextMoveTurn: manoeuvre.nextMoveTurn }
						: { ...entry, nextMoveTurn: Math.max(entry.nextMoveTurn, gap) }
			)
		},
		change: change(rival, 'manoeuvre', manoeuvre.event.eventId)
	};
}

/**
 * Rivaux à la frontière (étape 5 octies, après les scrutins et la vie du
 * parti, avant les événements) : sorties de vie, issues des scrutins,
 * révélations, ralliement par changement de parti, trahison d'un rallié, puis
 * au plus une manœuvre (ou une main tendue, ou une trahison) par trimestre.
 */
export function resolveRivals(input: RivalFrontierInput, content: Content): RivalFrontierResult {
	const { turn, seed, player } = input;
	let { characters, relationships } = input;
	if (!rivalsEnabled(content)) {
		return {
			world: input.world,
			characters,
			relationships,
			scheduled: [],
			manoeuvre: null,
			changes: []
		};
	}
	const { rules, arenas } = content.rivals;
	const rivals: Rival[] = [...rivalsOf(input.world)];
	const changes: RivalChange[] = [];
	const scheduled: ScheduledEvent[] = [];
	const schedule = (eventId: string, rival: Rival): void => {
		scheduled.push({
			eventId,
			dueTurn: turn,
			sourceInstanceId: `rival:${rival.characterId}`,
			actors: { [RIVAL_ROLE]: rival.characterId }
		});
	};
	const update = (index: number, next: Rival): void => {
		rivals[index] = next;
	};
	const end = (index: number, reason: RivalExit): void => {
		const rival = rivals[index]!;
		update(index, { ...rival, status: 'ended', endTurn: turn, endReason: reason });
		changes.push(change(rival, 'ended', reason));
		// Battu ou retiré : il quitte la vie publique et ne sera plus acteur, sauf
		// s'il affronte encore le joueur dans une campagne en cours (par exemple
		// l'ancien rival local d'un joueur qui a déménagé, B-35).
		const character = characters[rival.characterId];
		const campaigning = input.campaigns.some(
			(campaign) => campaign.status === 'running' && campaign.opponentId === rival.characterId
		);
		if (
			(reason === 'beaten' || reason === 'retired') &&
			character?.status === 'active' &&
			!(reason === 'beaten' && campaigning)
		) {
			characters = {
				...characters,
				[character.id]: { ...character, status: 'retired', leftTurn: turn }
			};
		}
	};
	const yearly = turn % TURNS_PER_YEAR === 0;

	// 1. Sorties de vie : décès, retraite, promotion d'un rival au parti.
	rivals.forEach((rival, index) => {
		if (rival.status !== 'active') return;
		const character = characters[rival.characterId];
		if (!character || character.status === 'dead') return end(index, 'dead');
		if (character.status === 'retired') return end(index, 'retired');
		if (!yearly) return;
		// Le maire en place part selon les règles de la commune (B-32), pas d'ici :
		// sa succession au conseil ne doit pas croiser une municipale.
		const sittingMayor = character.id === input.world.commune?.mayorId;
		if (!sittingMayor && ageAt(character.birthTurn, turn) >= rules.retirementAge) {
			const draw = nextInt(rivalRng(seed, `retire#${rival.characterId}#${turn}`), 1, 100);
			if (draw.value <= rules.retirementPercent) return end(index, 'retired');
		}
		if (
			rival.arena === 'party' &&
			character.partyId !== null &&
			character.partyId === input.world.governingPartyId
		) {
			const draw = nextInt(rivalRng(seed, `promote#${rival.characterId}#${turn}`), 1, 100);
			if (draw.value <= rules.promotionPercent) return end(index, 'promoted');
		}
	});

	// 1 bis. Affaire inventée révélée par la justice de T (B-34) : le rival est blanchi.
	const scandals = content.rivals.scandals;
	for (const legalCase of input.cases ?? []) {
		if (legalCase.openedTurn !== turn - 1 || legalCase.defendantId !== null) continue;
		const fact = input.facts?.find((entry) => entry.factId === legalCase.factId);
		if (!fact?.victimId) continue;
		const index = rivals.findIndex(
			(rival) => rival.status === 'active' && rival.characterId === fact.victimId
		);
		const rival = index >= 0 ? rivals[index]! : null;
		const character = characters[fact.victimId];
		if (!rival || !character) continue;
		const clout = clamp(rival.clout + scandals.vindicationClout, 0, 100);
		update(index, { ...rival, clout });
		changes.push(change(rival, 'vindicated', null, clout - rival.clout));
		relationships = addRelation(
			relationships,
			character,
			-scandals.vindicationAttitude,
			'La justice a prouvé que vous aviez monté l’affaire contre lui.',
			turn,
			content
		).relationships;
	}

	// 2. Issues des scrutins de T : défaite ou victoire face au joueur.
	const mayorId = input.world.commune?.mayorId ?? null;
	for (const result of input.results) {
		if (result.opponentId === null) continue;
		const index = rivals.findIndex(
			(rival) => rival.status === 'active' && rival.characterId === result.opponentId
		);
		if (index < 0) continue;
		const rival = rivals[index]!;
		const campaign = input.campaigns.find((entry) => entry.campaignId === result.campaignId);
		if (!campaign || arenas[rival.arena].election !== campaign.electionId) continue;
		// À la commune, l'enjeu est la mairie ; ailleurs, le siège du joueur.
		const rivalWon =
			rival.arena === 'local' ? mayorId === rival.characterId : result.status !== 'won';
		if (rivalWon) {
			update(index, {
				...rival,
				clout: clamp(rival.clout + rules.winClout, 0, 100),
				holdsPost: true
			});
			changes.push(change(rival, 'won', null, rules.winClout));
			continue;
		}
		const defeated: Rival = {
			...rival,
			defeats: rival.defeats + 1,
			clout: clamp(rival.clout - rules.defeatClout, 0, 100),
			holdsPost: false
		};
		update(index, defeated);
		changes.push(change(rival, 'defeated', null, -rules.defeatClout));
		if (defeated.defeats >= rules.defeatsToExit) {
			end(index, 'beaten');
		} else if (rival.stance === 'rival') {
			const archetype = archetypeOf(rival, content);
			const draw = nextInt(rivalRng(seed, `olive#${rival.characterId}#${turn}`), 1, 100);
			if (archetype && draw.value <= archetype.olivePercent) {
				schedule(rules.oliveEvent, defeated);
			}
		}
	}

	// Congrès gagné par le joueur : le rival au parti est battu.
	const partyRank = player.partyCareer;
	if (partyRank?.rank === 'leader' && partyRank.rankSince === turn) {
		const index = rivals.findIndex((rival) => rival.status === 'active' && rival.arena === 'party');
		const rival = index >= 0 ? rivals[index]! : null;
		if (rival && rival.stance === 'rival') {
			const defeated = {
				...rival,
				defeats: rival.defeats + 1,
				clout: clamp(rival.clout - rules.defeatClout, 0, 100)
			};
			update(index, defeated);
			changes.push(change(rival, 'defeated', null, -rules.defeatClout));
			const archetype = archetypeOf(rival, content);
			const draw = nextInt(rivalRng(seed, `olive#${rival.characterId}#${turn}`), 1, 100);
			if (archetype && draw.value <= archetype.olivePercent) schedule(rules.oliveEvent, defeated);
		}
	}

	const known = new Set(rivals.map((rival) => rival.characterId));
	const reveal = (arena: RivalArena, characterId: string, holdsPost: boolean): void => {
		const rival = drawRival(arena, characterId, holdsPost, turn, seed, content);
		rivals.push(rival);
		known.add(characterId);
		const met = meet(relationships, characterId, turn);
		relationships = met.relationships;
		if (met.change) {
			const current = relationships[characterId]!;
			relationships = {
				...relationships,
				[characterId]: { ...current, attitude: rules.revealAttitude }
			};
		}
		changes.push(change(rival, 'revealed', rival.archetypeId));
	};
	const indexOf = (arena: RivalArena): number =>
		rivals.findIndex((rival) => rival.status === 'active' && rival.arena === arena);

	// 3. Commune : le maire en place, sinon celui qui dispute la mairie au joueur maire.
	const mayor = activeMayor(input.world.commune, characters);
	{
		const index = indexOf('local');
		const rival = index >= 0 ? rivals[index]! : null;
		if (mayor) {
			if (rival && rival.characterId === mayor.id) {
				if (!rival.holdsPost) update(index, { ...rival, holdsPost: true });
			} else {
				if (rival) end(index, rival.defeats > 0 ? 'beaten' : 'replaced');
				if (!known.has(mayor.id)) reveal('local', mayor.id, true);
			}
		} else if (rival) {
			if (rival.holdsPost) update(index, { ...rival, holdsPost: false });
		} else {
			const election = arenas.local.election;
			const challenger = [...input.campaigns]
				.reverse()
				.find((campaign) => campaign.electionId === election && campaign.opponentId !== null);
			const opponent = challenger?.opponentId ? characters[challenger.opponentId] : undefined;
			if (opponent && opponent.status === 'active' && !known.has(opponent.id)) {
				reveal('local', opponent.id, false);
			}
		}
	}

	// 4. Circonscription : l'adversaire des législatives devient le rival national.
	if (indexOf('national') < 0) {
		const election = arenas.national.election;
		const crossing = [...input.campaigns]
			.reverse()
			.find((campaign) => campaign.electionId === election && campaign.opponentId !== null);
		const opponent = crossing?.opponentId ? characters[crossing.opponentId] : undefined;
		if (crossing && opponent && opponent.status === 'active' && !known.has(opponent.id)) {
			reveal('national', opponent.id, crossing.status !== 'won');
		}
	}

	// 5. Parti : le numéro 2 se révèle au cadre ; il s'efface si le joueur quitte le parti.
	{
		const index = indexOf('party');
		const rival = index >= 0 ? rivals[index]! : null;
		const character = rival ? characters[rival.characterId] : undefined;
		if (rival && (player.partyId === null || character?.partyId !== player.partyId)) {
			end(index, 'left');
		}
		const rank = player.partyCareer?.rank;
		if (
			indexOf('party') < 0 &&
			player.partyId !== null &&
			(rank === 'cadre' || rank === 'leader')
		) {
			const generated = generatePerson(
				{
					tags: ['politician'],
					epithet: null,
					renewal: null,
					partyId: player.partyId,
					minAge: 34,
					maxAge: 56,
					successorOf: null
				},
				turn,
				characters,
				rivalRng(seed, `party#${turn}`),
				content
			);
			characters = { ...characters, [generated.character.id]: generated.character };
			reveal('party', generated.character.id, true);
		}
	}

	// 6. Trahison de convictions : rejoindre le parti d'un rival en fait un camarade.
	const latest = player.affiliations[player.affiliations.length - 1];
	const switched =
		player.affiliations.length >= 2 &&
		latest !== undefined &&
		latest.toTurn === null &&
		latest.fromTurn === turn - 1;
	if (switched) {
		rivals.forEach((rival, index) => {
			const character = characters[rival.characterId];
			if (
				rival.status !== 'active' ||
				rival.stance !== 'rival' ||
				rival.arena === 'party' ||
				!character ||
				character.partyId !== player.partyId
			) {
				return;
			}
			update(index, { ...rival, stance: 'ally', pactUntil: null });
			relationships = addRelation(
				relationships,
				character,
				10,
				rules.convertMemory,
				turn,
				content
			).relationships;
			changes.push(change(rival, 'converted'));
		});
	}

	// 7. Un rallié peut trahir, une fois l'an.
	if (yearly && scheduled.length === 0) {
		for (const [index, rival] of rivals.entries()) {
			if (rival.status !== 'active' || rival.stance !== 'ally') continue;
			const archetype = archetypeOf(rival, content);
			const attitude = relationships[rival.characterId]?.attitude ?? 0;
			const chance = (archetype?.betrayPercent ?? 0) * (attitude < 0 ? 2 : 1);
			const draw = nextInt(rivalRng(seed, `betray#${rival.characterId}#${turn}`), 1, 100);
			if (draw.value > chance) continue;
			const next = { ...rival, stance: 'rival' as const };
			update(index, next);
			changes.push(change(rival, 'betrayed'));
			schedule(rules.betrayalEvent, next);
			break;
		}
	}

	// 8. Au plus une manœuvre : le rival dont le tour est venu le plus tôt.
	let manoeuvre: RivalManoeuvre | null = null;
	if (scheduled.length === 0) {
		const ready = rivals
			.map((rival, index) => ({ rival, index }))
			.filter(
				({ rival }) =>
					rival.status === 'active' &&
					rival.stance === 'rival' &&
					rival.nextMoveTurn <= turn &&
					(rival.pactUntil === null || rival.pactUntil < turn) &&
					characters[rival.characterId]?.status === 'active'
			)
			.sort(
				(a, b) =>
					a.rival.nextMoveTurn - b.rival.nextMoveTurn ||
					RIVAL_ARENAS.indexOf(a.rival.arena) - RIVAL_ARENAS.indexOf(b.rival.arena)
			);
		const first = ready[0];
		if (first) {
			const { rival, index } = first;
			// La graine ne dépend que du rival et de son échéance : la manœuvre remise
			// au trimestre suivant reste la même.
			let rng = rivalRng(seed, `move#${rival.characterId}#${rival.nextMoveTurn}`);
			const options = Object.entries(archetypeOf(rival, content)?.manoeuvres ?? {})
				.filter(([eventId]) =>
					content.rivals.manoeuvres.some(
						(manoeuvre) => manoeuvre.event === eventId && manoeuvre.arenas.includes(rival.arena)
					)
				)
				.filter(([eventId]) => input.eligible(eventId))
				.sort(([left], [right]) => left.localeCompare(right));
			const total = options.reduce((sum, [, weight]) => sum + weight, 0);
			if (total <= 0) {
				update(index, { ...rival, nextMoveTurn: turn + 1 });
			} else {
				const pick = nextInt(rng, 1, total);
				rng = pick.rng;
				let cumulative = 0;
				const eventId =
					options.find(([, weight]) => {
						cumulative += weight;
						return pick.value <= cumulative;
					})?.[0] ?? options[0]![0];
				const delay = nextInt(rng, rules.moveIntervalTurns.min, rules.moveIntervalTurns.max);
				manoeuvre = {
					event: {
						eventId,
						dueTurn: turn,
						sourceInstanceId: `rival:${rival.characterId}`,
						actors: { [RIVAL_ROLE]: rival.characterId }
					},
					characterId: rival.characterId,
					nextMoveTurn: turn + delay.value
				};
			}
		}
	}

	return {
		world: { ...input.world, rivals },
		characters,
		relationships,
		scheduled,
		manoeuvre,
		changes
	};
}
