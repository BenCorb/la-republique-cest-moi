import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { creationOptions, projectView } from '../../src/lib/game/app/view-model.ts';
import {
	applyPoliticalEffect,
	comfortStress,
	commitTurn,
	createGame,
	downgradeStress,
	familyIncomeCents,
	forecastEffect,
	originAction,
	originReading,
	previewPlan,
	resolveEconomy,
	START_TURN,
	supportCap,
	transition,
	type GameState
} from '../../src/lib/game/engine/index.ts';

const content = loadContent();
const game = (origin: string, seed = 'origines'): GameState =>
	createGame({ seed, origin }, content);

function resolveEmpty(state: GameState): GameState {
	const result = transition(state, commitTurn(), content);
	if (!result.ok) throw new Error(result.error.message);
	return result.state;
}

describe('origines dans la durée (B-13, D-10)', () => {
	it('démarre au train de vie naturel, avec les biens de départ qui produisent dès T0', () => {
		const upper = game('origin.upper_class');
		expect(upper.player.lifestyle).toBe('lifestyle.comfortable');
		expect(upper.upgrades.map((upgrade) => upgrade.upgradeId)).toEqual([
			'wealth.city_flat',
			'wealth.stock_portfolio'
		]);
		expect(upper.upgrades.every((upgrade) => upgrade.acquiredTurn === START_TURN - 1)).toBe(true);
		expect(upper.upgrades.map((upgrade) => upgrade.instanceId)).toEqual(['upgrade.1', 'upgrade.2']);
		expect(upper.nextInstanceNumber).toBe(3);
		const economy = resolveEconomy(
			upper.resources,
			upper.upgrades,
			upper.turn,
			content,
			upper.player.lifestyle
		);
		expect(economy.producers.every((producer) => producer.status === 'active')).toBe(true);

		const popular = game('origin.working_class');
		expect(popular.player.lifestyle).toBe('lifestyle.modest');
		expect(popular.upgrades).toEqual([]);
		expect(popular.nextInstanceNumber).toBe(1);
	});

	it('verse le revenu de famille tant qu’un parent vit, au journal et dans « Fixe ce trimestre »', () => {
		const upper = game('origin.upper_class');
		const amount = content.origins['origin.upper_class']!.lasting.familyIncomeCents;
		expect(amount).toBeGreaterThan(0);
		expect(familyIncomeCents(upper.player, upper.characters, upper.turn + 1, content)).toBe(amount);
		const fixed = projectView(upper, [], content).fixed.find(
			(line) => line.key === 'family-income'
		);
		expect(fixed).toBeDefined();

		const next = resolveEmpty(upper);
		const entry = next.history.at(-1);
		expect(entry?.type === 'turn.resolved' && entry.family?.familyIncome).toBe(amount);

		// Parents décédés avant le trimestre : plus de revenu, l'héritage a pris le relais.
		const orphan: GameState = {
			...upper,
			characters: Object.fromEntries(
				Object.entries(upper.characters).map(([id, character]) => [
					id,
					upper.player.family.parentIds.includes(id)
						? { ...character, status: 'dead' as const, leftTurn: upper.turn }
						: character
				])
			)
		};
		expect(familyIncomeCents(orphan.player, orphan.characters, orphan.turn + 1, content)).toBe(0);
		// Un parent qui meurt à cette frontière compte encore pour le trimestre résolu.
		expect(familyIncomeCents(orphan.player, orphan.characters, orphan.turn, content)).toBe(amount);

		const popular = game('origin.working_class');
		expect(familyIncomeCents(popular.player, popular.characters, popular.turn + 1, content)).toBe(
			0
		);
	});

	it('prévoit exactement l’argent personnel d’un trimestre sans action', () => {
		const upper = game('origin.upper_class');
		const preview = previewPlan(upper, { steps: [] }, content);
		const change = preview.resourceChanges.personalCashCents;
		expect(change.min).toBe(change.max);
		// Train de vie, loyer et dividendes des biens, revenu de famille : tout est certain.
		const next = resolveEmpty(upper);
		expect(next.resources.personalCashCents - upper.resources.personalCashCents).toBe(change.min);
	});

	it('fait payer le déclassement en stress, par niveau sous le train de vie naturel', () => {
		const perLevel = content.wealth.downgradeStressPerLevel;
		expect(downgradeStress('lifestyle.modest', 'origin.upper_class', content)).toBe(perLevel);
		expect(downgradeStress('lifestyle.frugal', 'origin.upper_class', content)).toBe(2 * perLevel);
		expect(downgradeStress('lifestyle.comfortable', 'origin.upper_class', content)).toBe(0);
		expect(downgradeStress('lifestyle.lavish', 'origin.upper_class', content)).toBe(0);
		expect(downgradeStress('lifestyle.modest', 'origin.working_class', content)).toBe(0);
		// Déclassement réservé aux origines aisées (B-31, N5b).
		expect(downgradeStress('lifestyle.frugal', 'origin.working_class', content)).toBe(0);
		expect(downgradeStress('lifestyle.frugal', 'origin.middle_class', content)).toBe(0);
		expect(downgradeStress('lifestyle.modest', 'origin.political_dynasty', content)).toBe(perLevel);
		const economy = {
			lifestyle: { lifestyleId: 'lifestyle.modest', unpaid: false, livedId: 'lifestyle.modest' },
			producers: []
		};
		expect(comfortStress(economy, content, 'origin.upper_class')).toBe(
			comfortStress(economy, content) + perLevel
		);
		// Un train de vie impayé replie sur un plus sobre : le déclassement s'ajoute.
		const unpaid = {
			...economy,
			lifestyle: { lifestyleId: 'lifestyle.comfortable', unpaid: true, livedId: 'lifestyle.modest' }
		};
		expect(comfortStress(unpaid, content, 'origin.upper_class')).toBe(
			content.wealth.unpaidLifestyleStress + perLevel
		);
	});

	it('plafonne certains soutiens sans faire baisser un soutien déjà au-dessus', () => {
		const popular = game('origin.working_class');
		expect(supportCap('support.wealthy', 'origin.working_class', content)).toBe(70);
		expect(supportCap('support.wealthy', 'origin.middle_class', content)).toBe(100);
		const raised = applyPoliticalEffect(
			{ op: 'addSupport', group: 'support.wealthy', value: 100 },
			popular.player,
			popular.world,
			popular.turn,
			null,
			content
		);
		expect(raised.player.supports['support.wealthy']).toBe(70);
		const above = {
			...popular.player,
			supports: { ...popular.player.supports, 'support.wealthy': 80 }
		};
		const kept = applyPoliticalEffect(
			{ op: 'addSupport', group: 'support.wealthy', value: 5 },
			above,
			popular.world,
			popular.turn,
			null,
			content
		);
		expect(kept.player.supports['support.wealthy']).toBe(80);
	});

	it('majore de 25 % les gains des activités du thème, jamais les démarches', () => {
		const dinner = content.actions['organization.fundraising_dinner']!;
		const boosted = originAction(dinner, 'origin.upper_class', content);
		const range = boosted.effects[0]!;
		const base = dinner.effects[0]!;
		expect(range.op === 'addResourceRandom' && base.op === 'addResourceRandom').toBe(true);
		if (range.op === 'addResourceRandom' && base.op === 'addResourceRandom') {
			expect(range.min).toBe((base.min * 125) / 100);
			expect(range.max).toBe((base.max * 125) / 100);
		}
		// Le stress et les coûts restent ceux du catalogue.
		expect(boosted.effects[1]).toEqual(dinner.effects[1]);
		expect(boosted.costs).toEqual(dinner.costs);
		// Même définition à chaque appel (prévision et résolution partagées).
		expect(originAction(dinner, 'origin.upper_class', content)).toBe(boosted);
		// Autres origines et démarches : définition inchangée.
		expect(originAction(dinner, 'origin.middle_class', content)).toBe(dinner);
		expect(originAction(dinner, 'origin.working_class', content)).toBe(dinner);
		const donation = content.actions['personal.donate_major']!;
		expect(originAction(donation, 'origin.upper_class', content)).toBe(donation);
		const loan = content.actions['loans.personal_small']!;
		expect(originAction(loan, 'origin.upper_class', content)).toBe(loan);

		const market = content.actions['activism.agricultural_show']!;
		const field = originAction(market, 'origin.working_class', content);
		expect(field.effects).toEqual([
			{ op: 'addSupport', group: 'support.working_class', value: 3 },
			{ op: 'addResource', resource: 'influence', value: 1 },
			{ op: 'addStat', stat: 'player.stress', value: 1 }
		]);
	});

	it('applique le bonus à la résolution comme à la prévision', () => {
		const start = game('origin.upper_class');
		const upper = { ...start, resources: { ...start.resources, influence: 10 } };
		const step = { kind: 'action' as const, id: 'organization.fundraising' };
		const preview = previewPlan(upper, { steps: [step] }, content);
		expect(preview.issues).toEqual([]);
		const result = transition(upper, commitTurn({ steps: [step] }), content);
		if (!result.ok) throw new Error(result.error.message);
		const entry = result.state.history.at(-1);
		if (entry?.type !== 'turn.resolved') throw new Error('trimestre non journalisé');
		const gain =
			entry.steps[0]!.changes.find((change) => change.resource === 'politicalBudgetCents')?.delta ??
			0;
		const forecast = preview.steps[0]!.effects[0]!;
		expect(forecast.kind).toBe('resource');
		if (forecast.kind === 'resource') {
			expect(gain).toBeGreaterThanOrEqual(forecast.min);
			expect(gain).toBeLessThanOrEqual(forecast.max);
			// 50 000 à 150 000 c du catalogue, majorés de 25 % et arrondis à 10 €.
			expect(forecast.max).toBe(188_000);
		}
	});

	it('lit une grandeur sans collaborateur, et cède la place à un titulaire plus compétent', () => {
		const reading = originReading('origin.working_class', content);
		expect(reading).toEqual({ quantity: 'money', competence: 40 });
		const gain = {
			op: 'addResource' as const,
			resource: 'politicalBudgetCents' as const,
			value: 400_000
		};
		const vacant = { 'post.treasurer': null };
		const byOrigin = forecastEffect(gain, vacant, content, reading);
		expect(byOrigin).toMatchObject({ competence: 40, byOrigin: true });
		const expert = forecastEffect(gain, { 'post.treasurer': 70 }, content, reading);
		expect(expert).toMatchObject({ competence: 70, byOrigin: false });
		// Une autre grandeur reste illisible sans titulaire.
		const influence = forecastEffect(
			{ op: 'addResource', resource: 'influence', value: 3 },
			{ 'post.political_adviser': null },
			content,
			reading
		);
		expect(influence).toMatchObject({ competence: null, byOrigin: false });
	});

	it('décrit les effets durables à la création, sans parler de difficulté', () => {
		const { origins, engagements } = creationOptions(content);
		for (const origin of origins) {
			expect(origin.lasting.length, origin.id).toBeGreaterThan(2);
			expect(origin.lasting.join(' ').toLocaleLowerCase('fr')).not.toMatch(/difficile|facile/);
		}
		expect(engagements.every((engagement) => engagement.lasting.length === 0)).toBe(true);
		const popular = origins.find((origin) => origin.id === 'origin.working_class')!;
		expect(popular.lasting).toContain('Pas de revenu de famille');
		expect(popular.lasting).toContain('Gains des actions « Terrain » + 25 %');
	});
});

describe('contenu propre à chaque origine (B-16c)', () => {
	const mentions = (condition: unknown, origin: string): boolean =>
		JSON.stringify(condition ?? null).includes(`"origin":"${origin}"`);

	it('chaque origine a ses événements, ses cartes de rotation et ses offres d’emploi', () => {
		for (const origin of Object.keys(content.origins)) {
			const events = Object.values(content.events).filter(
				(event) => event.id.startsWith('origins.') && mentions(event.when, origin)
			);
			const cards = Object.values(content.actions).filter(
				(action) => action.card === 'rotation' && mentions(action.requires, origin)
			);
			const jobs = Object.values(content.jobs).filter((job) => mentions(job.requires, origin));
			expect(events.length, origin).toBeGreaterThanOrEqual(3);
			expect(cards.length, origin).toBeGreaterThanOrEqual(2);
			expect(jobs.length, origin).toBeGreaterThanOrEqual(2);
		}
	});

	it('chaque terrain d’engagement a au moins deux offres d’emploi', () => {
		for (const engagement of Object.keys(content.engagements)) {
			const jobs = Object.values(content.jobs).filter((job) =>
				JSON.stringify(job.requires ?? null).includes(`"engagement":"${engagement}"`)
			);
			expect(jobs.length, engagement).toBeGreaterThanOrEqual(2);
		}
	});
});
