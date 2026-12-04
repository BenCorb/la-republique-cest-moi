/**
 * Couleur politique de la commune et accès à la mairie (B-32, paquets N1 et N8
 * du 3 décembre 2026).
 *
 * - Couleur : tirée à la création sur un PRNG dérivé (`seed#commune`), autour
 *   du rapport de forces national : bastion d'un parti, ville tenue, percée du
 *   Front du Non, commune disputée. Le poids local de chaque parti est gardé en
 *   % de sa part nationale (`leanings`) : la commune suit les vagues nationales
 *   sans perdre sa couleur.
 * - Maire sortant : un personnage nommé, du parti de la couleur ; dernières
 *   municipales (1995) reconstituées pour la fiche. Après chaque municipale, la
 *   tête de la liste victorieuse devient maire (le joueur, l'adversaire nommé, le
 *   maire sortant réélu, ou un nouveau venu du parti vainqueur).
 * - Succession en cours de mandat : le maire peut partir (retraite, Sénat,
 *   décès) ; le conseil élit alors le membre de la majorité le mieux placé :
 *   le joueur (rang sur la liste, appareil, relation avec le maire, carte « Se
 *   poser en successeur ») ou le premier adjoint, au score tiré à chaque mandat.
 *
 * Fonctions pures : tirages sur des PRNG dérivés de la seed, qui ne décalent
 * aucun autre tirage de la partie.
 */
import type { CommuneColourDefinition, CommuneRules, Content } from '../content/types.ts';
import { generatePerson } from './characters.ts';
import { createRng, nextInt, type RngState } from './random.ts';
import type { TerritoryState } from './territory.ts';
import { ageAt, type Turn } from './calendar.ts';
import type { BallotReport, BallotShare, Character, WorldState } from './state.ts';

/** Part d'une liste aux dernières municipales, en % (`null` : divers sans étiquette). */
export interface LocalShare {
	readonly partyId: string | null;
	readonly percent: number;
}

/** Commune du joueur : couleur, maire sortant, dernières municipales, succession. */
export interface CommuneState {
	/** Couleur politique (`commune_colour.*`). */
	readonly colourId: string;
	/** Parti de la couleur (bastion, ville tenue, percée), `null` pour une commune disputée. */
	readonly colourPartyId: string | null;
	/** Poids local de chaque parti, en % de sa part nationale (100 : comme au national). */
	readonly leanings: Readonly<Record<string, number>>;
	/** Maire en place : personnage, `null` quand c'est le joueur. */
	readonly mayorId: string | null;
	/** Étiquette du maire, `null` sans étiquette. */
	readonly mayorPartyId: string | null;
	/** Trimestre d'arrivée du maire (négatif avant 2000). */
	readonly mayorSince: Turn;
	/**
	 * Trimestre depuis lequel l'étiquette du maire tient la mairie (playtest
	 * 0.3.0) : un successeur du même parti ne le remet pas à zéro.
	 */
	readonly partySince: Turn;
	/** Dernières municipales : trimestre et parts du premier tour, la plus forte d'abord. */
	readonly lastElection: { readonly turn: Turn; readonly shares: readonly LocalShare[] };
	/** Poids gagné par les cartes « Se poser en successeur » pendant ce mandat. */
	readonly successorClaim: number;
	/** Score du premier adjoint, rival du joueur pour la succession, tiré à chaque mandat. */
	readonly rivalClaim: number;
	/**
	 * Le maire ne se représente pas à la prochaine municipale (annoncé à
	 * l'ouverture de la campagne) : la tête de la liste de son parti est libre.
	 */
	readonly mayorStandsDown: boolean;
}

/** Parts nationales des partis (forces normalisées), en %, non arrondies. */
function nationalPercents(
	world: Pick<WorldState, 'parties'>,
	content: Content
): Map<string, number> {
	const total = content.partyIds.reduce((sum, id) => sum + (world.parties[id]?.strength ?? 0), 0);
	return new Map(
		content.partyIds.map((id) => [
			id,
			total > 0 ? ((world.parties[id]?.strength ?? 0) * 100) / total : 0
		])
	);
}

/**
 * Grands partis : part nationale (forces normalisées) d'au moins
 * `bigPartyMinPercent`. Un grand parti ne confie pas sa liste municipale à un
 * inconnu ; le statut est figé à l'ouverture de la campagne (`Ballot.bigParties`).
 */
export function bigPartyIds(world: Pick<WorldState, 'parties'>, content: Content): string[] {
	const min = content.balance.elections.contests.local.bigPartyMinPercent;
	const national = nationalPercents(world, content);
	return content.partyIds.filter((id) => Math.round(national.get(id) ?? 0) >= min);
}

/** Répartit 100 points entre des poids positifs (plus forts restes, ordre stable). */
function toPercents(entries: readonly { partyId: string; weight: number }[]): BallotShare[] {
	const total = entries.reduce((sum, entry) => sum + Math.max(0, entry.weight), 0);
	if (total <= 0) return entries.map((entry) => ({ partyId: entry.partyId, percent: 0 }));
	const raw = entries.map((entry, index) => {
		const exact = (Math.max(0, entry.weight) * 100) / total;
		return { partyId: entry.partyId, floor: Math.floor(exact), rest: exact % 1, index };
	});
	let missing = 100 - raw.reduce((sum, entry) => sum + entry.floor, 0);
	const bonus = new Set<number>();
	for (const entry of [...raw].sort((a, b) => b.rest - a.rest || a.index - b.index)) {
		if (missing <= 0) break;
		bonus.add(entry.index);
		missing -= 1;
	}
	return raw
		.map((entry) => ({
			partyId: entry.partyId,
			percent: entry.floor + (bonus.has(entry.index) ? 1 : 0),
			index: entry.index
		}))
		.sort((a, b) => b.percent - a.percent || a.index - b.index)
		.map(({ partyId, percent }) => ({ partyId, percent }));
}

/**
 * Parts locales d'un scrutin municipal : parts nationales du scrutin pondérées
 * par le poids local de chaque parti, puis ramenées à 100. Sans commune, les
 * parts nationales.
 */
export function localShares(
	shares: readonly BallotShare[],
	commune: Pick<CommuneState, 'leanings'> | null | undefined
): BallotShare[] {
	if (!commune) return [...shares];
	return toPercents(
		shares.map((share) => ({
			partyId: share.partyId,
			weight: share.percent * ((commune.leanings[share.partyId] ?? 100) / 100)
		}))
	);
}

function weightedPick<T>(
	items: readonly T[],
	weight: (item: T) => number,
	rng: RngState
): { item: T | null; rng: RngState } {
	const total = items.reduce((sum, item) => sum + Math.max(0, weight(item)), 0);
	if (items.length === 0 || total <= 0) return { item: null, rng };
	const draw = nextInt(rng, 1, Math.max(1, Math.round(total)));
	let cumulative = 0;
	for (const item of items) {
		cumulative += Math.max(0, weight(item));
		if (draw.value <= cumulative) return { item, rng: draw.rng };
	}
	return { item: items[items.length - 1]!, rng: draw.rng };
}

/** Couleurs possibles pour cette taille de commune. */
function coloursFor(rules: CommuneRules, sizeId: string): CommuneColourDefinition[] {
	return rules.colours.filter(
		(colour) => colour.sizes === undefined || colour.sizes.includes(sizeId)
	);
}

/**
 * Commune de départ : couleur, poids local des partis, maire sortant et
 * dernières municipales, tirés sur un PRNG dérivé (`seed#commune`). `null`
 * quand le catalogue ne décrit pas de couleurs.
 */
export function createCommune(
	seed: string,
	territory: TerritoryState,
	world: Pick<WorldState, 'parties'>,
	characters: Readonly<Record<string, Character>>,
	turn: Turn,
	content: Content,
	/** Clé du PRNG dérivé : la commune de départ, ou une ville visée (B-35). */
	key = `${seed}#commune`
): { commune: CommuneState; characters: Readonly<Record<string, Character>> } | null {
	const rules = content.territory.commune;
	if (!rules || rules.colours.length === 0) return null;
	let rng = createRng(key);
	const national = nationalPercents(world, content);
	const traits = content.territory.traits.filter((trait) =>
		territory.homeTown.traitIds.includes(trait.id)
	);
	// Poids bruts : part nationale, penchants des traits de la commune, écart aléatoire.
	const raw = new Map<string, number>();
	for (const partyId of content.partyIds) {
		const lean = traits.reduce(
			(sum, trait) =>
				sum + (trait.leanings?.find((entry) => entry.party === partyId)?.percent ?? 0),
			0
		);
		const noise = nextInt(rng, -rules.noisePercent, rules.noisePercent);
		rng = noise.rng;
		raw.set(partyId, ((national.get(partyId) ?? 0) * Math.max(10, 100 + lean + noise.value)) / 100);
	}
	// Couleur, puis parti de la couleur, tiré au poids local.
	const colourDraw = weightedPick(
		coloursFor(rules, territory.homeTown.sizeId),
		(colour) => colour.weight,
		rng
	);
	rng = colourDraw.rng;
	const colour = colourDraw.item ?? rules.colours[0]!;
	const partyDraw = weightedPick(
		colour.parties.filter((id) => raw.has(id)),
		(id) => Math.round((raw.get(id) ?? 0) * 10),
		rng
	);
	rng = partyDraw.rng;
	const colourPartyId = partyDraw.item;
	if (colourPartyId !== null && colour.localShare !== null) {
		const target = nextInt(rng, colour.localShare.min, colour.localShare.max);
		rng = target.rng;
		const others = [...raw.entries()]
			.filter(([id]) => id !== colourPartyId)
			.reduce((sum, [, value]) => sum + value, 0);
		raw.set(colourPartyId, (others * target.value) / (100 - target.value));
	}
	const total = [...raw.values()].reduce((sum, value) => sum + value, 0);
	const leanings: Record<string, number> = {};
	for (const partyId of content.partyIds) {
		const local = total > 0 ? ((raw.get(partyId) ?? 0) * 100) / total : 0;
		const base = national.get(partyId) ?? 0;
		leanings[partyId] = base > 0 ? Math.max(10, Math.round((local * 100) / base)) : 100;
	}
	const ranked = [...content.partyIds].sort(
		(left, right) => (raw.get(right) ?? 0) - (raw.get(left) ?? 0) || left.localeCompare(right)
	);
	// Maire sortant : du parti de la couleur, sinon du premier parti local (hors cordon
	// quand la couleur est une percée : le Front du Non pèse, mais ne tient pas la mairie).
	const mayorPartyId =
		colour.mayorFromParty && colourPartyId !== null
			? colourPartyId
			: (ranked.find((id) => id !== colourPartyId && content.parties[id]?.cordon !== true) ??
				ranked[0]!);
	const tenure = nextInt(rng, colour.tenureYears.min, colour.tenureYears.max);
	rng = tenure.rng;
	const mayor = generatePerson(
		{
			tags: ['politician', 'mayor'],
			epithet: null,
			renewal: null,
			partyId: mayorPartyId,
			minAge: rules.mayorAge.min,
			maxAge: rules.mayorAge.max,
			successorOf: null
		},
		turn,
		characters,
		rng,
		content
	);
	rng = mayor.rng;
	const rival = nextInt(rng, rules.succession.rival.min, rules.succession.rival.max);
	// Dernières municipales (avant la partie) : premier tour reconstitué, liste du maire en tête.
	const municipal = content.elections['election.municipal'];
	const lastTurn = municipal ? municipal.firstTurn - municipal.cycleTurns : turn - 20;
	const sinceTurn = Math.min(lastTurn, turn - tenure.value * 4);
	const listed = ranked.slice(0, 5);
	const independent =
		content.territory.sizes.find((size) => size.id === territory.homeTown.sizeId)
			?.independentListWeight ?? 0;
	const weights = [
		...listed.map((id) => ({ partyId: id, weight: raw.get(id) ?? 0 })),
		...(independent > 0 ? [{ partyId: null, weight: independent }] : [])
	];
	const mayorEntry = weights.find((entry) => entry.partyId === mayorPartyId);
	const best = Math.max(...weights.map((entry) => entry.weight));
	if (mayorEntry && mayorEntry.weight < best) mayorEntry.weight = best * 1.1;
	const shares = toPercents(
		weights.map((entry, index) => ({ partyId: entry.partyId ?? `#${index}`, weight: entry.weight }))
	).map((share) => ({
		partyId: share.partyId.startsWith('#') ? null : share.partyId,
		percent: share.percent
	}));
	return {
		commune: {
			colourId: colour.id,
			colourPartyId,
			leanings,
			mayorId: mayor.character.id,
			mayorPartyId,
			mayorSince: sinceTurn,
			partySince: sinceTurn,
			lastElection: { turn: lastTurn, shares },
			successorClaim: 0,
			rivalClaim: rival.value,
			mayorStandsDown: false
		},
		characters: { ...characters, [mayor.character.id]: mayor.character }
	};
}

/**
 * Le maire se représente-t-il ? Tiré à l'ouverture de la campagne d'une
 * municipale sur un PRNG dérivé (`seed#mandat#tour`) : il raccroche d'office
 * à partir de `standDownAge`, sinon avec une chance de `standDownPercent`.
 */
export function drawStandDown(
	commune: CommuneState,
	characters: Readonly<Record<string, Character>>,
	ballotTurn: Turn,
	seed: string,
	content: Content
): boolean {
	const rules = content.territory.commune;
	const mayor = activeMayor(commune, characters);
	if (!rules || !mayor) return false;
	if (ageAt(mayor.birthTurn, ballotTurn) >= rules.standDownAge) return true;
	const draw = nextInt(createRng(`${seed}#mandat#${ballotTurn}`), 1, 100);
	return draw.value <= rules.standDownPercent;
}

/** Maire sortant candidat à sa succession (actif et qui se représente), sinon `null`. */
export function runningMayor(
	commune: Pick<CommuneState, 'mayorId' | 'mayorStandsDown'> | null | undefined,
	characters: Readonly<Record<string, Character>>
): Character | null {
	return commune?.mayorStandsDown ? null : activeMayor(commune, characters);
}

/** Maire sortant actif (personnage), sinon `null` (fauteuil du joueur ou vacant). */
export function activeMayor(
	commune: Pick<CommuneState, 'mayorId'> | null | undefined,
	characters: Readonly<Record<string, Character>>
): Character | null {
	if (!commune?.mayorId) return null;
	const mayor = characters[commune.mayorId];
	return mayor && mayor.status === 'active' ? mayor : null;
}

/**
 * Après une municipale : la tête de la liste victorieuse prend la mairie. Le
 * joueur s'il la conduit ; sinon la tête nommée de la liste (adversaire ou maire
 * sortant) ; sinon un nouveau venu du parti vainqueur. Les parts du premier tour
 * deviennent les dernières municipales ; la succession repart de zéro.
 */
export function afterMunicipal(
	commune: CommuneState,
	report: BallotReport,
	playerMayor: boolean,
	characters: Readonly<Record<string, Character>>,
	turn: Turn,
	seed: string,
	content: Content
): { commune: CommuneState; characters: Readonly<Record<string, Character>> } {
	const rules = content.territory.commune;
	let rng = createRng(`${seed}#maire#${turn}`);
	const winner = report.contestants.find((entry) => entry.contestantId === report.winnerId) ?? null;
	const shares: LocalShare[] = [...report.contestants]
		.sort((a, b) => b.firstRound - a.firstRound)
		.map((entry) => ({ partyId: entry.partyId, percent: Math.round(entry.firstRound / 10) }));
	const rival = rules
		? nextInt(rng, rules.succession.rival.min, rules.succession.rival.max)
		: { value: commune.rivalClaim, rng };
	rng = rival.rng;
	const base: CommuneState = {
		...commune,
		lastElection: { turn, shares },
		successorClaim: 0,
		rivalClaim: rival.value,
		mayorStandsDown: false
	};
	if (playerMayor || !winner) {
		const partyId = winner?.partyId ?? null;
		return {
			commune: playerMayor
				? {
						...base,
						mayorId: null,
						mayorPartyId: partyId,
						mayorSince: turn,
						partySince: heldSince(commune, partyId, turn)
					}
				: base,
			characters
		};
	}
	const named = winner.leaderId ? characters[winner.leaderId] : undefined;
	// Le maire qui ne se représentait pas cède la place, sans quitter la vie publique.
	const incumbent = runningMayor(commune, characters);
	if (named && named.status === 'active') {
		const same = named.id === commune.mayorId;
		return {
			commune: {
				...base,
				mayorId: named.id,
				mayorPartyId: named.partyId,
				mayorSince: same ? commune.mayorSince : turn,
				partySince: heldSince(commune, named.partyId, turn)
			},
			characters
		};
	}
	if (incumbent && incumbent.partyId === winner.partyId) {
		return { commune: base, characters };
	}
	const generated = generatePerson(
		{
			tags: ['politician', 'mayor'],
			epithet: null,
			renewal: null,
			partyId: winner.partyId,
			minAge: rules?.mayorAge.min ?? 45,
			maxAge: rules?.mayorAge.max ?? 60,
			successorOf: null
		},
		turn,
		characters,
		rng,
		content
	);
	return {
		commune: {
			...base,
			mayorId: generated.character.id,
			mayorPartyId: winner.partyId,
			mayorSince: turn,
			partySince: heldSince(commune, winner.partyId, turn)
		},
		characters: { ...characters, [generated.character.id]: generated.character }
	};
}

/** Depuis quand l'étiquette `partyId` tient la mairie, si elle la garde ; sinon `turn`. */
export function heldSince(
	commune: Pick<CommuneState, 'mayorPartyId' | 'partySince'>,
	partyId: string | null,
	turn: Turn
): Turn {
	return partyId !== null && partyId === commune.mayorPartyId ? commune.partySince : turn;
}

/** Raison d'un départ du maire en cours de mandat. */
export type MayorDeparture = 'retired' | 'senate' | 'dead';

/** Score du joueur pour la succession : rang sur la liste, appareil, relation, cartes jouées. */
export function successionScore(
	rank: number,
	seats: number,
	apparatus: number,
	mayorAttitude: number,
	claim: number,
	content: Content
): number {
	const rules = content.territory.commune?.succession;
	if (!rules) return 0;
	const span = Math.max(1, seats - 2);
	const placed = Math.max(0, Math.min(1, (seats - rank) / span));
	return Math.round(
		rules.rankPoints * placed +
			(apparatus * rules.apparatusPercent) / 100 +
			(mayorAttitude * rules.relationPercent) / 100 +
			claim
	);
}

/**
 * Départ du maire en cours de mandat ce trimestre ? Tirage sur un PRNG dérivé
 * (`seed#succession#tour`), hors des trimestres proches d'une municipale, ou
 * départ déjà constaté (personnage retiré ou décédé).
 */
export function mayorDeparture(
	commune: CommuneState,
	characters: Readonly<Record<string, Character>>,
	turn: Turn,
	nextMunicipalTurn: Turn | null,
	seed: string,
	content: Content
): MayorDeparture | null {
	const rules = content.territory.commune;
	if (!rules || commune.mayorId === null) return null;
	const mayor = characters[commune.mayorId];
	if (!mayor) return null;
	// Municipale tenue ce trimestre : le scrutin désigne le maire, pas le conseil (un
	// successeur élu maintenant verrait son mandat finir avant d'avoir commencé).
	if (nextMunicipalTurn !== null && nextMunicipalTurn <= turn) return null;
	if (mayor.status !== 'active') return mayor.status === 'dead' ? 'dead' : 'retired';
	const quiet = rules.departureQuietTurns;
	if (turn - commune.mayorSince < quiet) return null;
	if (nextMunicipalTurn !== null && nextMunicipalTurn - turn <= quiet) return null;
	let rng = createRng(`${seed}#succession#${turn}`);
	const draw = nextInt(rng, 1, 1000);
	rng = draw.rng;
	if (draw.value > rules.departurePerMille) return null;
	const reason = nextInt(rng, 1, 3);
	return reason.value === 1 ? 'dead' : reason.value === 2 ? 'senate' : 'retired';
}
