/**
 * Monde politique autonome (GDD §8, ARCHITECTURE.md §4.2 et §8.3 bis) — P2-01.
 *
 * - `createWorld` : paysage initial fixe (partis, indicateurs du catalogue) et
 *   dirigeants tirés au sort, seule part variable d'une partie à l'autre.
 * - `resolveWorld` : évolution autonome à la frontière T/T+1, dans un ordre fixe :
 *   indicateurs (ordre du registre), forces des partis (ordre du catalogue), puis
 *   directions des partis (retraite d'office, puis renouvellement aléatoire).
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
import { ageAt, type Turn } from './calendar.ts';
import { generatePerson } from './characters.ts';
import { withPopularity } from './supports.ts';
import { supportCap } from './origins.ts';
import { resolveMediaRef } from './territory.ts';
import { createRng, nextFloat, nextInt, type RngState } from './random.ts';
import type {
	Character,
	LeaderChange,
	PartyState,
	PlayerState,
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
	let currentRng = rng;
	for (const partyId of content.partyIds) {
		const party = content.parties[partyId];
		if (!party) throw new Error(`Parti inconnu : ${partyId}`);
		const generated = newLeader(partyId, turn, characters, currentRng, content);
		characters[generated.character.id] = generated.character;
		currentRng = generated.rng;
		parties[partyId] = { strength: party.baseStrength, leaderId: generated.character.id };
	}
	// Président de la République (P3-35) : élu du premier parti d'opposition, d'où
	// une cohabitation possible dès le départ.
	const presidentParty =
		[...content.partyIds]
			.filter((id) => id !== content.world.startingGoverningParty)
			.sort(
				(left, right) =>
					(content.parties[right]?.baseStrength ?? 0) - (content.parties[left]?.baseStrength ?? 0)
			)[0] ?? content.world.startingGoverningParty;
	// PRNG dérivé : le président ne décale aucun autre tirage de la partie.
	const president = newPresident(
		presidentParty,
		turn,
		characters,
		createRng(`${rng.seed}#president`),
		content
	);
	characters[president.character.id] = president.character;
	return {
		world: {
			indicators: { ...content.balance.world.startingIndicators },
			parties,
			governingPartyId: content.world.startingGoverningParty,
			president: {
				characterId: president.character.id,
				partyId: presidentParty,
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
		},
		characters,
		rng: currentRng
	};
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

/** Évolution autonome du monde à la frontière, `turn` étant le nouveau trimestre (T+1). */
export function resolveWorld(
	world: WorldState,
	characters: Readonly<Record<string, Character>>,
	turn: Turn,
	rng: RngState,
	content: Content,
	/** Parti dirigé par le joueur (P3-34) : sa direction n'est pas renouvelée par le monde. */
	ledByPlayer: string | null = null
): FrontierWorld {
	const balance = content.balance.world;
	let currentRng = rng;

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

	// 2. Forces : retour vers la référence, usure ou état de grâce du gouvernement.
	const mood =
		indicators.economy -
		balance.indicatorBaseline +
		(indicators.socialClimate - balance.indicatorBaseline);
	const parties: Record<string, PartyState> = { ...world.parties };
	const partyChanges: { partyId: string; delta: number }[] = [];
	for (const partyId of content.partyIds) {
		const party = parties[partyId];
		const definition = content.parties[partyId];
		if (!party || !definition) throw new Error(`Parti inconnu : ${partyId}`);
		const target =
			definition.baseStrength +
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
		if (next !== party.strength) partyChanges.push({ partyId, delta: next - party.strength });
	}

	// 3. Directions : décès (constaté par le vieillissement), retraite d'office,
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

	// 4. Présidentielle (P3-35), sans élection jouable en V1 : le sortant, en forme et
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
			const elected = newPresident(partyId, turn, updatedCharacters, currentRng, content);
			currentRng = elected.rng;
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

	return {
		world: { ...world, indicators, parties, president },
		characters: updatedCharacters,
		rng: currentRng,
		record: {
			indicators: indicatorChanges,
			parties: partyChanges,
			leaderChanges,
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
			| 'rallySupport';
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
		effect.op === 'rallySupport'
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
					// Militant du parti (P3-34), jusqu'au prochain congrès.
					partyCareer: {
						rank: 'member',
						rankSince: turn,
						nextCongressTurn: nextCongressAfter(turn, content),
						bid: null,
						retryTurn: null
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
					partyCareer: { ...player.partyCareer, bid: { posture: effect.posture, rallies } }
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
