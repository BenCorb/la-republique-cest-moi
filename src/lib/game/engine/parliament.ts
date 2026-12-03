/**
 * Parlement et Matignon (B-37, décisions du créateur du 3 décembre 2026 :
 * votes à enjeu, motion de censure, dissolution ; Matignon qui se joue).
 *
 * - Une majorité de 577 sièges, sans répartition par parti : sa cohésion (0 à
 *   100) fait les votes. Elle revient chaque trimestre vers une cible tirée de
 *   la stabilité et de l'avance du parti au pouvoir dans les intentions de vote ;
 *   un 49.3, un texte rejeté, une censure repoussée ou les cartes la déplacent.
 * - Un texte à enjeu tous les `billCycleTurns` trimestres, voté un trimestre
 *   après son dépôt : le député joueur reçoit une décision (voter, fronder,
 *   monnayer sa voix, faire de l'obstruction) ; le Premier ministre joueur peut
 *   l'engager au 49.3. Un gouvernement qui n'est pas celui du joueur passe au
 *   49.3 un texte perdu une fois sur deux, et une motion de censure suit.
 * - Motion de censure : après un 49.3, déposée par l'opposition quand la
 *   majorité se fissure, ou par le joueur. Votée, elle renverse le gouvernement
 *   (fonctions gouvernementales terminées, « renversé ») : le président dissout
 *   parfois, sinon un nouveau gouvernement est formé à la même frontière.
 * - Question de confiance (Premier ministre) : même risque, cohésion regagnée.
 * - Dissolution demandée par le Premier ministre : législatives anticipées ;
 *   s'il les gagne, il reste à Matignon.
 *
 * Tous les aléas dérivent de la graine (`hashSeed`), sans `GameState.rng` : les
 * autres tirages de la partie ne sont pas décalés.
 */
import type { BillDefinition, Content, ParliamentMove } from '../content/types.ts';
import type { Turn } from './calendar.ts';
import { activeMandates, applyCareerEffect, endMandates, type CareerParts } from './career.ts';
import { hashSeed } from './random.ts';
import type {
	BillVote,
	MandateInstance,
	MatignonRecord,
	ParliamentState,
	ParliamentVoteRecord,
	PlayerState,
	PoliticalChange,
	ScheduledEvent,
	WorldState
} from './state.ts';
import { applyPoliticalEffect } from './world.ts';
import { BILL_VARIABLE } from '../content/types.ts';

export const DEPUTY_MANDATE = 'mandate.deputy';
const PRIME_MINISTER = 'mandate.prime_minister';

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/** Parlement au début de la partie. */
export function startingParliament(turn: Turn, content: Content): ParliamentState | undefined {
	const rules = content.balance.parliament;
	if (content.world.bills.length === 0) return undefined;
	return {
		cohesion: rules.cohesion.start,
		nextBillTurn: Math.max(turn + 1, rules.firstBillTurn),
		bill: null,
		censure: null,
		confidenceTurn: null,
		nextConfidenceTurn: turn,
		dissolution: null,
		votes: [],
		usedBills: [],
		matignon: []
	};
}

/** Majorité absolue de l'Assemblée. */
export function majoritySeats(content: Content): number {
	return Math.floor(content.balance.parliament.seats / 2) + 1;
}

export function billDefinition(content: Content, billId: string): BillDefinition | undefined {
	return content.world.bills.find((bill) => bill.id === billId);
}

function holds(mandates: readonly MandateInstance[], mandateId: string): boolean {
	return activeMandates(mandates).some((mandate) => mandate.mandateId === mandateId);
}

/** Le joueur siège à l'Assemblée. */
export function isDeputy(mandates: readonly MandateInstance[]): boolean {
	return holds(mandates, DEPUTY_MANDATE);
}

/** Le joueur est à Matignon. */
export function isPrimeMinister(mandates: readonly MandateInstance[]): boolean {
	return holds(mandates, PRIME_MINISTER);
}

/** Le joueur appartient au parti qui gouverne : il siège dans la majorité. */
export function inMajority(player: Pick<PlayerState, 'partyId'>, world: WorldState): boolean {
	return player.partyId !== null && player.partyId === world.governingPartyId;
}

/** Un texte attend son vote et peut encore passer au 49.3. */
export function billOpen(parliament: ParliamentState | undefined, turn: Turn): boolean {
	const bill = parliament?.bill;
	return bill !== null && bill !== undefined && !bill.forced && bill.voteTurn >= turn;
}

/** Aucune motion de censure déposée ni annoncée. */
export function censureOpen(parliament: ParliamentState | undefined): boolean {
	return parliament !== undefined && parliament.censure === null && !parliament.bill?.forced;
}

/** La question de confiance peut être posée. */
export function confidenceOpen(parliament: ParliamentState | undefined, turn: Turn): boolean {
	return (
		parliament !== undefined &&
		parliament.confidenceTurn === null &&
		parliament.dissolution === null &&
		turn >= parliament.nextConfidenceTurn
	);
}

/** Aucune dissolution en cours. */
export function dissolutionOpen(parliament: ParliamentState | undefined): boolean {
	return parliament !== undefined && parliament.dissolution === null;
}

/** Voix entraînées par le joueur : la sienne, plus celles de ses fidèles. */
export function playerSwing(influence: number, content: Content): number {
	const rules = content.balance.parliament;
	return Math.min(
		rules.swingMax,
		1 + Math.floor(Math.max(0, influence) / rules.swingInfluenceDivisor)
	);
}

/** Aléa d'un scrutin, en voix, dérivé de la graine. */
function noise(seed: string, key: string, content: Content): number {
	const span = content.balance.parliament.voteNoise;
	return (hashSeed(`${seed}:parliament:${key}`) % (span * 2 + 1)) - span;
}

/** Voix attendues pour un texte, sans aléa (prévision affichée au Premier ministre). */
export function expectedBillVotes(
	cohesion: number,
	bill: Pick<BillDefinition, 'divisive'>,
	content: Content
): number {
	const rules = content.balance.parliament;
	return (
		majoritySeats(content) +
		(cohesion - rules.billPivot) * rules.billVotesPerPoint -
		bill.divisive * rules.divisiveVotes
	);
}

/** Voix attendues pour la censure, sans aléa ni défense. */
export function expectedCensureVotes(cohesion: number, content: Content): number {
	const rules = content.balance.parliament;
	return majoritySeats(content) - (cohesion - rules.censurePivot) * rules.censureVotesPerPoint;
}

/** Cohésion bornée, et sa variation. */
export function addCohesion(
	parliament: ParliamentState,
	value: number,
	content: Content
): { parliament: ParliamentState; delta: number } {
	const { min, max } = content.balance.parliament.cohesion;
	const next = clamp(parliament.cohesion + value, min, max);
	return { parliament: { ...parliament, cohesion: next }, delta: next - parliament.cohesion };
}

/**
 * Geste du joueur (choix d'une décision ou carte) : vote sur le texte ou la
 * censure, défense du Premier ministre, 49.3, confiance, dissolution, motion.
 * Sans objet (pas de texte, pas de motion), le geste ne change rien.
 */
export function applyParliamentMove(
	parliament: ParliamentState,
	move: ParliamentMove,
	turn: Turn,
	content: Content
): ParliamentState | null {
	const bill = parliament.bill;
	const censure = parliament.censure;
	switch (move) {
		case 'for':
		case 'against':
		case 'abstain':
			return bill ? { ...parliament, bill: { ...bill, playerVote: move } } : null;
		case 'obstruct':
			// L'obstruction recule le vote d'un trimestre, une fois ; on vote ensuite contre.
			return bill
				? {
						...parliament,
						bill: {
							...bill,
							playerVote: 'against',
							obstructed: true,
							voteTurn: bill.obstructed ? bill.voteTurn : bill.voteTurn + 1
						}
					}
				: null;
		case 'censure':
		case 'spare':
			return censure ? { ...parliament, censure: { ...censure, playerVote: move } } : null;
		case 'combat':
		case 'concessions':
		case 'threaten':
			return censure ? { ...parliament, censure: { ...censure, defense: move } } : null;
		case 'force':
			// 49.3 : le texte passe à la fin du trimestre, la censure est votée dans la foulée.
			return bill && !bill.forced
				? { ...parliament, bill: { ...bill, forced: true, voteTurn: turn } }
				: null;
		case 'confidence':
			return parliament.confidenceTurn === null
				? {
						...parliament,
						confidenceTurn: turn,
						nextConfidenceTurn: turn + content.balance.parliament.confidenceCooldownTurns
					}
				: null;
		case 'dissolve':
			return parliament.dissolution === null
				? { ...parliament, dissolution: { turn, byPlayer: true } }
				: null;
		case 'file':
			return censure === null
				? {
						...parliament,
						censure: { turn: turn + 1, cause: 'player', playerVote: 'censure', defense: null }
					}
				: null;
	}
}

/** Prochain texte à inscrire : pioche sans remise dérivée de la graine. */
function drawBill(
	parliament: ParliamentState,
	seed: string,
	turn: Turn,
	content: Content
): { billId: string; used: readonly string[] } {
	const all = content.world.bills.map((bill) => bill.id);
	const pool = all.filter((id) => !parliament.usedBills.includes(id));
	const candidates = pool.length > 0 ? pool : all;
	const billId = candidates[hashSeed(`${seed}:parliament:bill:${turn}`) % candidates.length]!;
	return { billId, used: pool.length > 0 ? [...parliament.usedBills, billId] : [billId] };
}

/** Avance du parti au pouvoir sur le premier opposant, en points d'intentions de vote. */
function governingLead(world: WorldState): number {
	const poll = world.polls[world.polls.length - 1];
	if (!poll) return 0;
	const own = poll.shares[world.governingPartyId] ?? 0;
	const best = Math.max(
		0,
		...Object.entries(poll.shares)
			.filter(([partyId]) => partyId !== world.governingPartyId)
			.map(([, share]) => share)
	);
	return own - best;
}

/** Cible de la cohésion : stabilité du pays et avance du parti au pouvoir. */
export function cohesionTarget(world: WorldState, content: Content): number {
	const rules = content.balance.parliament.cohesion;
	return clamp(
		Math.round(
			50 +
				((world.indicators.stability - 50) * rules.stabilityPercent) / 100 +
				(governingLead(world) * rules.leadPercent) / 100
		),
		rules.min,
		rules.max
	);
}

/**
 * Législatives anticipées après une dissolution ; sans effet si l'échéance
 * régulière tombe plus tôt (elle tient lieu de dissolution).
 */
function callLegislative(
	career: CareerParts,
	player: PlayerState,
	turn: Turn,
	content: Content
): { career: CareerParts; changes: readonly PoliticalChange[] } {
	const legislative = content.electionIds.find(
		(id) => content.elections[id]?.decidesGovernment === true
	);
	if (!legislative) return { career, changes: [] };
	const outcome = applyCareerEffect(
		{
			op: 'callEarlyElection',
			election: legislative,
			delayTurns: content.balance.parliament.dissolveDelayTurns
		},
		career,
		turn,
		null,
		content,
		player
	);
	return { career: outcome.parts, changes: outcome.changes };
}

export interface ParliamentInput {
	readonly world: WorldState;
	readonly player: PlayerState;
	readonly career: CareerParts;
	readonly influence: number;
	/** Législatives tenues à cette frontière. */
	readonly legislative: boolean;
	readonly turn: Turn;
	readonly seed: string;
}

export interface ParliamentOutcome {
	readonly world: WorldState;
	readonly career: CareerParts;
	readonly changes: readonly PoliticalChange[];
	/** Gouvernement renversé sans dissolution : un nouveau gouvernement est formé. */
	readonly formation: boolean;
	/** Le Premier ministre renversé ne revient pas dans le gouvernement suivant. */
	readonly excludePlayer: boolean;
	/** Dissolution demandée par le Premier ministre et gagnée : il reste à Matignon. */
	readonly keepPrimeMinister: boolean;
}

/**
 * Frontière du trimestre `turn` (après les scrutins) : législatives, cohésion,
 * question de confiance, vote du texte, censure, nouvelles inscriptions.
 */
export function resolveParliament(input: ParliamentInput, content: Content): ParliamentOutcome {
	const start = input.world.parliament;
	const none: ParliamentOutcome = {
		world: input.world,
		career: input.career,
		changes: [],
		formation: false,
		excludePlayer: false,
		keepPrimeMinister: false
	};
	if (!start) return none;
	const rules = content.balance.parliament;
	const { player, turn, seed } = input;
	const majority = majoritySeats(content);
	let world = input.world;
	let career = input.career;
	let parliament: ParliamentState = start;
	const changes: PoliticalChange[] = [];
	let formation = false;
	let excludePlayer = false;
	let keepPrimeMinister = false;
	const pm = isPrimeMinister(career.mandates);
	const deputy = isDeputy(career.mandates) && !pm;
	const side = inMajority(player, world) ? 'majority' : 'opposition';
	const swing = playerSwing(input.influence, content);

	const political = (effect: Parameters<typeof applyPoliticalEffect>[0]): void => {
		const outcome = applyPoliticalEffect(effect, player, world, turn, null, content);
		world = outcome.world;
		changes.push(...outcome.changes);
	};
	const cohesion = (value: number): void => {
		const moved = addCohesion(parliament, value, content);
		parliament = moved.parliament;
		if (moved.delta !== 0) changes.push({ kind: 'cohesion', delta: moved.delta });
	};
	const record = (vote: ParliamentVoteRecord): void => {
		parliament = { ...parliament, votes: [...parliament.votes, vote].slice(-rules.historySize) };
		changes.push({ kind: 'parliamentVote', vote });
	};
	const matignon = (update: (entry: MatignonRecord) => MatignonRecord): void => {
		const last = parliament.matignon[parliament.matignon.length - 1];
		if (!pm || !last || last.until !== null) return;
		parliament = { ...parliament, matignon: [...parliament.matignon.slice(0, -1), update(last)] };
	};

	// 0. Législatives : une nouvelle Assemblée, une majorité neuve.
	if (input.legislative) {
		keepPrimeMinister =
			parliament.dissolution?.byPlayer === true && pm && inMajority(player, world);
		parliament = {
			...parliament,
			cohesion: rules.cohesion.formation,
			bill: null,
			censure: null,
			confidenceTurn: null,
			dissolution: null,
			nextBillTurn: Math.max(parliament.nextBillTurn, turn + 2)
		};
		world = { ...world, parliament };
		return { world, career, changes, formation, excludePlayer, keepPrimeMinister };
	}
	// Dissolution demandée ce trimestre par le Premier ministre : législatives anticipées.
	if (parliament.dissolution?.byPlayer && parliament.dissolution.turn === turn) {
		parliament = { ...parliament, bill: null, censure: null, confidenceTurn: null };
		const called = callLegislative(career, player, turn, content);
		career = called.career;
		changes.push(...called.changes);
	}
	// Dissolution en cours : l'Assemblée ne siège plus jusqu'aux législatives.
	if (parliament.dissolution) {
		world = { ...world, parliament };
		return { world, career, changes, formation, excludePlayer, keepPrimeMinister };
	}

	// 1. Cohésion : retour vers sa cible.
	const target = cohesionTarget(world, content);
	cohesion(Math.round(((target - parliament.cohesion) * rules.cohesion.pullPercent) / 100));

	let fell: 'censure' | 'confidence' | null = null;

	// 2. Question de confiance posée ce trimestre.
	if (parliament.confidenceTurn !== null && parliament.confidenceTurn <= turn) {
		const votes =
			majority +
			(parliament.cohesion - rules.billPivot) * rules.billVotesPerPoint +
			noise(seed, `confidence:${turn}`, content);
		const passed = votes >= majority;
		parliament = { ...parliament, confidenceTurn: null };
		record({
			turn,
			kind: 'confidence',
			billId: null,
			passed,
			votes,
			playerVote: null,
			decisive: false
		});
		if (passed) {
			cohesion(rules.cohesion.confidenceWon);
			political({ op: 'addIndicator', indicator: 'stability', value: 3 });
			matignon((entry) => ({ ...entry, confidenceWon: entry.confidenceWon + 1 }));
		} else {
			fell = 'confidence';
		}
	}

	// 3. Vote du texte, ou 49.3.
	const bill = parliament.bill;
	let censureNow = false;
	if (fell === null && bill && bill.voteTurn <= turn) {
		const definition = billDefinition(content, bill.billId);
		let passed = true;
		let kind: ParliamentVoteRecord['kind'] = 'forced';
		let votes = 0;
		let decisive = false;
		const playerVote: BillVote | null = deputy ? bill.playerVote : null;
		if (!bill.forced) {
			let delta = 0;
			if (playerVote === 'for' && side === 'opposition') delta = swing;
			if (playerVote === 'against' && side === 'majority') delta = -swing;
			if (playerVote === 'abstain' && side === 'majority') delta = -1;
			const base =
				expectedBillVotes(parliament.cohesion, definition ?? { divisive: 0 }, content) +
				noise(seed, `bill:${turn}:${bill.billId}`, content);
			votes = base + delta;
			passed = votes >= majority;
			decisive = delta !== 0 && passed !== base >= majority;
			kind = passed ? 'bill' : 'rejected';
			if (!passed && !pm) {
				// Texte perdu : un gouvernement qui n'est pas celui du joueur passe parfois en force.
				const roll = hashSeed(`${seed}:parliament:npc-force:${turn}`) % 100;
				if (roll < rules.npcForcePercent) {
					record({
						turn,
						kind: 'rejected',
						billId: bill.billId,
						passed: false,
						votes,
						playerVote,
						decisive
					});
					kind = 'forced';
					passed = true;
					votes = 0;
					decisive = false;
					parliament = {
						...parliament,
						censure: parliament.censure ?? {
							turn: turn + 1,
							cause: 'forced',
							playerVote: null,
							defense: null
						}
					};
					changes.push({ kind: 'censureFiled', cause: 'forced', turn: turn + 1 });
				}
			}
		} else {
			// 49.3 du Premier ministre joueur : la censure est votée dans la foulée.
			censureNow = pm;
			if (!pm) {
				parliament = {
					...parliament,
					censure: parliament.censure ?? {
						turn: turn + 1,
						cause: 'forced',
						playerVote: null,
						defense: null
					}
				};
				changes.push({ kind: 'censureFiled', cause: 'forced', turn: turn + 1 });
			}
		}
		record({
			turn,
			kind,
			billId: bill.billId,
			passed,
			votes,
			playerVote: kind === 'forced' ? null : playerVote,
			decisive
		});
		parliament = { ...parliament, bill: null, nextBillTurn: turn + rules.billCycleTurns };
		if (passed) {
			const adopted = definition?.adopted ?? {};
			for (const indicator of ['economy', 'socialClimate', 'stability'] as const) {
				const value = adopted[indicator] ?? 0;
				if (value !== 0) political({ op: 'addIndicator', indicator, value });
			}
			if (kind === 'forced') cohesion(rules.cohesion.forced);
			matignon((entry) => ({
				...entry,
				adopted: entry.adopted + 1,
				forced: entry.forced + (kind === 'forced' ? 1 : 0)
			}));
		} else {
			cohesion(rules.cohesion.rejectedBill);
			political({ op: 'addIndicator', indicator: 'stability', value: rules.rejectedStability });
			political({ op: 'addPartyStrength', party: world.governingPartyId, value: -1 });
		}
		if (censureNow) {
			parliament = {
				...parliament,
				censure: { turn, cause: 'forced', playerVote: null, defense: null }
			};
			changes.push({ kind: 'censureFiled', cause: 'forced', turn });
		}
	}

	// 4. Motion de censure votée ce trimestre.
	const censure = parliament.censure;
	if (fell === null && censure && censure.turn <= turn) {
		let delta = 0;
		const vote = deputy ? censure.playerVote : null;
		if (vote === 'censure' && side === 'majority') delta = swing;
		if (vote === 'spare' && side === 'opposition') delta = -swing;
		const defense = pm && censure.defense ? rules.defenseVotes[censure.defense] : 0;
		const base =
			expectedCensureVotes(parliament.cohesion, content) -
			defense +
			noise(seed, `censure:${turn}`, content);
		const votes = base + delta;
		const passed = votes >= majority;
		record({
			turn,
			kind: 'censure',
			billId: null,
			passed,
			votes,
			playerVote: vote,
			decisive: delta !== 0 && passed !== base >= majority
		});
		parliament = { ...parliament, censure: null };
		if (passed) {
			fell = 'censure';
		} else {
			cohesion(rules.cohesion.survivedCensure);
			matignon((entry) => ({ ...entry, censuresSurvived: entry.censuresSurvived + 1 }));
		}
	}

	// 5. Chute du gouvernement : fonctions terminées, puis dissolution ou nouveau gouvernement.
	if (fell !== null) {
		const threatened = fell === 'censure' && censure?.defense === 'threaten';
		const ended = endMandates(
			career.mandates,
			(mandate) => content.mandates[mandate.mandateId]?.endsWithGovernment === true,
			'censured',
			turn
		);
		career = { ...career, mandates: ended.mandates };
		changes.push(...ended.changes);
		excludePlayer = pm;
		political({ op: 'addIndicator', indicator: 'stability', value: rules.fallStability });
		const chance = threatened ? rules.threatDissolvePercent : rules.dissolvePercent;
		const dissolved = hashSeed(`${seed}:parliament:dissolve:${turn}`) % 100 < chance;
		parliament = {
			...parliament,
			cohesion: rules.cohesion.afterFall,
			bill: null,
			censure: null,
			confidenceTurn: null,
			nextBillTurn: Math.max(parliament.nextBillTurn, turn + 2)
		};
		let called = false;
		if (dissolved) {
			const outcome = callLegislative(career, player, turn, content);
			called = outcome.changes.length > 0;
			career = outcome.career;
			changes.push(...outcome.changes);
			if (called) parliament = { ...parliament, dissolution: { turn, byPlayer: false } };
		}
		formation = !called;
		changes.push({ kind: 'governmentFell', reason: fell, dissolved: called });
	}

	// 6. L'opposition dépose une motion quand la majorité se fissure.
	if (
		fell === null &&
		parliament.censure === null &&
		parliament.cohesion < rules.censureFilingCohesion &&
		hashSeed(`${seed}:parliament:filing:${turn}`) % 100 < rules.censureFilingPercent
	) {
		parliament = {
			...parliament,
			censure: { turn: turn + 1, cause: 'opposition', playerVote: null, defense: null }
		};
		changes.push({ kind: 'censureFiled', cause: 'opposition', turn: turn + 1 });
	}

	// 7. Nouveau texte inscrit pour le trimestre suivant.
	if (parliament.bill === null && turn + 1 >= parliament.nextBillTurn) {
		const drawn = drawBill(parliament, seed, turn, content);
		const voteTurn = turn + 1 + rules.voteLeadTurns;
		parliament = {
			...parliament,
			usedBills: drawn.used,
			bill: {
				billId: drawn.billId,
				tabledTurn: turn + 1,
				voteTurn,
				forced: false,
				obstructed: false,
				playerVote: null
			}
		};
		changes.push({ kind: 'billTabled', billId: drawn.billId, voteTurn });
	}

	world = { ...world, parliament };
	return { world, career, changes, formation, excludePlayer, keepPrimeMinister };
}

/**
 * Passages à Matignon (B-37) : ouvre la fiche d'un Premier ministre nommé,
 * la clôt quand il quitte Matignon (`left` : la passation se joue au trimestre suivant).
 */
export function syncMatignon(
	world: WorldState,
	mandates: readonly MandateInstance[],
	turn: Turn
): { world: WorldState; left: boolean } {
	const parliament = world.parliament;
	if (!parliament) return { world, left: false };
	const office = activeMandates(mandates).find((mandate) => mandate.mandateId === PRIME_MINISTER);
	const last = parliament.matignon[parliament.matignon.length - 1];
	if (office && (!last || last.until !== null)) {
		const entry: MatignonRecord = {
			since: office.startTurn,
			until: null,
			adopted: 0,
			forced: 0,
			censuresSurvived: 0,
			confidenceWon: 0,
			end: null
		};
		return {
			world: { ...world, parliament: { ...parliament, matignon: [...parliament.matignon, entry] } },
			left: false
		};
	}
	if (!office && last && last.until === null) {
		const ended = [...mandates]
			.reverse()
			.find((mandate) => mandate.mandateId === PRIME_MINISTER && mandate.status === 'ended');
		const closed: MatignonRecord = {
			...last,
			until: ended?.endTurn ?? turn,
			end: ended?.endReason ?? null
		};
		return {
			world: {
				...world,
				parliament: { ...parliament, matignon: [...parliament.matignon.slice(0, -1), closed] }
			},
			left: true
		};
	}
	return { world, left: false };
}

/**
 * Décisions du Parlement au début du trimestre `turn` (B-37) : vote du texte et
 * de la censure (député), défense du Premier ministre, passation après Matignon.
 */
export function parliamentEvents(
	player: PlayerState,
	mandates: readonly MandateInstance[],
	world: WorldState,
	turn: Turn,
	leftMatignon: boolean,
	content: Content
): ScheduledEvent[] {
	const parliament = world.parliament;
	if (!parliament) return [];
	const events = content.balance.parliament.events;
	const scheduled: ScheduledEvent[] = [];
	const add = (eventId: string, actors: Record<string, string> = {}): void => {
		if (content.events[eventId]) {
			scheduled.push({ eventId, dueTurn: turn, sourceInstanceId: `parliament:${turn}`, actors });
		}
	};
	// Le Premier ministre ne vote pas : il se défend (son siège de député attend).
	const pm = isPrimeMinister(mandates);
	const deputy = isDeputy(mandates) && !pm;
	const majority = inMajority(player, world);
	const bill = parliament.bill;
	if (
		deputy &&
		bill &&
		!bill.forced &&
		bill.voteTurn === turn &&
		bill.playerVote === null &&
		!parliament.dissolution
	) {
		add(majority ? events.billMajority : events.billOpposition, { [BILL_VARIABLE]: bill.billId });
	}
	const censure = parliament.censure;
	if (censure && censure.turn === turn && censure.cause !== 'player') {
		if (deputy && censure.playerVote === null) {
			add(majority ? events.censureMajority : events.censureOpposition);
		} else if (pm && censure.defense === null) {
			add(events.censureDefense);
		}
	}
	if (leftMatignon) add(events.afterMatignon);
	return scheduled;
}
