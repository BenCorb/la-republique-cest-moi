/**
 * Déménagement (B-35, M9, décisions du créateur du 3 décembre 2026).
 *
 * - Aux municipales seulement : le maire d'une commune vise, dans l'année qui
 *   précède le scrutin et jusqu'à la clôture des candidatures, une ville de
 *   l'échelon suivant (`relocation.ladder`) : une grande ville de sa région,
 *   puis un arrondissement de Paris, puis l'Hôtel de Ville. Pas d'étape brûlée.
 * - Deux ou trois villes proposées (une seule pour l'Hôtel de Ville), chacune
 *   avec sa couleur politique et son maire sortant, tirées sur des PRNG dérivés
 *   de la graine : la fiche et le moteur voient les mêmes.
 * - Le joueur vit dès lors dans la nouvelle commune : la municipale s'y joue,
 *   le rival local change. Ses mandats de l'ancienne ville courent jusqu'au
 *   scrutin, où ils s'arrêtent comme tous les mandats municipaux ; perdre dans
 *   la nouvelle ville, c'est n'avoir plus de mandat local. Les mandats
 *   nationaux courent jusqu'à leur terme.
 * - Prix du parachuté : la moitié des militants reste sur place ; au premier
 *   scrutin du nouveau territoire (municipale, puis législatives si la
 *   circonscription change), pas de prime de sortant, popularité comptée en
 *   partie et « il ne connaît pas la ville » (points retirés à la tête).
 * - Dauphin : le premier adjoint laissé dans l'ancienne ville ; adoubé, il
 *   brigue la mairie au même scrutin. Élu, il devient un allié ; battu, il
 *   vous en veut.
 *
 * Fonctions pures, sans avancer `GameState.rng`.
 */
import type { Content, RelocationRules } from '../content/types.ts';
import { TURNS_PER_YEAR, type Turn } from './calendar.ts';
import { addRelation, generatePerson, meet } from './characters.ts';
import { createCommune, drawStandDown, localShares, type CommuneState } from './commune.ts';
import { createRng, nextInt, type RngState } from './random.ts';
import { compatible, generateTownName, type TerritoryState } from './territory.ts';
import type {
	Ballot,
	Campaign,
	Character,
	MandateInstance,
	MoveRecord,
	PlayerState,
	PoliticalChange,
	Relationship,
	WorldState
} from './state.ts';

const MUNICIPAL = 'election.municipal';
const MAYOR = 'mandate.mayor';

/** Ville proposée au déménagement : territoire, commune (couleur, maire) et son maire. */
export interface RelocationOffer {
	/** Identifiant de la cible (`city.N`), stable pour une même municipale. */
	readonly offerId: string;
	readonly territory: TerritoryState;
	readonly commune: CommuneState;
	/** Maire sortant de la ville, à ajouter aux personnages si elle est choisie. */
	readonly mayor: Character;
	/** Parachuté (faux pour l'Hôtel de Ville depuis un arrondissement). */
	readonly parachute: boolean;
}

/** Éléments de l'état lus pour savoir si l'on peut déménager. */
export interface RelocationContext {
	readonly turn: Turn;
	readonly player: Pick<PlayerState, 'territory' | 'moves'>;
	readonly mandates: readonly MandateInstance[];
	readonly campaigns: readonly Campaign[];
	readonly ballots: readonly Ballot[];
}

export function relocationRules(content: Content): RelocationRules | null {
	return content.territory.relocation ?? null;
}

/** Taille de l'échelon suivant, ou `null` au sommet (Paris). */
export function nextSizeId(sizeId: string, content: Content): string | null {
	const rules = relocationRules(content);
	if (!rules) return null;
	const index = rules.ladder.indexOf(sizeId);
	return rules.ladder[index + 1] ?? null;
}

/**
 * Municipale dont la fenêtre de déménagement est ouverte : de l'ouverture de
 * la campagne (`alertLeadTurns` avant le scrutin) à la clôture des candidatures.
 */
export function relocationBallot(
	ballots: readonly Ballot[],
	turn: Turn,
	content: Content
): Ballot | null {
	const lead = content.balance.elections.alertLeadTurns;
	return (
		ballots.find(
			(ballot) =>
				ballot.electionId === MUNICIPAL &&
				ballot.status === 'scheduled' &&
				ballot.turn - lead <= turn &&
				turn <= ballot.filingClosesTurn
		) ?? null
	);
}

/** Prochaine municipale programmée (pour annoncer la fenêtre), sinon `null`. */
export function nextMunicipal(ballots: readonly Ballot[]): Ballot | null {
	return (
		ballots
			.filter((ballot) => ballot.electionId === MUNICIPAL && ballot.status === 'scheduled')
			.sort((a, b) => a.turn - b.turn)[0] ?? null
	);
}

function isMayor(mandates: readonly MandateInstance[]): boolean {
	return mandates.some((mandate) => mandate.status === 'active' && mandate.mandateId === MAYOR);
}

/** Raison pour laquelle le joueur ne peut pas viser une autre ville, ou `null`. */
export function relocationIssue(context: RelocationContext, content: Content): string | null {
	if (!relocationRules(content)) return 'Le déménagement n’existe pas dans cette partie.';
	if (nextSizeId(context.player.territory.homeTown.sizeId, content) === null) {
		return 'Vous êtes au sommet : l’Hôtel de Ville de Paris.';
	}
	if (!isMayor(context.mandates)) {
		return 'Il faut d’abord être maire : on ne brûle pas les étapes.';
	}
	const ballot = relocationBallot(context.ballots, context.turn, content);
	if (!ballot) return 'On ne change de ville qu’aux municipales, dans l’année qui les précède.';
	if (context.player.moves.some((move) => move.ballotTurn === ballot.turn)) {
		return 'Vous avez déjà changé de ville pour ces municipales.';
	}
	return null;
}

/** Tire `count` éléments distincts d'une liste (ordre du tirage). */
function drawDistinct<T>(
	items: readonly T[],
	count: number,
	rng: RngState
): { items: T[]; rng: RngState } {
	const pool = [...items];
	const chosen: T[] = [];
	let current = rng;
	while (chosen.length < count && pool.length > 0) {
		const draw = nextInt(current, 0, pool.length - 1);
		current = draw.rng;
		chosen.push(pool.splice(draw.value, 1)[0]!);
	}
	return { items: chosen, rng: current };
}

/** Traits d'une grande ville ou de Paris : deux, compatibles, hors traits exclus. */
function drawTraits(
	sizeId: string,
	rng: RngState,
	content: Content
): { traitIds: string[]; rng: RngState } {
	const rules = relocationRules(content)!;
	const traits = content.territory.traits.filter(
		(trait) => !rules.excludedTraits.includes(trait.id)
	);
	const chosen: (typeof traits)[number][] = [];
	let current = rng;
	while (chosen.length < 2) {
		const options = traits.filter((trait) => compatible(trait, sizeId, chosen));
		if (options.length === 0) break;
		const draw = nextInt(current, 0, options.length - 1);
		current = draw.rng;
		chosen.push(options[draw.value]!);
	}
	return {
		traitIds: traits.filter((trait) => chosen.includes(trait)).map((trait) => trait.id),
		rng: current
	};
}

/** Nom d'un arrondissement de Paris : « Paris 1er », « Paris 15e ». */
export function districtName(number: number): string {
	return `Paris ${number}${number === 1 ? 'er' : 'e'}`;
}

/** Territoires candidats de l'échelon suivant, sans couleur ni maire. */
function candidateTerritories(
	from: TerritoryState,
	sizeId: string,
	seed: string,
	ballotTurn: Turn,
	content: Content
): TerritoryState[] {
	const rules = relocationRules(content)!;
	let rng = createRng(`${seed}#demenagement#${ballotTurn}`);
	const count = nextInt(rng, rules.offers.min, rules.offers.max);
	rng = count.rng;
	if (sizeId === rules.paris.districtSize) {
		const numbers = Array.from({ length: rules.paris.districts }, (_, index) => index + 1);
		const drawn = drawDistinct(numbers, count.value, rng);
		rng = drawn.rng;
		return drawn.items.map((number) => {
			const traits = drawTraits(sizeId, rng, content);
			rng = traits.rng;
			return {
				regionId: rules.paris.regionId,
				departmentCode: rules.paris.departmentCode,
				homeTown: { name: districtName(number), sizeId, traitIds: traits.traitIds }
			};
		});
	}
	if (sizeId === rules.ladder[rules.ladder.length - 1]) {
		// Hôtel de Ville : une seule ville, Paris.
		const traits = drawTraits(sizeId, rng, content);
		return [
			{
				regionId: rules.paris.regionId,
				departmentCode: rules.paris.departmentCode,
				homeTown: { name: 'Paris', sizeId, traitIds: traits.traitIds }
			}
		];
	}
	// Grande ville de la région : un département de la région, un nom de ville.
	const region = content.regions[from.regionId];
	if (!region) return [];
	const departments = region.departments.filter((entry) => entry.startable);
	const names = new Set<string>([from.homeTown.name]);
	const territories: TerritoryState[] = [];
	for (let attempt = 0; territories.length < count.value && attempt < count.value * 6; attempt++) {
		const department = nextInt(rng, 0, Math.max(0, departments.length - 1));
		rng = department.rng;
		const name = generateTownName(region, content.territory.toponymy, rng, rules.cityPatterns);
		rng = name.rng;
		if (names.has(name.name)) continue;
		names.add(name.name);
		const traits = drawTraits(sizeId, rng, content);
		rng = traits.rng;
		territories.push({
			regionId: from.regionId,
			departmentCode: departments[department.value]?.code ?? from.departmentCode,
			homeTown: { name: name.name, sizeId, traitIds: traits.traitIds }
		});
	}
	return territories;
}

/**
 * Villes proposées pour la municipale ouverte : territoire, couleur et maire
 * sortant (qui se représente ou non), tirés sur des PRNG dérivés. Chaque maire
 * est généré à partir des mêmes personnages : seul celui de la ville choisie
 * entre dans la partie. Vide quand le joueur ne peut pas déménager.
 */
export function relocationOffers(
	context: RelocationContext & {
		readonly seed: string;
		readonly world: Pick<WorldState, 'parties'>;
		readonly characters: Readonly<Record<string, Character>>;
	},
	content: Content
): RelocationOffer[] {
	if (relocationIssue(context, content) !== null) return [];
	const ballot = relocationBallot(context.ballots, context.turn, content)!;
	const from = context.player.territory;
	const sizeId = nextSizeId(from.homeTown.sizeId, content)!;
	const rules = relocationRules(content)!;
	const parachute = sizeId !== rules.ladder[rules.ladder.length - 1];
	return candidateTerritories(from, sizeId, context.seed, ballot.turn, content).flatMap(
		(territory, index) => {
			const offerId = `city.${index + 1}`;
			const key = `${context.seed}#ville#${ballot.turn}#${offerId}`;
			const created = createCommune(
				context.seed,
				territory,
				context.world,
				context.characters,
				context.turn,
				content,
				key
			);
			if (!created || created.commune.mayorId === null) return [];
			const mayor = created.characters[created.commune.mayorId]!;
			const standsDown = drawStandDown(
				created.commune,
				created.characters,
				ballot.turn,
				`${key}#maire`,
				content
			);
			return [
				{
					offerId,
					territory,
					commune: { ...created.commune, mayorStandsDown: standsDown },
					mayor,
					parachute
				}
			];
		}
	);
}

/** Parties de l'état touchées par un déménagement ou un adoubement. */
export interface RelocationParts {
	readonly player: PlayerState;
	readonly world: WorldState;
	readonly characters: Readonly<Record<string, Character>>;
	readonly relationships: Readonly<Record<string, Relationship>>;
}

/**
 * Déménage le joueur dans la ville choisie (`target`) : territoire et commune
 * remplacés, maire sortant et dauphin ajoutés aux personnages, militants
 * laissés sur place s'il est parachuté. Sans effet si la cible n'est plus
 * proposée.
 */
export function moveTown(
	parts: RelocationParts,
	career: Omit<RelocationContext, 'turn' | 'player'>,
	target: string | null,
	turn: Turn,
	seed: string,
	content: Content
): { parts: RelocationParts; campaigns: readonly Campaign[]; changes: PoliticalChange[] } {
	const rules = relocationRules(content);
	const offers = relocationOffers(
		{
			...career,
			turn,
			player: parts.player,
			seed,
			world: parts.world,
			characters: parts.characters
		},
		content
	);
	const offer = offers.find((entry) => entry.offerId === target);
	const ballot = relocationBallot(career.ballots, turn, content);
	if (!rules || !offer || !ballot) return { parts, campaigns: career.campaigns, changes: [] };
	let characters: Readonly<Record<string, Character>> = {
		...parts.characters,
		[offer.mayor.id]: offer.mayor
	};
	let relationships = meet(parts.relationships, offer.mayor.id, turn).relationships;
	// Le premier adjoint de l'ancienne ville, du parti du joueur : le dauphin possible.
	const dauphin = generatePerson(
		{
			tags: ['politician', 'dauphin'],
			epithet: null,
			renewal: null,
			partyId: parts.player.partyId,
			minAge: rules.dauphin.age.min,
			maxAge: rules.dauphin.age.max,
			successorOf: null
		},
		turn,
		characters,
		createRng(`${seed}#dauphin#${ballot.turn}`),
		content
	);
	characters = { ...characters, [dauphin.character.id]: dauphin.character };
	relationships = meet(relationships, dauphin.character.id, turn).relationships;
	const national = content.partyIds.map((partyId) => ({
		partyId,
		percent: Math.max(0, parts.world.parties[partyId]?.strength ?? 0)
	}));
	const fromPartyPercent =
		parts.player.partyId === null
			? 0
			: (localShares(national, parts.world.commune).find(
					(share) => share.partyId === parts.player.partyId
				)?.percent ?? 0);
	const from = parts.player.territory;
	const move: MoveRecord = {
		turn,
		ballotTurn: ballot.turn,
		from,
		to: offer.territory,
		parachute: offer.parachute,
		dauphinId: dauphin.character.id,
		dauphinAnointed: false,
		dauphinOutcome: null,
		fromPartyPercent
	};
	const activists = offer.parachute
		? Math.round((parts.player.activists * rules.activistsKeptPercent) / 100)
		: parts.player.activists;
	return {
		parts: {
			player: {
				...parts.player,
				territory: offer.territory,
				activists,
				moves: [...parts.player.moves, move]
			},
			world: { ...parts.world, commune: offer.commune },
			characters,
			relationships
		},
		campaigns: career.campaigns.map((campaign) =>
			campaign.status === 'running' && campaign.ballotId === ballot.ballotId
				? carriedCampaign(campaign, offer.parachute, rules)
				: campaign
		),
		changes: [
			{
				kind: 'moved',
				from: from.homeTown.name,
				to: offer.territory.homeTown.name,
				sizeId: offer.territory.homeTown.sizeId,
				parachute: offer.parachute
			}
		]
	};
}

/**
 * Candidature déjà déposée pour ces municipales : elle suit le joueur dans sa
 * nouvelle ville (le choix remplace la candidature d'ici), avec ses
 * promesses ; l'adversaire est désigné à la frontière, et le parachuté laisse
 * sur place la part locale de sa préparation.
 */
function carriedCampaign(campaign: Campaign, parachute: boolean, rules: RelocationRules): Campaign {
	return {
		...campaign,
		opponentId: null,
		preparation: parachute
			? Math.round((campaign.preparation * rules.activistsKeptPercent) / 100)
			: campaign.preparation
	};
}

/** Déménagement en cours dont le dauphin peut encore être adoubé, sinon `null`. */
export function pendingMove(
	player: Pick<PlayerState, 'moves'>,
	turn: Turn
): (MoveRecord & { readonly dauphinId: string }) | null {
	const move = player.moves[player.moves.length - 1];
	if (!move || move.dauphinId === null || move.ballotTurn < turn) return null;
	return move as MoveRecord & { readonly dauphinId: string };
}

/** Raison pour laquelle on ne peut pas adouber de dauphin, ou `null`. */
export function anointIssue(
	player: Pick<PlayerState, 'moves'>,
	characters: Readonly<Record<string, Character>>,
	turn: Turn
): string | null {
	const move = pendingMove(player, turn);
	if (!move) return 'Il faut avoir quitté sa ville pour une autre, avant les municipales.';
	if (move.dauphinAnointed) return 'Votre dauphin est déjà adoubé.';
	if (characters[move.dauphinId]?.status !== 'active') return 'Votre premier adjoint s’est retiré.';
	return null;
}

/** Adoube le premier adjoint de l'ancienne ville : il y brigue la mairie avec votre appui. */
export function anointDauphin(
	parts: RelocationParts,
	turn: Turn,
	content: Content
): { parts: RelocationParts; changes: PoliticalChange[] } {
	const rules = relocationRules(content);
	const move = pendingMove(parts.player, turn);
	if (!rules || !move || anointIssue(parts.player, parts.characters, turn) !== null) {
		return { parts, changes: [] };
	}
	const dauphin = parts.characters[move.dauphinId]!;
	const relation = addRelation(
		parts.relationships,
		dauphin,
		rules.dauphin.anointRelation,
		`Vous lui avez passé le flambeau de ${move.from.homeTown.name}.`,
		turn,
		content
	);
	const moves = parts.player.moves.map((entry) =>
		entry === move ? { ...entry, dauphinAnointed: true } : entry
	);
	return {
		parts: {
			...parts,
			player: { ...parts.player, moves },
			relationships: relation.relationships
		},
		changes: [
			{
				kind: 'dauphin',
				characterId: dauphin.id,
				town: move.from.homeTown.name,
				outcome: 'anointed'
			}
		]
	};
}

/** Chance d'élection du dauphin adoubé, en % (interne). */
export function dauphinChance(
	move: Pick<MoveRecord, 'fromPartyPercent'>,
	popularity: number,
	content: Content
): number {
	const rules = relocationRules(content)?.dauphin;
	if (!rules) return 0;
	const raw =
		rules.baseChance +
		(move.fromPartyPercent * rules.localPercent) / 100 +
		(popularity * rules.popularityPercent) / 100;
	return Math.round(Math.min(rules.chance.max, Math.max(rules.chance.min, raw)));
}

/**
 * Municipale tenue au trimestre `turn` : le dauphin adoubé l'emporte ou non
 * dans l'ancienne ville (tirage dérivé de la graine). Élu, il devient un
 * allié et un relais ; battu, il vous en veut.
 */
export function settleDauphin(
	parts: Pick<RelocationParts, 'player' | 'characters' | 'relationships'>,
	turn: Turn,
	seed: string,
	content: Content
): {
	player: PlayerState;
	relationships: Readonly<Record<string, Relationship>>;
	influence: number;
	changes: PoliticalChange[];
} {
	const rules = relocationRules(content);
	const move = parts.player.moves.find((entry) => entry.ballotTurn === turn);
	const unchanged = {
		player: parts.player,
		relationships: parts.relationships,
		influence: 0,
		changes: []
	};
	if (!rules || !move || !move.dauphinAnointed || move.dauphinOutcome !== null) return unchanged;
	const dauphin = move.dauphinId ? parts.characters[move.dauphinId] : undefined;
	if (!dauphin || dauphin.status !== 'active') return unchanged;
	const chance = dauphinChance(move, parts.player.popularity, content);
	const draw = nextInt(createRng(`${seed}#dauphin#scrutin#${turn}`), 1, 100);
	const elected = draw.value <= chance;
	const town = move.from.homeTown.name;
	const relation = addRelation(
		parts.relationships,
		dauphin,
		elected ? rules.dauphin.electedRelation : rules.dauphin.beatenRelation,
		elected
			? `Maire de ${town} grâce à votre adoubement : il vous doit tout, pour l’instant.`
			: `Battu à ${town} : votre parrainage ne lui a pas suffi.`,
		turn,
		content
	);
	return {
		player: {
			...parts.player,
			moves: parts.player.moves.map((entry) =>
				entry === move ? { ...entry, dauphinOutcome: elected ? 'elected' : 'beaten' } : entry
			)
		},
		relationships: relation.relationships,
		influence: elected ? rules.dauphin.electedInfluence : 0,
		changes: [
			{ kind: 'dauphin', characterId: dauphin.id, town, outcome: elected ? 'elected' : 'beaten' }
		]
	};
}

/**
 * Le joueur est-il parachuté pour cette candidature ? Il a déménagé depuis
 * le précédent scrutin du même type (ou après sa déclaration, la candidature
 * l'ayant suivi), et le territoire du scrutin a changé :
 * la commune aux municipales, la circonscription aux scrutins nationaux, la
 * région aux régionales.
 */
export function parachutedFor(
	player: Pick<PlayerState, 'moves'>,
	campaign: Pick<Campaign, 'electionId' | 'declaredTurn'>,
	content: Content
): boolean {
	const definition = content.elections[campaign.electionId];
	if (!definition) return false;
	const since = campaign.declaredTurn - definition.cycleTurns + TURNS_PER_YEAR;
	const until = campaign.declaredTurn + definition.cycleTurns - TURNS_PER_YEAR;
	return player.moves.some((move) => {
		if (!move.parachute || move.turn < since || move.turn > until) return false;
		switch (definition.scope) {
			case 'local':
				return true;
			case 'regional':
				return move.from.regionId !== move.to.regionId;
			case 'national':
				return move.from.departmentCode !== move.to.departmentCode;
		}
	});
}
