import { describe, expect, it } from 'vitest';
import type { Content } from '../../src/lib/game/content/types.ts';
import { contestRules, runSecondRound } from '../../src/lib/game/engine/ballots.ts';
import {
	drawMerge,
	mergeChanceLabel,
	mergeForbidden,
	mergeOffers,
	mergeProximity,
	type MergeContext
} from '../../src/lib/game/engine/merges.ts';
import { createRng } from '../../src/lib/game/engine/random.ts';
import { createGame, type BallotReport } from '../../src/lib/game/engine/index.ts';
import { fixtureContent } from '../fixtures/content.ts';

const content = fixtureContent;
const local = content.elections['election.local']!;
const territory = createGame({ seed: 'territoire' }, content).player.territory;
const rules = contestRules(local, territory, content);

/** Procès-verbal en attente : le joueur (sans étiquette ou du parti donné) et trois listes. */
function pending(
	ownParty: string | null,
	ownFirst = 300,
	shares: readonly [number, number, number] = [400, 220, 80]
): BallotReport {
	return {
		place: 'Testville',
		system: 'list',
		seats: 15,
		turnout: 60,
		contestants: [
			['c.1', ownParty, true, ownFirst],
			['c.2', 'party.left', false, shares[0]],
			['c.3', 'party.right', false, shares[1]],
			['c.4', 'party.small', false, shares[2]]
		].map(([id, partyId, player, first]) => ({
			contestantId: id as string,
			partyId: partyId as string | null,
			leaderId: null,
			player: player as boolean,
			dissident: false,
			firstRound: first as number,
			secondRound: null,
			seats: 0,
			status: (first as number) >= 100 ? ('qualified' as const) : ('eliminated' as const),
			mergedInto: null
		})),
		stage: 'runoff_pending',
		secondRound: true,
		winnerId: null,
		playerContestantId: 'c.1',
		playerRank: 1,
		playerElected: null
	};
}

const neutral: MergeContext = { playerPartyId: null, world: { parties: {} }, relationships: {} };

function withCordon(partyId: string): Content {
	return {
		...content,
		parties: { ...content.parties, [partyId]: { ...content.parties[partyId]!, cordon: true } }
	};
}

describe('proximité entre listes (B-15)', () => {
	it('classe les étiquettes par écart de positions', () => {
		expect(mergeProximity('party.left', 'party.left', content)).toBe('natural');
		// Écart moyen 43 : compatible ; 73 : contre-nature.
		expect(mergeProximity('party.left', 'party.small', content)).toBe('compatible');
		expect(mergeProximity('party.left', 'party.right', content)).toBe('against_nature');
	});

	it('rend impensable toute alliance avec un parti sous cordon, dans les deux sens', () => {
		const cordoned = withCordon('party.small');
		expect(mergeProximity('party.left', 'party.small', cordoned)).toBe('unthinkable');
		expect(mergeProximity('party.small', 'party.left', cordoned)).toBe('unthinkable');
		const offers = mergeOffers(pending('party.small'), neutral, cordoned);
		expect(offers.every((offer) => offer.issue !== null)).toBe(true);
		expect(offers.every((offer) => mergeChanceLabel(offer) === 'Exclue')).toBe(true);
	});

	it('fait interdire par le parti les seules alliances contre-nature', () => {
		expect(mergeForbidden('party.left', 'party.right', content)).toBe(true);
		expect(mergeForbidden('party.left', 'party.small', content)).toBe(false);
		expect(mergeForbidden(null, 'party.right', content)).toBe(false);
	});
});

describe('chance d’acceptation (B-15)', () => {
	it('ne propose que les listes qualifiées, la plus forte d’abord', () => {
		const offers = mergeOffers(pending('party.left'), neutral, content);
		expect(offers.map((offer) => offer.contestantId)).toEqual(['c.2', 'c.3']);
	});

	it('baisse la chance quand le parti interdit l’alliance, et le dit', () => {
		const free = mergeOffers(pending('party.left'), neutral, content).find(
			(offer) => offer.contestantId === 'c.3'
		)!;
		const vetoed = mergeOffers(
			pending('party.left'),
			{ ...neutral, playerPartyId: 'party.left' },
			content
		).find((offer) => offer.contestantId === 'c.3')!;
		expect(vetoed.forbidden).toBe(true);
		expect(vetoed.chancePercent).toBe(free.chancePercent - 15);
		expect(vetoed.factors.some((factor) => !factor.favorable && factor.label.includes('PGT'))).toBe(
			true
		);
	});

	it('tient compte du rapport des scores et de la relation avec la tête de liste', () => {
		const weak = mergeOffers(pending(null, 120), neutral, content)[0]!;
		const strong = mergeOffers(pending(null, 390), neutral, content)[0]!;
		expect(strong.chancePercent).toBeGreaterThan(weak.chancePercent);
		const report = pending(null);
		const leaderId = 'person.leader';
		const liked = mergeOffers(
			{
				...report,
				contestants: report.contestants.map((c) =>
					c.contestantId === 'c.2' ? { ...c, leaderId } : c
				)
			},
			{ ...neutral, relationships: { [leaderId]: { metTurn: 0, attitude: 100, memories: [] } } },
			content
		)[0]!;
		const base = mergeOffers(report, neutral, content)[0]!;
		expect(liked.chancePercent).toBe(Math.min(95, base.chancePercent + 15));
	});

	it('tire une réponse déterministe, jamais pour une alliance impensable', () => {
		const offer = mergeOffers(pending(null), neutral, content)[0]!;
		expect(drawMerge(offer, createRng('a'))).toEqual(drawMerge(offer, createRng('a')));
		const excluded = mergeOffers(pending('party.small'), neutral, withCordon('party.small'))[0]!;
		const rng = createRng('b');
		expect(drawMerge(excluded, rng)).toEqual({ accepted: false, rng });
	});
});

describe('second tour après une fusion proposée (B-15)', () => {
	it('fusionne avec la liste choisie quand elle accepte', () => {
		const { report } = runSecondRound(pending(null), rules, 'merge', createRng('m'), content, {
			partnerId: 'c.3',
			accepted: true,
			retentionPercent: 90
		});
		const own = report.contestants.find((c) => c.player)!;
		const partner = report.contestants.find((c) => c.contestantId === 'c.3')!;
		// La liste du joueur (30 %) est plus forte : elle absorbe la liste choisie.
		expect(partner.status).toBe('merged');
		expect(partner.mergedInto).toBe(own.contestantId);
	});

	it('laisse le joueur seul après un refus : maintenu s’il est qualifié', () => {
		const { report } = runSecondRound(pending(null), rules, 'merge', createRng('r'), content, {
			partnerId: 'c.2',
			accepted: false,
			retentionPercent: 90
		});
		const own = report.contestants.find((c) => c.player)!;
		expect(own.secondRound).not.toBeNull();
		expect(report.contestants.find((c) => c.contestantId === 'c.2')!.mergedInto).toBeNull();
	});

	it('élimine après un refus le joueur sous le seuil de maintien', () => {
		const { report } = runSecondRound(pending(null, 70), rules, 'merge', createRng('e'), content, {
			partnerId: 'c.2',
			accepted: false,
			retentionPercent: 90
		});
		const own = report.contestants.find((c) => c.player)!;
		expect(own.secondRound).toBeNull();
		expect(own.status).toBe('eliminated');
		expect(report.playerElected).toBe(false);
	});

	it('fait perdre des voix à une fusion contre-nature', () => {
		const deal = (retentionPercent: number) =>
			runSecondRound(pending(null), rules, 'merge', createRng('v'), content, {
				partnerId: 'c.3',
				accepted: true,
				retentionPercent
			}).report.contestants.find((c) => c.player)!.secondRound!;
		expect(deal(60)).toBeLessThan(deal(90));
	});
});
