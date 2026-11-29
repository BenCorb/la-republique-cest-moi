import { describe, expect, it } from 'vitest';
import { loadContentFromFiles } from '../../src/lib/game/content/load-node.ts';
import type { Content } from '../../src/lib/game/content/types.ts';
import { campaignPromiseDraw, type PromiseDrawContext } from '../../src/lib/game/engine/index.ts';

/**
 * Tirage des engagements à la déclaration (B-14, D-06), sur le catalogue réel :
 * quatre thèmes (deux sujets du moment, deux au hasard), une déclinaison par
 * thème à la couleur du parti, parfois à contre-emploi.
 */
const real = loadContentFromFiles();
const ELECTIONS = [
	'election.municipal',
	'election.regional',
	'election.legislative',
	'election.senatorial'
];

function campaign(
	electionId: string,
	partyId: string | null,
	declaredTurn = 5,
	campaignId = 'campaign.1'
) {
	return { campaignId, electionId, partyId, declaredTurn };
}

const context = (seed: string, townTraitIds: readonly string[] = []): PromiseDrawContext => ({
	seed,
	townTraitIds
});

function withOffbeat(percent: number): Content {
	return {
		...real,
		promiseRules: {
			...real.promiseRules,
			draw: { ...real.promiseRules.draw, offbeatPercent: percent }
		}
	};
}

describe('catalogue des déclinaisons', () => {
	it('chaque scrutin décline assez de thèmes pour le tirage', () => {
		const drawn = real.promiseRules.draw.topicalThemes + real.promiseRules.draw.randomThemes;
		expect(drawn).toBe(4);
		expect(real.promiseRules.maxPerCampaign).toBe(3);
		for (const electionId of ELECTIONS) {
			const themes = new Set(
				Object.values(real.promises)
					.filter((promise) => promise.election === electionId)
					.map((promise) => promise.theme)
			);
			expect(themes.size, electionId).toBeGreaterThanOrEqual(drawn);
		}
	});

	it('chaque thème décliné l’est en au moins deux couleurs', () => {
		const variants = new Map<string, string[]>();
		for (const promise of Object.values(real.promises)) {
			const key = `${promise.theme}/${promise.election}`;
			const colour = promise.leaning
				? `${promise.leaning.axis}:${promise.leaning.side}`
				: 'consensuelle';
			variants.set(key, [...(variants.get(key) ?? []), colour]);
		}
		for (const [key, colours] of variants) {
			expect(colours.length, key).toBeGreaterThanOrEqual(2);
			expect(colours.length, key).toBeLessThanOrEqual(3);
		}
	});

	it('chaque thème est décliné trois fois pour chaque scrutin (B-16c)', () => {
		for (const theme of Object.keys(real.promiseThemes)) {
			for (const electionId of ELECTIONS) {
				const variants = Object.values(real.promises).filter(
					(promise) => promise.theme === theme && promise.election === electionId
				);
				expect(variants.length, `${theme}/${electionId}`).toBe(3);
				// Au moins une déclinaison de chaque côté, pour qu’un parti trouve sa couleur.
				const sides = new Set(variants.map((promise) => promise.leaning?.side ?? 'none'));
				expect(sides.size, `${theme}/${electionId}`).toBeGreaterThanOrEqual(2);
			}
		}
	});
});

describe('tirage des engagements', () => {
	it('tire quatre thèmes distincts du scrutin : deux sujets du moment, puis deux au hasard', () => {
		for (const electionId of ELECTIONS) {
			const slots = campaignPromiseDraw(campaign(electionId, 'party.ps'), context('a'), real);
			expect(slots.map((slot) => slot.origin)).toEqual(['topical', 'topical', 'random', 'random']);
			expect(new Set(slots.map((slot) => slot.themeId)).size).toBe(4);
			for (const slot of slots) {
				expect(real.promises[slot.promiseId]?.election).toBe(electionId);
				expect(real.promises[slot.promiseId]?.theme).toBe(slot.themeId);
			}
		}
	});

	it('est fixe pour une campagne et change d’une partie ou d’une campagne à l’autre', () => {
		const once = campaignPromiseDraw(
			campaign('election.municipal', 'party.rpr'),
			context('x'),
			real
		);
		const again = campaignPromiseDraw(
			campaign('election.municipal', 'party.rpr'),
			context('x'),
			real
		);
		expect(again).toEqual(once);
		const draws = new Set<string>();
		for (let index = 0; index < 20; index += 1) {
			const slots = campaignPromiseDraw(
				campaign('election.municipal', 'party.rpr', 5, `campaign.${index + 1}`),
				context(`partie-${index}`),
				real
			);
			draws.add(slots.map((slot) => slot.promiseId).join(','));
		}
		expect(draws.size).toBeGreaterThan(10);
	});

	it('suit la couleur du parti, sauf contre-emploi', () => {
		const faithful = withOffbeat(0);
		for (let index = 0; index < 30; index += 1) {
			for (const partyId of ['party.pcf', 'party.rpr', 'party.fn']) {
				for (const slot of campaignPromiseDraw(
					campaign('election.legislative', partyId),
					context(`fidèle-${index}`),
					faithful
				)) {
					expect(slot.offbeat).toBe(false);
				}
			}
		}
		// À gauche, la baisse de l'impôt sur le revenu n'est jamais tirée sans contre-emploi.
		const left = Array.from({ length: 60 }, (_, index) =>
			campaignPromiseDraw(
				campaign('election.legislative', 'party.pcf'),
				context(`g-${index}`),
				faithful
			)
		).flat();
		expect(left.some((slot) => slot.themeId === 'theme.taxes')).toBe(true);
		expect(left.some((slot) => slot.promiseId === 'promise.tax_cut.legislative')).toBe(false);

		const contrary = withOffbeat(100);
		const reversed = Array.from({ length: 60 }, (_, index) =>
			campaignPromiseDraw(
				campaign('election.legislative', 'party.pcf'),
				context(`g-${index}`),
				contrary
			)
		).flat();
		const taxes = reversed.filter((slot) => slot.themeId === 'theme.taxes');
		expect(taxes.length).toBeGreaterThan(0);
		for (const slot of taxes) {
			expect(slot).toMatchObject({ promiseId: 'promise.tax_cut.legislative', offbeat: true });
		}
	});

	it('au catalogue réel, une minorité de promesses est à contre-emploi', () => {
		const slots = Array.from({ length: 200 }, (_, index) =>
			campaignPromiseDraw(campaign('election.municipal', 'party.ps'), context(`m-${index}`), real)
		).flat();
		const share = slots.filter((slot) => slot.offbeat).length / slots.length;
		expect(share).toBeGreaterThan(0.02);
		expect(share).toBeLessThan(0.25);
	});

	it('sans parti, aucune promesse n’est à contre-emploi', () => {
		for (let index = 0; index < 20; index += 1) {
			for (const slot of campaignPromiseDraw(
				campaign('election.regional', null),
				context(`seul-${index}`),
				real
			)) {
				expect(slot.offbeat).toBe(false);
			}
		}
	});

	it('les traits de la commune et l’époque font les sujets du moment', () => {
		const topicalShare = (themeId: string, traits: readonly string[], turn: number): number => {
			let hits = 0;
			for (let index = 0; index < 300; index += 1) {
				const slots = campaignPromiseDraw(
					campaign('election.municipal', 'party.ps', turn),
					context(`s-${index}`, traits),
					real
				);
				if (slots.some((slot) => slot.origin === 'topical' && slot.themeId === themeId)) hits += 1;
			}
			return hits / 300;
		};
		// T5 : années 2000 ; T85 : années 2020.
		const plain = topicalShare('theme.ecology', [], 5);
		const campus = topicalShare('theme.ecology', ['town_trait.university'], 85);
		expect(campus).toBeGreaterThan(plain + 0.25);
		expect(topicalShare('theme.public_services', ['town_trait.rural'], 5)).toBeGreaterThan(
			topicalShare('theme.public_services', [], 5) + 0.2
		);
	});
});
