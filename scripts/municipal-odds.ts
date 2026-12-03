/**
 * Banc de mesure de l'accès au conseil municipal et à la mairie (B-32) : pour
 * chaque profil, des mondes de départ seedés jouent les municipales de 2001 avec
 * les fonctions du moteur (déclaration, investiture, échéances, second tour),
 * et l'on compte les sièges et les mairies obtenus.
 *
 * Usage : npm run municipal:odds -- [mondes par profil] [profils séparés par des virgules]
 * Exemple : npm run municipal:odds -- 300 colistier-big,head-small
 */
import { loadContentFromFiles } from '../src/lib/game/content/load-node.ts';
import {
	applyCareerEffect,
	createGame,
	mergeOffers,
	pendingRunoff,
	refusedInvestiture,
	resolveDeadlines,
	resolveRunoff,
	type CareerParts,
	type GameState
} from '../src/lib/game/engine/index.ts';
import { canMerge, contestRules } from '../src/lib/game/engine/ballots.ts';
import { decideInvestiture } from '../src/lib/game/engine/career.ts';
import type { Content } from '../src/lib/game/content/types.ts';

interface Profile {
	readonly name: string;
	readonly label: string;
	/** `big` : premier grand parti du monde ; `small` : petit parti tiré ; `null` : sans parti. */
	readonly party: 'big' | 'small' | null;
	readonly role: 'head' | 'colistier';
	readonly popularity: number;
	readonly apparatus: number;
	readonly influence: number;
	readonly preparation: number;
	/** Conseiller municipal sortant (dans la majorité). */
	readonly incumbent: boolean;
}

const PROFILES: readonly Profile[] = [
	{
		name: 'colistier-big',
		label: 'Débutant colistier, grand parti',
		party: 'big',
		role: 'colistier',
		popularity: 20,
		apparatus: 20,
		influence: 15,
		preparation: 15,
		incumbent: false
	},
	{
		name: 'colistier-small',
		label: 'Débutant colistier, petit parti',
		party: 'small',
		role: 'colistier',
		popularity: 20,
		apparatus: 20,
		influence: 15,
		preparation: 15,
		incumbent: false
	},
	{
		name: 'head-small',
		label: 'Débutant tête de liste, petit parti',
		party: 'small',
		role: 'head',
		popularity: 20,
		apparatus: 20,
		influence: 15,
		preparation: 15,
		incumbent: false
	},
	{
		name: 'head-none',
		label: 'Débutant tête de liste, sans étiquette',
		party: null,
		role: 'head',
		popularity: 20,
		apparatus: 0,
		influence: 15,
		preparation: 15,
		incumbent: false
	},
	{
		name: 'head-big',
		label: 'Débutant tête de liste, grand parti',
		party: 'big',
		role: 'head',
		popularity: 20,
		apparatus: 20,
		influence: 15,
		preparation: 15,
		incumbent: false
	},
	{
		name: 'incumbent-big',
		label: 'Conseiller sortant bien préparé, grand parti',
		party: 'big',
		role: 'head',
		popularity: 40,
		apparatus: 40,
		influence: 40,
		preparation: 30,
		incumbent: true
	},
	{
		name: 'incumbent-small',
		label: 'Conseiller sortant bien préparé, petit parti',
		party: 'small',
		role: 'head',
		popularity: 40,
		apparatus: 40,
		influence: 40,
		preparation: 30,
		incumbent: true
	}
];

const SMALL = ['party.udf', 'party.pcf', 'party.lvd'];

function careerOf(state: GameState): CareerParts {
	return {
		mandates: state.mandates,
		ballots: state.ballots,
		campaigns: state.campaigns,
		institutions: state.institutions,
		promises: state.promises,
		investitures: state.investitures,
		appointment: state.appointment
	};
}

function withCareer(state: GameState, career: CareerParts): GameState {
	return { ...state, ...career };
}

function partyFor(profile: Profile, state: GameState, index: number): string | null {
	if (profile.party === null) return null;
	if (profile.party === 'small') return SMALL[index % SMALL.length]!;
	return ['party.ps', 'party.rpr'].sort(
		(left, right) =>
			(state.world.parties[right]?.strength ?? 0) - (state.world.parties[left]?.strength ?? 0)
	)[index % 2]!;
}

/** Joue les municipales de 2001 d'un monde : siège obtenu, mairie obtenue. */
function play(
	profile: Profile,
	index: number,
	content: Content
): { seat: boolean; mayor: boolean } {
	const regions = content.territory.regions.map((region) => region.id);
	let state = createGame(
		{ seed: `odds-${profile.name}-${index}`, region: regions[index % regions.length]! },
		content
	);
	const partyId = partyFor(profile, state, index);
	state = {
		...state,
		player: {
			...state.player,
			partyId,
			popularity: profile.popularity,
			activists: profile.incumbent ? 15 : 5,
			supports: { ...state.player.supports, 'support.apparatus': profile.apparatus }
		},
		resources: { ...state.resources, influence: profile.influence }
	};
	const ballot = state.ballots.find(
		(entry) => entry.electionId === 'election.municipal' && entry.status === 'scheduled'
	)!;
	if (profile.incumbent) {
		// Sortant : un siège de la majorité, exercé depuis le précédent scrutin.
		state = {
			...state,
			mandates: [
				{
					instanceId: 'term.0',
					mandateId: 'mandate.municipal_councillor',
					startTurn: -20,
					access: 'election',
					status: 'active',
					endTurn: null,
					endReason: null,
					side: 'majority',
					portfolio: null
				}
			]
		};
	}
	const declared = applyCareerEffect(
		{ op: 'declareCandidacy', ...(profile.role === 'colistier' ? { role: 'colistier' } : {}) },
		careerOf(state),
		0,
		ballot.ballotId,
		content,
		state.player,
		state.world,
		state.resources.influence
	);
	state = withCareer(state, declared.parts);
	for (let turn = 0; turn <= ballot.turn; turn += 1) {
		// Préparation atteinte au jour du scrutin (la préparation passive en plus).
		if (turn === ballot.turn) {
			state = {
				...state,
				campaigns: state.campaigns.map((campaign) =>
					campaign.status === 'running'
						? { ...campaign, preparation: profile.preparation }
						: campaign
				)
			};
		}
		const result = resolveDeadlines(
			{
				world: state.world,
				player: state.player,
				resources: state.resources,
				characters: state.characters,
				relationships: state.relationships,
				career: careerOf(state)
			},
			turn,
			state.rng,
			content
		);
		state = {
			...withCareer(state, result.career),
			world: result.world,
			player: result.player,
			resources: result.resources,
			characters: result.characters,
			relationships: result.relationships,
			rng: result.rng
		};
		if (refusedInvestiture(state)) {
			// Refus de la tête : la place sur la liste du parti.
			const decided = decideInvestiture(careerOf(state), 'join', turn + 1, content, {
				player: state.player,
				world: state.world,
				influence: state.resources.influence
			});
			state = withCareer(state, decided.parts);
		}
	}
	if (process.env.ODDS_DEBUG && state.investitures.some((entry) => entry.status !== 'granted')) {
		console.log(
			`${profile.name} ${index} refus ${state.investitures.map((entry) => entry.reasons.join('|')).join(';')}`
		);
	}
	const pending = pendingRunoff(state);
	if (pending) {
		const rules = contestRules(
			content.elections[pending.campaign.electionId]!,
			state.player.territory,
			content
		);
		const own = pending.report.contestants.find((contestant) => contestant.player);
		let decision: 'maintain' | 'merge' | 'withdraw' =
			own?.status === 'qualified' ? 'maintain' : 'withdraw';
		let partnerId: string | null = null;
		if (canMerge(pending.report, rules)) {
			const offer = mergeOffers(
				pending.report,
				{
					playerPartyId: state.player.partyId,
					world: state.world,
					relationships: state.relationships
				},
				content
			)
				.filter((entry) => entry.issue === null)
				.sort((left, right) => right.chancePercent - left.chancePercent)[0];
			if (offer && (decision !== 'maintain' || own!.firstRound < 150)) {
				decision = 'merge';
				partnerId = offer.contestantId;
			}
		}
		const settled = resolveRunoff(
			{
				player: state.player,
				resources: state.resources,
				career: careerOf(state),
				characters: state.characters,
				relationships: state.relationships
			},
			decision,
			pending.campaign.campaignId,
			ballot.turn + 1,
			state.rng,
			content,
			{ partnerId, world: state.world }
		);
		state = { ...withCareer(state, settled.parts.career), rng: settled.rng };
	}
	if (process.env.ODDS_DEBUG) {
		const report = state.ballots.find((entry) => entry.ballotId === ballot.ballotId)?.report;
		const own = report?.contestants.find((contestant) => contestant.player);
		const runoff = state.history.length;
		void runoff;
		console.log(
			`${profile.name} ${index} colour=${state.world.commune?.colourId}:${state.world.commune?.colourPartyId} party=${partyId} lean=${partyId ? state.world.commune?.leanings[partyId] : '-'} first=${own ? Math.round(own.firstRound / 10) : '-'} status=${own?.status ?? '-'} rank=${report?.playerRank ?? '-'} elected=${report?.playerElected}`
		);
	}
	const active = (mandateId: string): boolean =>
		state.mandates.some(
			(mandate) =>
				mandate.mandateId === mandateId && mandate.status === 'active' && mandate.startTurn > 0
		);
	return { seat: active('mandate.municipal_councillor'), mayor: active('mandate.mayor') };
}

const content = loadContentFromFiles();
const args = process.argv.slice(2);
const worlds = Number(args[0] ?? 200);
const only = args[1] ? new Set(args[1].split(',')) : null;
for (const profile of PROFILES) {
	if (only && !only.has(profile.name)) continue;
	let seats = 0;
	let mayors = 0;
	for (let index = 0; index < worlds; index += 1) {
		const result = play(profile, index, content);
		if (result.seat) seats += 1;
		if (result.mayor) mayors += 1;
	}
	const percent = (value: number): string => `${Math.round((value * 100) / worlds)} %`;
	console.log(
		`${profile.label.padEnd(48)} siège ${percent(seats).padStart(5)}  mairie ${percent(mayors).padStart(5)}`
	);
}
