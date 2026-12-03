/**
 * Monde politique autonome (GDD §8, ARCHITECTURE.md §4.2 et §8.3 bis) — P2-01, B-23.
 *
 * - `createWorld` : parti au pouvoir tiré parmi les candidats du catalogue (PS ou
 *   RPR), président du même bord, forces de départ légèrement variables,
 *   dirigeants tirés au sort.
 * - `resolveWorld` : évolution autonome à la frontière T/T+1, dans un ordre fixe :
 *   indicateurs (ordre du registre), tendances de fond (usure, vagues, secousses),
 *   forces des partis (ordre du catalogue), directions des partis (retraite
 *   d'office, puis renouvellement aléatoire), présidentielle, relevé des
 *   intentions de vote.
 * - `applyPoliticalEffect` : effets déclaratifs sur le monde et l'adhésion du
 *   joueur, déterministes (aucun tirage).
 *
 * Toutes les valeurs sont des entiers bornés ; le monde évolue même si le joueur
 * ne fait rien.
 */
import {
	GAUGE_MAX,
	GAUGE_MIN,
	INDICATOR_IDS,
	MEDIA_RELATION_MAX,
	MEDIA_RELATION_MIN,
	type Content,
	type Effect,
	type IndicatorId
} from '../content/types.ts';
import { ageAt, yearOf, type Turn } from './calendar.ts';
import { generatePerson } from './characters.ts';
import { withPopularity } from './supports.ts';
import { supportCap } from './origins.ts';
import { resolveMediaRef } from './territory.ts';
import { startingCurrents } from './currents.ts';
import { createRng, nextFloat, nextInt, type RngState } from './random.ts';
import { addCohesion, applyParliamentMove } from './parliament.ts';
import { NO_CRISES, angerIndex, angerTransfer, resolveCrisis, steerCrisis } from './crises.ts';
import type {
	Character,
	LeaderChange,
	PartyState,
	PlayerState,
	PollEntry,
	PoliticalChange,
	WorldRecord,
	WorldState
} from './state.ts';

/** Tirage avec une variation aléatoire symétrique ; aucun tirage si l'amplitude est nulle. */
function jitter(rng: RngState, amplitude: number): { value: number; rng: RngState } {
	if (amplitude <= 0) return { value: 0, rng };
	const draw = nextInt(rng, -amplitude, amplitude);
	return { value: draw.value, rng: draw.rng };
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/** Nouveau président de la République (P3-35), personnage du monde. */
function newPresident(
	partyId: string,
	turn: Turn,
	characters: Readonly<Record<string, Character>>,
	rng: RngState,
	content: Content
): { character: Character; rng: RngState } {
	return generatePerson(
		{
			tags: ['politician', 'president'],
			epithet: null,
			renewal: null,
			partyId,
			minAge: 52,
			maxAge: 66,
			successorOf: null
		},
		turn,
		characters,
		rng,
		content
	);
}

/** Le président est-il d'un autre parti que la majorité ? (P3-35) */
export function cohabitation(world: WorldState): boolean {
	return world.president.partyId !== world.governingPartyId;
}

/** Premier ministre (P3-35) : nommé par le président dans la majorité, son dirigeant. */
export function primeMinisterId(world: WorldState): string | null {
	return world.parties[world.governingPartyId]?.leaderId ?? null;
}

/** Nouveau dirigeant de parti, tiré au sort (P2-01), au modèle commun des personnages. */
function newLeader(
	partyId: string,
	turn: Turn,
	characters: Readonly<Record<string, Character>>,
	rng: RngState,
	content: Content
): { character: Character; rng: RngState } {
	return generatePerson(
		{
			tags: ['party_leader'],
			epithet: null,
			renewal: null,
			partyId,
			minAge: content.balance.world.leaderMinAge,
			maxAge: content.balance.world.leaderMaxAge,
			successorOf: null
		},
		turn,
		characters,
		rng,
		content
	);
}

export interface WorldCreation {
	readonly world: WorldState;
	readonly characters: Readonly<Record<string, Character>>;
	readonly rng: RngState;
}

export function createWorld(rng: RngState, turn: Turn, content: Content): WorldCreation {
	const characters: Record<string, Character> = {};
	const parties: Record<string, PartyState> = {};
	const balance = content.balance.world;
	// Départ (B-23) tiré sur un PRNG dérivé : aucun autre tirage n'en est décalé.
	let startRng = createRng(`${rng.seed}#start`);
	const candidates = content.world.startingGoverningParties;
	const pick = nextInt(startRng, 0, candidates.length - 1);
	startRng = pick.rng;
	const governingPartyId = candidates[pick.value]!;
	let currentRng = rng;
	for (const partyId of content.partyIds) {
		const party = content.parties[partyId];
		if (!party) throw new Error(`Parti inconnu : ${partyId}`);
		const generated = newLeader(partyId, turn, characters, currentRng, content);
		characters[generated.character.id] = generated.character;
		currentRng = generated.rng;
		const drift = jitter(startRng, balance.startingStrengthJitter);
		startRng = drift.rng;
		const strength = clamp(
			party.baseStrength +
				drift.value +
				(partyId === governingPartyId ? balance.startingGoverningBonus : 0),
			balance.minPartyStrength,
			balance.maxPartyStrength
		);
		parties[partyId] = { strength, trend: strength, leaderId: generated.character.id };
	}
	// Président de la République (P3-35) : du même bord que la majorité tirée (B-23).
	// PRNG dérivé : le président ne décale aucun autre tirage de la partie.
	const president = newPresident(
		governingPartyId,
		turn,
		characters,
		createRng(`${rng.seed}#president`),
		content
	);
	characters[president.character.id] = president.character;
	const world: WorldState = {
		indicators: { ...balance.startingIndicators },
		parties,
		governingPartyId,
		governingSince: turn,
		waves: {},
		crises: NO_CRISES,
		polls: [],
		president: {
			characterId: president.character.id,
			partyId: governingPartyId,
			electedTurn: turn,
			termEndTurn: content.balance.government.firstPresidentialTurn
		},
		media: Object.fromEntries(
			content.mediaIds.map((mediaId) => [
				mediaId,
				{ relation: content.media[mediaId]?.baseRelation ?? 0, interviewTurn: null }
			])
		),
		press: { usedHeadlines: {}, recentAngles: [] }
	};
	return {
		world: { ...world, polls: [pollEntry(world, turn, content)] },
		characters,
		rng: currentRng
	};
}

/** Intentions de vote du trimestre (B-23), mêmes arrondis que `partyPollShare`. */
export function pollEntry(world: WorldState, turn: Turn, content: Content): PollEntry {
	const total = content.partyIds.reduce((sum, id) => sum + (world.parties[id]?.strength ?? 0), 0);
	return {
		turn,
		governingPartyId: world.governingPartyId,
		shares: Object.fromEntries(
			content.partyIds.map((partyId) => [
				partyId,
				total > 0 ? Math.round(((world.parties[partyId]?.strength ?? 0) * 100) / total) : 0
			])
		)
	};
}

/**
 * Influence du joueur sur le paysage (B-23), calculée par le tour : bonus de
 * cible par parti (joueur locomotive, thèmes imposés). Absent : aucun effet.
 */
export type PartyPull = Readonly<Record<string, number>>;

/** Deux partis les plus proches d'un parti sur les trois axes (ordre du catalogue en cas d'égalité). */
export function neighbourParties(partyId: string, content: Content, count = 2): string[] {
	const origin = content.parties[partyId];
	if (!origin) return [];
	const distance = (id: string): number => {
		const other = content.parties[id]!;
		return content.world.axes.reduce(
			(sum, axis) => sum + (origin.positions[axis.id] - other.positions[axis.id]) ** 2,
			0
		);
	};
	return content.partyIds
		.filter((id) => id !== partyId)
		.map((id, index) => ({ id, index, distance: distance(id) }))
		.sort((left, right) => left.distance - right.distance || left.index - right.index)
		.slice(0, count)
		.map((entry) => entry.id);
}

/** Premier parti d'opposition : le plus fort hors gouvernement (ordre du catalogue en cas d'égalité). */
export function oppositionPartyId(world: WorldState, content: Content): string {
	let best: string | null = null;
	for (const partyId of content.partyIds) {
		if (partyId === world.governingPartyId) continue;
		const strength = world.parties[partyId]?.strength ?? 0;
		if (best === null || strength > (world.parties[best]?.strength ?? 0)) best = partyId;
	}
	if (best === null) throw new Error('Aucun parti d’opposition.');
	return best;
}

/** Résout une référence de parti d'un effet ; `null` si elle ne désigne aucun parti. */
export function resolvePartyReference(
	reference: string,
	player: PlayerState,
	world: WorldState,
	content: Content
): string | null {
	switch (reference) {
		case 'governing':
			return world.governingPartyId;
		case 'player':
			return player.partyId;
		case 'opposition':
			return oppositionPartyId(world, content);
		default:
			return Object.hasOwn(content.parties, reference) ? reference : null;
	}
}

export interface FrontierWorld {
	readonly world: WorldState;
	readonly characters: Readonly<Record<string, Character>>;
	readonly rng: RngState;
	readonly record: WorldRecord;
}

interface TrendDrift {
	readonly parties: Readonly<Record<string, PartyState>>;
	readonly waves: Readonly<Record<string, Turn>>;
	readonly started: readonly string[];
	readonly shocks: WorldRecord['shocks'];
	/** Report de la colère de ce trimestre (B-25), par parti. */
	readonly anger: Readonly<Record<string, number>>;
}

/**
 * Dérive des tendances de fond (B-23), dans un ordre fixe : usure du pouvoir,
 * vagues d'époque (catalogue), secousses, puis retour borné vers la force de
 * référence. Tirages sur un PRNG dérivé du trimestre.
 */
export function driftTrends(
	world: WorldState,
	turn: Turn,
	/** Graine de la partie, d'où le PRNG dérivé du trimestre. */
	seed: string,
	content: Content,
	ledByPlayer: string | null = null,
	/** Variations de tendance imposées d'abord (restitution de fin de crise, B-25). */
	adjustments: Readonly<Record<string, number>> = {}
): TrendDrift {
	const balance = content.balance.world;
	let rng = createRng(`${seed}#trend-${turn}`);
	const bound = (value: number): number =>
		clamp(value, balance.minPartyStrength, balance.maxPartyStrength);
	const trends: Record<string, number> = Object.fromEntries(
		content.partyIds.map((partyId) => [
			partyId,
			bound((world.parties[partyId]?.trend ?? 0) + (adjustments[partyId] ?? 0))
		])
	);

	// Usure du pouvoir : après la grâce, le parti au pouvoir cède régulièrement
	// un point au premier opposant, d'où l'alternance.
	const inPower = turn - world.governingSince;
	if (
		inPower > balance.graceTurns &&
		(inPower - balance.graceTurns) % balance.wearIntervalTurns === 0
	) {
		const opponent = oppositionPartyId(world, content);
		const governing = world.governingPartyId;
		if (trends[governing]! > balance.minPartyStrength) {
			trends[governing] = bound(trends[governing]! - 1);
			trends[opponent] = bound(trends[opponent]! + 1);
		}
	}

	// Vagues d'époque : une fois au plus, tirées dans leur fenêtre.
	const waves: Record<string, Turn> = { ...world.waves };
	const started: string[] = [];
	/** Partis portés ou entamés par une vague en cours : pas de retour à la référence. */
	const riding = new Set<string>();
	const year = yearOf(turn);
	for (const wave of content.world.waves) {
		const start = waves[wave.id];
		if (start === undefined) {
			if (year < wave.fromYear || year > wave.toYear) continue;
			const roll = nextInt(rng, 1, 1000);
			rng = roll.rng;
			if (roll.value > wave.chancePerMille) continue;
			waves[wave.id] = turn;
			started.push(wave.id);
		}
		const step = turn - (waves[wave.id] ?? turn);
		if (step >= wave.turns) continue;
		riding.add(wave.partyId);
		for (const partyId of wave.from) riding.add(partyId);
		const gained =
			Math.round((wave.gain * (step + 1)) / wave.turns) -
			Math.round((wave.gain * step) / wave.turns);
		trends[wave.partyId] = bound(trends[wave.partyId]! + gained);
		wave.from.forEach((partyId, index) => {
			const share =
				Math.floor(gained / wave.from.length) + (index < gained % wave.from.length ? 1 : 0);
			trends[partyId] = bound(trends[partyId]! - share);
		});
	}

	// Secousses : un parti frappé, tiré selon sa tendance ; ses électeurs vont à ses deux voisins.
	const shocks: { shockId: string; partyId: string; beneficiaries: string[] }[] = [];
	for (const shock of content.world.shocks) {
		const roll = nextInt(rng, 1, 1000);
		rng = roll.rng;
		if (roll.value > shock.chancePerMille) continue;
		const exposed = content.partyIds.filter(
			(partyId) => partyId !== ledByPlayer && trends[partyId]! >= shock.minTrend
		);
		const weight = exposed.reduce((sum, partyId) => sum + trends[partyId]!, 0);
		if (weight <= 0) continue;
		const draw = nextInt(rng, 1, weight);
		rng = draw.rng;
		let cursor = draw.value;
		const partyId = exposed.find((id) => (cursor -= trends[id]!) <= 0) ?? exposed[0]!;
		const beneficiaries = neighbourParties(partyId, content);
		const before = trends[partyId]!;
		trends[partyId] = bound(before - shock.loss);
		const lost = before - trends[partyId];
		beneficiaries.forEach((id, index) => {
			const share = index === 0 ? Math.ceil(lost / 2) : Math.floor(lost / 2);
			trends[id] = bound(trends[id]! + share);
		});
		shocks.push({ shockId: shock.id, partyId, beneficiaries });
	}

	// Colère (B-25) : au-delà du seuil, le parti au pouvoir cède de la tendance
	// aux partis qui la captent ; pendant une grande crise, ces partis échappent
	// au retour borné (la marche se joue à la fin de la crise).
	const anger = angerTransfer(
		angerIndex(world.indicators, world.crises),
		world.governingPartyId,
		trends,
		content,
		world.crises.current?.swing
	);
	for (const [partyId, delta] of Object.entries(anger)) {
		trends[partyId] = bound(trends[partyId]! + delta);
	}
	if (world.crises.current) {
		riding.add(world.governingPartyId);
		for (const entry of content.world.crisisParties.anger) riding.add(entry.partyId);
	}

	// Retour borné vers la référence (force de référence, plus les marches des
	// crises) : au-delà de l'écart toléré, un point par trimestre, sauf pour les
	// partis pris dans une vague ou une crise en cours.
	const parties: Record<string, PartyState> = {};
	for (const partyId of content.partyIds) {
		const base = content.parties[partyId]!.baseStrength + (world.crises.ratchet[partyId] ?? 0);
		let trend = trends[partyId]!;
		if (riding.has(partyId)) {
			parties[partyId] = { ...world.parties[partyId]!, trend };
			continue;
		}
		if (trend > base + balance.trendBand) trend -= 1;
		else if (trend < base - balance.trendBand) trend += 1;
		parties[partyId] = { ...world.parties[partyId]!, trend };
	}
	return { parties, waves, started, shocks, anger };
}

/** Évolution autonome du monde à la frontière, `turn` étant le nouveau trimestre (T+1). */
export function resolveWorld(
	world: WorldState,
	characters: Readonly<Record<string, Character>>,
	turn: Turn,
	rng: RngState,
	content: Content,
	/** Parti dirigé par le joueur (P3-34) : sa direction n'est pas renouvelée par le monde. */
	ledByPlayer: string | null = null,
	/** Influence du joueur sur les partis (B-23). */
	pull: PartyPull = {},
	/** Le joueur tient une position de pouvoir : le risque de grande crise s'ouvre (B-25). */
	playerInPower = false
): FrontierWorld {
	const balance = content.balance.world;
	// Suite du monde (B-27) : indicateurs, forces, directions et présidentielle sont
	// tirés sur un PRNG dérivé du trimestre, jamais sur la suite du joueur. Deux
	// joueurs de la même graine traversent la même conjoncture, quels que soient
	// leurs choix ; seule l'influence du joueur (locomotive, thèmes) les sépare.
	let currentRng = createRng(`${rng.seed}#world-${turn}`);

	// 1. Indicateurs : retour partiel vers la référence et variation bornée.
	const indicators = { ...world.indicators };
	const indicatorChanges: { indicator: IndicatorId; delta: number }[] = [];
	for (const indicator of INDICATOR_IDS) {
		const value = indicators[indicator];
		const drift = jitter(currentRng, balance.indicatorVolatility);
		currentRng = drift.rng;
		const reversion = Math.round(
			((balance.indicatorBaseline - value) * balance.indicatorReversionPercent) / 100
		);
		const next = clamp(value + reversion + drift.value, GAUGE_MIN, GAUGE_MAX);
		indicators[indicator] = next;
		if (next !== value) indicatorChanges.push({ indicator, delta: next - value });
	}

	// 1 bis. Grandes crises (B-25) : acte suivant ou krach, sur un PRNG dérivé.
	const crisis = resolveCrisis(world, indicators, turn, rng.seed, content, playerInPower);
	Object.assign(indicators, crisis.indicators);
	const allChanges = INDICATOR_IDS.flatMap((indicator) => {
		const delta = indicators[indicator] - world.indicators[indicator];
		return delta === 0 ? [] : [{ indicator, delta }];
	});
	indicatorChanges.splice(0, indicatorChanges.length, ...allChanges);

	// 2. Tendances de fond (B-23), sur un PRNG dérivé du trimestre : les tirages
	// du monde ne décalent pas ceux du joueur. Colère et marches des crises (B-25).
	const trends = driftTrends(
		{ ...world, indicators, crises: crisis.crises },
		turn,
		rng.seed,
		content,
		ledByPlayer,
		crisis.trendAdjustments
	);
	const current = crisis.crises.current;
	const crises =
		current && Object.keys(trends.anger).length > 0
			? {
					...crisis.crises,
					current: {
						...current,
						swing: Object.fromEntries(
							content.partyIds.flatMap((partyId) => {
								const total = (current.swing[partyId] ?? 0) + (trends.anger[partyId] ?? 0);
								return total === 0 ? [] : [[partyId, total]];
							})
						)
					}
				}
			: crisis.crises;

	// 3. Forces : retour vers la tendance, usure ou état de grâce du gouvernement,
	// influence du joueur (locomotive, thèmes).
	const mood =
		indicators.economy -
		balance.indicatorBaseline +
		(indicators.socialClimate - balance.indicatorBaseline);
	const parties: Record<string, PartyState> = { ...trends.parties };
	const partyChanges: { partyId: string; delta: number }[] = [];
	for (const partyId of content.partyIds) {
		const party = parties[partyId];
		const previous = world.parties[partyId];
		if (!party || !previous) throw new Error(`Parti inconnu : ${partyId}`);
		const target =
			party.trend +
			(pull[partyId] ?? 0) +
			(partyId === world.governingPartyId
				? Math.round(mood / balance.governingIndicatorDivisor)
				: 0);
		const drift = jitter(currentRng, balance.strengthVolatility);
		currentRng = drift.rng;
		const reversion = Math.round(
			((target - party.strength) * balance.strengthReversionPercent) / 100
		);
		const next = clamp(
			party.strength + reversion + drift.value,
			balance.minPartyStrength,
			balance.maxPartyStrength
		);
		parties[partyId] = { ...party, strength: next };
		if (next !== previous.strength) partyChanges.push({ partyId, delta: next - previous.strength });
	}

	// 4. Directions : décès (constaté par le vieillissement), retraite d'office,
	// sinon renouvellement aléatoire. Un dirigeant remplacé garde son étiquette ;
	// à la retraite, il quitte la vie publique.
	const updatedCharacters: Record<string, Character> = { ...characters };
	const leaderChanges: LeaderChange[] = [];
	for (const partyId of content.partyIds) {
		const party = parties[partyId];
		if (!party) continue;
		const leader = updatedCharacters[party.leaderId];
		if (!leader) throw new Error(`Dirigeant inconnu : ${party.leaderId}`);
		let reason: LeaderChange['reason'] | null =
			leader.status === 'dead'
				? 'death'
				: ageAt(leader.birthTurn, turn) >= balance.leaderRetirementAge
					? 'retirement'
					: null;
		// Le joueur dirige ce parti : aucun renouvellement par vote interne (P3-34) ;
		// l'ancienne direction, en retrait, vieillit et se remplace comme les autres.
		if (reason === null && balance.leaderChangeChance > 0 && partyId !== ledByPlayer) {
			const roll = nextFloat(currentRng);
			currentRng = roll.rng;
			if (roll.value < balance.leaderChangeChance) reason = 'internal_vote';
		}
		if (reason === null) continue;
		if (reason === 'retirement') {
			updatedCharacters[leader.id] = { ...leader, status: 'retired', leftTurn: turn };
		}
		const generated = newLeader(partyId, turn, updatedCharacters, currentRng, content);
		currentRng = generated.rng;
		updatedCharacters[generated.character.id] = generated.character;
		parties[partyId] = { ...party, leaderId: generated.character.id };
		leaderChanges.push({
			partyId,
			previousLeaderId: leader.id,
			leaderId: generated.character.id,
			reason
		});
	}

	// 5. Présidentielle (P3-35), sans élection jouable en V1 : le sortant, en forme et
	// d'un des deux premiers partis, peut être réélu ; sinon le premier parti l'emporte.
	let president = world.president;
	let presidentRecord: WorldRecord['president'] = null;
	if (turn > president.termEndTurn) {
		const ranked = [...content.partyIds].sort(
			(left, right) => (parties[right]?.strength ?? 0) - (parties[left]?.strength ?? 0)
		);
		const incumbent = updatedCharacters[president.characterId];
		let reelected = false;
		if (
			incumbent?.status === 'active' &&
			ageAt(incumbent.birthTurn, turn) < 78 &&
			ranked.slice(0, 2).includes(president.partyId)
		) {
			const roll = nextInt(currentRng, 1, 100);
			currentRng = roll.rng;
			reelected = roll.value <= content.balance.government.reelectionChancePercent;
		}
		const term = content.balance.government.presidentTermTurns;
		if (reelected) {
			president = { ...president, electedTurn: turn, termEndTurn: president.termEndTurn + term };
		} else {
			const partyId = ranked[0] ?? president.partyId;
			// Dernier tirage du monde ce trimestre : la suite dérivée s'arrête ici.
			const elected = newPresident(partyId, turn, updatedCharacters, currentRng, content);
			updatedCharacters[elected.character.id] = elected.character;
			president = {
				characterId: elected.character.id,
				partyId,
				electedTurn: turn,
				termEndTurn: president.termEndTurn + term
			};
		}
		presidentRecord = {
			previousId: world.president.characterId,
			presidentId: president.characterId,
			partyId: president.partyId,
			reelected
		};
	}

	const next: WorldState = {
		...world,
		indicators,
		parties,
		president,
		waves: trends.waves,
		crises
	};
	return {
		world: { ...next, polls: [...world.polls, pollEntry(next, turn, content)] },
		characters: updatedCharacters,
		rng,
		record: {
			indicators: indicatorChanges,
			parties: partyChanges,
			leaderChanges,
			waves: trends.started,
			shocks: trends.shocks,
			crisis: crisis.record,
			anger: content.partyIds.flatMap((partyId) => {
				const delta = trends.anger[partyId] ?? 0;
				return delta === 0 ? [] : [{ partyId, delta }];
			}),
			president: presidentRecord
		}
	};
}

export type PoliticalEffect = Extract<
	Effect,
	{
		op:
			| 'addIndicator'
			| 'addPartyStrength'
			| 'joinParty'
			| 'leaveParty'
			| 'addSupport'
			| 'addMediaRelation'
			| 'giveInterview'
			| 'partyBid'
			| 'rallySupport'
			| 'congressMove'
			| 'parliamentMove'
			| 'addCohesion'
			| 'claimSuccession'
			| 'steerCrisis';
	}
>;

export function isPoliticalEffect(effect: Effect): effect is PoliticalEffect {
	return (
		effect.op === 'addIndicator' ||
		effect.op === 'addPartyStrength' ||
		effect.op === 'joinParty' ||
		effect.op === 'leaveParty' ||
		effect.op === 'addSupport' ||
		effect.op === 'addMediaRelation' ||
		effect.op === 'giveInterview' ||
		effect.op === 'partyBid' ||
		effect.op === 'rallySupport' ||
		effect.op === 'congressMove' ||
		effect.op === 'parliamentMove' ||
		effect.op === 'addCohesion' ||
		effect.op === 'claimSuccession' ||
		effect.op === 'steerCrisis'
	);
}

/** Premier congrès après ce trimestre (P3-34). */
export function nextCongressAfter(turn: Turn, content: Content): Turn {
	const { congressCycleTurns: cycle, congressOffset: offset } = content.balance.partyCareer;
	let next = turn + 1;
	while (((next % cycle) + cycle) % cycle !== offset % cycle) next += 1;
	return next;
}

/** Raison pour laquelle le joueur ne peut briguer la direction, ou `null` (P3-34). */
export function partyBidIssue(player: PlayerState, turn: Turn): string | null {
	const career = player.partyCareer;
	if (player.partyId === null || !career) return 'Il faut être membre d’un parti.';
	if (career.rank === 'leader') return 'Vous dirigez déjà le parti.';
	if (career.rank !== 'cadre') return 'Il faut d’abord devenir cadre du parti.';
	if (career.retryTurn !== null && career.nextCongressTurn < career.retryTurn) {
		return 'Après votre défaite, le parti attend un congrès avant une nouvelle candidature.';
	}
	if (career.nextCongressTurn < turn) return 'Aucun congrès programmé.';
	// Le congrès s'ouvre ce trimestre (B-36) : les candidatures sont closes.
	if (career.nextCongressTurn === turn) {
		return 'Les candidatures sont closes : le congrès s’ouvre ce trimestre.';
	}
	return null;
}

export interface PoliticalOutcome {
	readonly player: PlayerState;
	readonly world: WorldState;
	readonly changes: readonly PoliticalChange[];
}

function leave(player: PlayerState, turn: Turn): { player: PlayerState; left: string | null } {
	if (player.partyId === null) return { player, left: null };
	const affiliations = player.affiliations.map((affiliation) =>
		affiliation.toTurn === null ? { ...affiliation, toTurn: turn } : affiliation
	);
	return {
		player: { ...player, partyId: null, affiliations, partyCareer: null },
		left: player.partyId
	};
}

/**
 * Applique un effet politique. `target` est la cible choisie dans le plan pour
 * `joinParty` avec `target`. Adhérer au parti dont on est déjà membre ne change
 * rien ; adhérer à un autre parti fait d'abord quitter le parti actuel.
 */
export function applyPoliticalEffect(
	effect: PoliticalEffect,
	player: PlayerState,
	world: WorldState,
	turn: Turn,
	target: string | null,
	content: Content
): PoliticalOutcome {
	switch (effect.op) {
		case 'addIndicator': {
			const value = world.indicators[effect.indicator];
			const next = clamp(value + effect.value, GAUGE_MIN, GAUGE_MAX);
			if (next === value) return { player, world, changes: [] };
			return {
				player,
				world: { ...world, indicators: { ...world.indicators, [effect.indicator]: next } },
				changes: [{ kind: 'indicator', indicator: effect.indicator, delta: next - value }]
			};
		}
		case 'addPartyStrength': {
			const partyId = resolvePartyReference(effect.party, player, world, content);
			const party = partyId === null ? undefined : world.parties[partyId];
			if (partyId === null || !party) return { player, world, changes: [] };
			const { minPartyStrength, maxPartyStrength } = content.balance.world;
			const next = clamp(party.strength + effect.value, minPartyStrength, maxPartyStrength);
			if (next === party.strength) return { player, world, changes: [] };
			return {
				player,
				world: { ...world, parties: { ...world.parties, [partyId]: { ...party, strength: next } } },
				changes: [{ kind: 'partyStrength', partyId, delta: next - party.strength }]
			};
		}
		case 'joinParty': {
			const partyId = effect.party === 'target' ? target : effect.party;
			if (partyId === null || !Object.hasOwn(content.parties, partyId)) {
				throw new Error(`Adhésion à un parti inconnu : ${String(partyId)}`);
			}
			if (player.partyId === partyId) return { player, world, changes: [] };
			const changes: PoliticalChange[] = [];
			const left = leave(player, turn);
			if (left.left) changes.push({ kind: 'left', partyId: left.left });
			changes.push({ kind: 'joined', partyId });
			return {
				player: {
					...left.player,
					partyId,
					affiliations: [...left.player.affiliations, { partyId, fromTurn: turn, toTurn: null }],
					// Militant du parti (P3-34), jusqu'au prochain congrès ; courants (B-36).
					partyCareer: {
						rank: 'member',
						rankSince: turn,
						nextCongressTurn: nextCongressAfter(turn, content),
						bid: null,
						retryTurn: null,
						currents: startingCurrents(partyId, content),
						current: null,
						congressMove: null
					}
				},
				world,
				changes
			};
		}
		case 'leaveParty': {
			const left = leave(player, turn);
			return {
				player: left.player,
				world,
				changes: left.left ? [{ kind: 'left', partyId: left.left }] : []
			};
		}
		case 'partyBid': {
			// Candidature à la direction (P3-34) : la posture se choisit ou se change avant le congrès.
			if (partyBidIssue(player, turn) || !player.partyCareer) return { player, world, changes: [] };
			const rallies = player.partyCareer.bid?.rallies ?? 0;
			return {
				player: {
					...player,
					// Le candidat porte la motion du courant de sa ligne (B-36).
					partyCareer: {
						...player.partyCareer,
						bid: { posture: effect.posture, rallies },
						current: effect.posture
					}
				},
				world,
				changes: [{ kind: 'partyBid', posture: effect.posture, rallies }]
			};
		}
		case 'rallySupport': {
			const bid = player.partyCareer?.bid;
			if (!bid || !player.partyCareer) return { player, world, changes: [] };
			const rallies = bid.rallies + effect.value;
			return {
				player: { ...player, partyCareer: { ...player.partyCareer, bid: { ...bid, rallies } } },
				world,
				changes: [{ kind: 'partyBid', posture: bid.posture, rallies }]
			};
		}
		case 'congressMove': {
			// Congrès (B-36) : motion signée (courant), synthèse, retrait ou ouverture.
			const career = player.partyCareer;
			if (!career) return { player, world, changes: [] };
			const move = effect.move;
			const next =
				move === 'synthesis' || move === 'withdraw' || move === 'open'
					? { ...career, congressMove: move }
					: { ...career, current: move };
			return {
				player: { ...player, partyCareer: next },
				world,
				changes: [{ kind: 'congressMove', move }]
			};
		}
		case 'parliamentMove': {
			// Parlement et Matignon (B-37) : sans objet (pas de texte, pas de motion), rien ne change.
			const parliament = world.parliament;
			const next = parliament ? applyParliamentMove(parliament, effect.move, turn, content) : null;
			if (!next) return { player, world, changes: [] };
			return {
				player,
				world: { ...world, parliament: next },
				changes: [{ kind: 'parliamentMove', move: effect.move }]
			};
		}
		case 'addCohesion': {
			const parliament = world.parliament;
			if (!parliament) return { player, world, changes: [] };
			const moved = addCohesion(parliament, effect.value, content);
			if (moved.delta === 0) return { player, world, changes: [] };
			return {
				player,
				world: { ...world, parliament: moved.parliament },
				changes: [{ kind: 'cohesion', delta: moved.delta }]
			};
		}
		case 'claimSuccession': {
			// Se poser en successeur du maire (B-32) : poids gagné, plafonné, pour ce mandat.
			const commune = world.commune;
			const max = content.territory.commune?.succession.claimMax ?? 0;
			if (!commune) return { player, world, changes: [] };
			const next = Math.min(max, commune.successorClaim + effect.value);
			if (next === commune.successorClaim) return { player, world, changes: [] };
			return {
				player,
				world: { ...world, commune: { ...commune, successorClaim: next } },
				changes: [{ kind: 'successorClaim', delta: next - commune.successorClaim }]
			};
		}
		case 'steerCrisis': {
			const steered = steerCrisis(world.crises, effect.turns, effect.anger);
			if (steered.turns === 0 && steered.anger === 0) return { player, world, changes: [] };
			return {
				player,
				world: { ...world, crises: steered.crises },
				changes: [{ kind: 'crisis', turns: steered.turns, anger: steered.anger }]
			};
		}
		case 'addSupport': {
			const value = player.supports[effect.group] ?? 0;
			// Plafond de l'origine (B-13) : un soutien déjà au-dessus ne baisse pas pour autant.
			const cap = Math.max(value, supportCap(effect.group, player.origin, content));
			const next = clamp(value + effect.value, GAUGE_MIN, Math.min(GAUGE_MAX, cap));
			if (next === value) return { player, world, changes: [] };
			return {
				player: withPopularity(
					{ ...player, supports: { ...player.supports, [effect.group]: next } },
					content
				),
				world,
				changes: [{ kind: 'support', groupId: effect.group, delta: next - value }]
			};
		}
		case 'addMediaRelation': {
			const mediaId =
				effect.media === 'target'
					? target
					: resolveMediaRef(effect.media, player.territory.regionId, content);
			const media = mediaId === null ? undefined : world.media[mediaId];
			if (mediaId === null || !media) throw new Error(`Média inconnu : ${String(mediaId)}`);
			const next = clamp(media.relation + effect.value, MEDIA_RELATION_MIN, MEDIA_RELATION_MAX);
			if (next === media.relation) return { player, world, changes: [] };
			return {
				player,
				world: { ...world, media: { ...world.media, [mediaId]: { ...media, relation: next } } },
				changes: [{ kind: 'mediaRelation', mediaId, delta: next - media.relation }]
			};
		}
		case 'giveInterview': {
			const media = target === null ? undefined : world.media[target];
			if (target === null || !media) throw new Error(`Média inconnu : ${String(target)}`);
			return {
				player,
				world: { ...world, media: { ...world.media, [target]: { ...media, interviewTurn: turn } } },
				changes: [{ kind: 'interview', mediaId: target }]
			};
		}
		default: {
			const unknown: never = effect;
			throw new Error(`Effet politique inconnu : ${JSON.stringify(unknown)}`);
		}
	}
}
