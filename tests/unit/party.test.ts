import { describe, expect, it } from 'vitest';
import type { Content } from '../../src/lib/game/content/types.ts';
import {
	applyPoliticalEffect,
	congressAppraisal,
	congressEvents,
	congressQuiet,
	createGame,
	createRng,
	majorityCurrent,
	motionsVote,
	normalizeCurrents,
	resolvePartyCareer,
	startingCurrents,
	resolveWorld,
	type GameState,
	type PlayerState
} from '../../src/lib/game/engine/index.ts';
import { nextCongressAfter, partyBidIssue } from '../../src/lib/game/engine/world.ts';
import { fixtureContent } from '../fixtures/content.ts';

/** Catalogue de test dont la chance de congrès et de promotion est forcée. */
function withRules(overrides: Partial<Content['balance']['partyCareer']>): Content {
	return {
		...fixtureContent,
		balance: {
			...fixtureContent.balance,
			partyCareer: { ...fixtureContent.balance.partyCareer, ...overrides }
		}
	};
}

const APPARATUS = fixtureContent.balance.campaigns.apparatusGroup;

function joined(content: Content, apparatus = 60, activists = 400): GameState {
	const base = createGame({ seed: 'parti' }, content);
	const member = applyPoliticalEffect(
		{ op: 'joinParty', party: 'party.left' },
		base.player,
		base.world,
		0,
		null,
		content
	).player;
	return {
		...base,
		player: { ...member, activists, supports: { ...member.supports, [APPARATUS]: apparatus } }
	};
}

function frontier(player: PlayerState, state: GameState, turn: number, content: Content) {
	return resolvePartyCareer(player, state.world, 50, turn, createRng(`p${turn}`), content);
}

describe('carrière partisane (P3-34)', () => {
	it('fait d’un adhérent un militant, avec son prochain congrès', () => {
		const state = joined(fixtureContent);
		const career = state.player.partyCareer!;
		expect(career).toMatchObject({ rank: 'member', bid: null, retryTurn: null });
		expect(career.nextCongressTurn).toBe(nextCongressAfter(0, fixtureContent));
		expect(career.nextCongressTurn % 12).toBe(6);
		// Rendre sa carte efface la carrière partisane.
		const left = applyPoliticalEffect(
			{ op: 'leaveParty' },
			state.player,
			state.world,
			1,
			null,
			fixtureContent
		).player;
		expect(left.partyCareer).toBeNull();
	});

	it('promeut un militant installé en cadre, par opportunité', () => {
		const content = withRules({ cadreChancePercent: 100 });
		const state = joined(content);
		expect(frontier(state.player, state, 2, content).player.partyCareer?.rank).toBe('member');
		const promoted = frontier(state.player, state, 4, content);
		expect(promoted.player.partyCareer?.rank).toBe('cadre');
		expect(promoted.changes).toContainEqual({
			kind: 'partyRank',
			partyId: 'party.left',
			rank: 'cadre',
			reason: 'promotion'
		});
	});

	it('réserve la candidature à la direction aux cadres, avec une posture', () => {
		const state = joined(fixtureContent);
		expect(partyBidIssue(state.player, 1)).toMatch(/cadre/u);
		const cadre: PlayerState = {
			...state.player,
			partyCareer: { ...state.player.partyCareer!, rank: 'cadre' }
		};
		expect(partyBidIssue(cadre, 1)).toBeNull();
		const bid = applyPoliticalEffect(
			{ op: 'partyBid', posture: 'rupture' },
			cadre,
			state.world,
			1,
			null,
			fixtureContent
		).player;
		expect(bid.partyCareer?.bid).toEqual({ posture: 'rupture', rallies: 0 });
		const rallied = applyPoliticalEffect(
			{ op: 'rallySupport', value: 1 },
			bid,
			state.world,
			1,
			null,
			fixtureContent
		).player;
		expect(rallied.partyCareer?.bid?.rallies).toBe(1);
		// Appréciation qualitative, sans chiffre.
		const appraisal = congressAppraisal(rallied, 50, fixtureContent);
		expect(['Favori du congrès', 'Congrès ouvert', 'Candidature d’outsider']).toContain(
			appraisal.label
		);
	});

	it('au congrès, fait gagner ou perdre une candidature, une seule fois', () => {
		const state = joined(fixtureContent);
		const congress = state.player.partyCareer!.nextCongressTurn;
		const bidder: PlayerState = {
			...state.player,
			partyCareer: {
				...state.player.partyCareer!,
				rank: 'cadre',
				bid: { posture: 'apparatus', rallies: 2 }
			}
		};
		const won = frontier(
			bidder,
			state,
			congress,
			withRules({ minChancePercent: 100, maxChancePercent: 100 })
		);
		expect(won.player.partyCareer).toMatchObject({
			rank: 'leader',
			bid: null,
			nextCongressTurn: congress + 12
		});
		const lost = frontier(
			bidder,
			state,
			congress,
			withRules({ minChancePercent: 0, maxChancePercent: 0 })
		);
		expect(lost.player.partyCareer).toMatchObject({ rank: 'cadre', bid: null });
		expect(lost.player.partyCareer?.retryTurn).toBe(congress + 24);
		expect(lost.player.supports[APPARATUS]).toBeLessThan(bidder.supports[APPARATUS]!);
		// Délai : pas de nouvelle candidature au congrès suivant.
		expect(partyBidIssue(lost.player, congress + 1)).toMatch(/attend un congrès/u);
	});

	it('renverse un chef qui a perdu l’appareil', () => {
		const content = withRules({ leaderOustChancePercent: 100 });
		const state = joined(content, 10);
		const leader: PlayerState = {
			...state.player,
			partyCareer: { ...state.player.partyCareer!, rank: 'leader' }
		};
		const ousted = frontier(leader, state, leader.partyCareer!.nextCongressTurn, content);
		expect(ousted.player.partyCareer?.rank).toBe('cadre');
		expect(ousted.changes.find((change) => change.kind === 'partyRank')).toMatchObject({
			kind: 'partyRank',
			reason: 'ousted'
		});
	});

	it('ne renouvelle plus la direction d’un parti dirigé par le joueur', () => {
		const content: Content = {
			...fixtureContent,
			balance: {
				...fixtureContent.balance,
				world: { ...fixtureContent.balance.world, leaderChangeChance: 1 }
			}
		};
		const state = createGame({ seed: 'direction' }, content);
		const before = state.world.parties['party.left']!.leaderId;
		const led = resolveWorld(state.world, state.characters, 1, state.rng, content, 'party.left');
		expect(led.world.parties['party.left']!.leaderId).toBe(before);
		const free = resolveWorld(state.world, state.characters, 1, state.rng, content, null);
		expect(free.world.parties['party.left']!.leaderId).not.toBe(before);
	});
});

describe('vie du parti : courants et congrès joué (B-36)', () => {
	const sum = (weights: Record<string, number>) =>
		Object.values(weights).reduce((total, value) => total + value, 0);

	it('donne trois courants au parti rejoint, propres à chaque parti et stables', () => {
		const state = joined(fixtureContent);
		const career = state.player.partyCareer!;
		expect(career.currents).toEqual(startingCurrents('party.left', fixtureContent));
		expect(sum(career.currents)).toBe(100);
		expect(career.current).toBeNull();
		expect(career.congressMove).toBeNull();
		expect(startingCurrents('party.left', fixtureContent)).toEqual(
			startingCurrents('party.left', fixtureContent)
		);
		const floored = normalizeCurrents({ unity: 2, apparatus: 90, rupture: 8 }, 10);
		expect(sum(floored)).toBe(100);
		expect(Math.min(...Object.values(floored))).toBeGreaterThanOrEqual(9);
		expect(majorityCurrent({ unity: 30, apparatus: 30, rupture: 40 })).toBe('rupture');
	});

	it('signe une motion, et la candidature porte le courant de sa ligne', () => {
		const state = joined(fixtureContent);
		const signed = applyPoliticalEffect(
			{ op: 'congressMove', move: 'rupture' },
			state.player,
			state.world,
			1,
			null,
			fixtureContent
		);
		expect(signed.player.partyCareer?.current).toBe('rupture');
		expect(signed.changes).toEqual([{ kind: 'congressMove', move: 'rupture' }]);
		const cadre: PlayerState = {
			...signed.player,
			partyCareer: { ...signed.player.partyCareer!, rank: 'cadre' }
		};
		const bid = applyPoliticalEffect(
			{ op: 'partyBid', posture: 'unity' },
			cadre,
			state.world,
			1,
			null,
			fixtureContent
		).player;
		expect(bid.partyCareer?.current).toBe('unity');
		const synthesis = applyPoliticalEffect(
			{ op: 'congressMove', move: 'synthesis' },
			bid,
			state.world,
			1,
			null,
			fixtureContent
		).player;
		expect(synthesis.partyCareer).toMatchObject({ current: 'unity', congressMove: 'synthesis' });
	});

	it('rejoue les courants au vote des motions : la motion en tête gagne des points', () => {
		const state = joined(fixtureContent);
		const career = {
			...state.player.partyCareer!,
			currents: { unity: 20, apparatus: 60, rupture: 20 },
			current: 'apparatus' as const
		};
		const vote = motionsVote(career, 50, 400, null, 'graine', 6, fixtureContent);
		expect(vote.winner).toBe('apparatus');
		expect(vote.weights.apparatus).toBeGreaterThan(60);
		expect(sum(vote.weights)).toBe(100);
		// Le rival au parti pèse pour sa motion : assez lourd, il la fait passer.
		const pushed = motionsVote(
			{ ...career, currents: { unity: 30, apparatus: 40, rupture: 30 } },
			0,
			0,
			{ points: -10, current: 'rupture', push: 40 },
			'graine',
			6,
			fixtureContent
		);
		expect(pushed.winner).toBe('rupture');
	});

	it('récompense la motion gagnante et punit la motion battue, une fois au congrès', () => {
		const state = joined(fixtureContent, 60, 0);
		const congress = state.player.partyCareer!.nextCongressTurn;
		const signed = (current: 'apparatus' | 'rupture'): PlayerState => ({
			...state.player,
			partyCareer: {
				...state.player.partyCareer!,
				currents: { unity: 15, apparatus: 70, rupture: 15 },
				current
			}
		});
		const winner = frontier(signed('apparatus'), state, congress, fixtureContent);
		expect(winner.changes[0]).toMatchObject({ kind: 'congressVote', winner: 'apparatus' });
		expect(winner.player.supports[APPARATUS]).toBe(63);
		const loser = frontier(signed('rupture'), state, congress, fixtureContent);
		expect(loser.player.supports[APPARATUS]).toBe(57);
		// Hors congrès : rien ne bouge.
		const quiet = frontier(signed('rupture'), state, congress - 1, fixtureContent);
		expect(quiet.changes).toEqual([]);
		// Après le congrès : le geste est remis à zéro, le courant reste.
		expect(loser.player.partyCareer).toMatchObject({ current: 'rupture', congressMove: null });
	});

	it('retire une candidature sans défaite, contre de l’appui', () => {
		const state = joined(fixtureContent, 60, 0);
		const congress = state.player.partyCareer!.nextCongressTurn;
		const withdrawing: PlayerState = {
			...state.player,
			partyCareer: {
				...state.player.partyCareer!,
				rank: 'cadre',
				bid: { posture: 'apparatus', rallies: 0 },
				currents: { unity: 15, apparatus: 70, rupture: 15 },
				current: 'apparatus',
				congressMove: 'withdraw'
			}
		};
		const result = frontier(
			withdrawing,
			state,
			congress,
			withRules({ minChancePercent: 100, maxChancePercent: 100 })
		);
		expect(result.player.partyCareer).toMatchObject({ rank: 'cadre', retryTurn: null, bid: null });
		expect(result.changes).toContainEqual({
			kind: 'partyRank',
			partyId: 'party.left',
			rank: 'cadre',
			reason: 'withdrew'
		});
		// Motion gagnante + 3, retrait + 6.
		expect(result.player.supports[APPARATUS]).toBe(69);
	});

	it('la synthèse neutralise le rival et ajoute des chances', () => {
		const state = joined(fixtureContent);
		const bidder: PlayerState = {
			...state.player,
			partyCareer: {
				...state.player.partyCareer!,
				rank: 'cadre',
				bid: { posture: 'unity', rallies: 0 },
				current: 'unity'
			}
		};
		const rival = { points: -10, name: 'Paul Rival' };
		const alone = congressAppraisal(bidder, 50, fixtureContent, rival);
		const synthesis = congressAppraisal(
			{ ...bidder, partyCareer: { ...bidder.partyCareer!, congressMove: 'synthesis' } },
			50,
			fixtureContent,
			rival
		);
		expect(synthesis.chancePercent).toBeGreaterThan(alone.chancePercent);
		expect(alone.factors.map((factor) => factor.label)).toContain(
			'Paul Rival mobilise contre vous'
		);
		expect(synthesis.factors.map((factor) => factor.label)).toContain(
			'une synthèse négociée dans la nuit'
		);
	});

	it('conteste le chef dont la motion est battue ; l’ouverture adoucit la menace', () => {
		const content = withRules({ leaderOustChancePercent: 100 });
		const state = joined(content, 80, 0);
		const leader: PlayerState = {
			...state.player,
			partyCareer: {
				...state.player.partyCareer!,
				rank: 'leader',
				currents: { unity: 15, apparatus: 15, rupture: 70 },
				current: 'apparatus'
			}
		};
		const turn = leader.partyCareer!.nextCongressTurn;
		expect(frontier(leader, state, turn, content).player.partyCareer?.rank).toBe('cadre');
		const opened = withRules({
			leaderOustChancePercent: 100,
			congress: {
				...fixtureContent.balance.partyCareer.congress,
				openOustPercent: 0
			}
		});
		const open: PlayerState = {
			...leader,
			partyCareer: { ...leader.partyCareer!, congressMove: 'open' }
		};
		expect(frontier(open, state, turn, opened).player.partyCareer?.rank).toBe('leader');
	});

	it('programme la décision du congrès selon le rang, et suspend les tirages autour', () => {
		const content: Content = {
			...fixtureContent,
			events: {
				...fixtureContent.events,
				'party.congress_motions': {
					...fixtureContent.events[fixtureContent.eventIds[0]!]!,
					id: 'party.congress_motions'
				},
				'party.congress_candidate': {
					...fixtureContent.events[fixtureContent.eventIds[0]!]!,
					id: 'party.congress_candidate'
				},
				'party.congress_leader': {
					...fixtureContent.events[fixtureContent.eventIds[0]!]!,
					id: 'party.congress_leader'
				}
			},
			balance: {
				...fixtureContent.balance,
				partyCareer: {
					...fixtureContent.balance.partyCareer,
					congress: {
						...fixtureContent.balance.partyCareer.congress,
						quietBefore: 1,
						quietAfter: 1
					}
				}
			}
		};
		const state = joined(content);
		const turn = state.player.partyCareer!.nextCongressTurn;
		const ids = (player: PlayerState, at = turn) =>
			congressEvents(player, state.world, state.characters, at, content).map(
				(event) => event.eventId
			);
		expect(ids(state.player)).toEqual(['party.congress_motions']);
		expect(ids(state.player, turn - 1)).toEqual([]);
		const career = state.player.partyCareer!;
		expect(
			ids({
				...state.player,
				partyCareer: { ...career, rank: 'cadre', bid: { posture: 'unity', rallies: 0 } }
			})
		).toEqual(['party.congress_candidate']);
		expect(ids({ ...state.player, partyCareer: { ...career, rank: 'leader' } })).toEqual([
			'party.congress_leader'
		]);
		// Campagne des motions, congrès, trêve : pas de tirage ordinaire.
		expect(congressQuiet(state.player, turn - 2, content)).toBe(false);
		expect(congressQuiet(state.player, turn - 1, content)).toBe(true);
		expect(congressQuiet(state.player, turn, content)).toBe(true);
		const after = { ...state.player, partyCareer: { ...career, nextCongressTurn: turn + 12 } };
		expect(congressQuiet(after, turn + 1, content)).toBe(true);
		expect(congressQuiet(after, turn + 2, content)).toBe(false);
		// Candidatures closes pendant le trimestre du congrès.
		expect(
			partyBidIssue({ ...state.player, partyCareer: { ...career, rank: 'cadre' } }, turn)
		).toMatch(/closes/u);
	});
});
