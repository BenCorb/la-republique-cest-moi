/**
 * Train de vie incompressible (passe d'équilibrage du 1er décembre 2026) : même
 * le plus sobre se paie ; faute d'argent, repli sur le train de vie que l'argent
 * personnel couvre, sinon le plus sobre impayé, avec du stress.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	lifestyleCharge,
	lifestyleWarning,
	resolveEconomy
} from '../../src/lib/game/engine/economy.ts';
import { comfortStress } from '../../src/lib/game/engine/wealth.ts';

const content = loadContent();
const cost = (id: string): number => content.lifestyles[id]!.costCents;
const resources = (cash: number) => ({
	influence: 0,
	politicalBudgetCents: 0,
	personalCashCents: cash
});

describe('train de vie incompressible', () => {
	it('prélève le train de vie choisi quand l’argent personnel le couvre', () => {
		const economy = resolveEconomy(
			resources(cost('lifestyle.modest')),
			[],
			0,
			content,
			'lifestyle.modest'
		);
		expect(economy.lifestyle).toEqual({
			lifestyleId: 'lifestyle.modest',
			costCents: cost('lifestyle.modest'),
			unpaid: false,
			livedId: 'lifestyle.modest',
			paidCents: cost('lifestyle.modest')
		});
		expect(economy.resources.personalCashCents).toBe(0);
	});

	it('se replie sur le plus coûteux des trains de vie que l’argent couvre', () => {
		const cash = cost('lifestyle.modest') + 100;
		const charge = lifestyleCharge('lifestyle.lavish', cash, content);
		expect(charge).toMatchObject({
			unpaid: true,
			livedId: 'lifestyle.modest',
			paidCents: cost('lifestyle.modest')
		});
		expect(lifestyleWarning(charge, content)).toContain('repli sur « train de vie modeste »');
		const economy = resolveEconomy(resources(cash), [], 0, content, 'lifestyle.lavish');
		expect(economy.resources.personalCashCents).toBe(100);
	});

	it('sans rien pouvoir payer, vit au plus sobre sans prélèvement, avec du stress', () => {
		const charge = lifestyleCharge('lifestyle.modest', cost('lifestyle.frugal') - 1, content);
		expect(charge).toMatchObject({
			unpaid: true,
			livedId: content.wealth.defaultLifestyle,
			paidCents: 0
		});
		expect(lifestyleWarning(charge, content)).toContain('fins de mois impossibles');
		const stress = comfortStress(
			{ lifestyle: charge, producers: [] },
			content,
			'origin.working_class'
		);
		expect(stress).toBe(content.wealth.unpaidLifestyleStress);
		// Une origine aisée y ajoute le déclassement (B-31).
		expect(comfortStress({ lifestyle: charge, producers: [] }, content, 'origin.upper_class')).toBe(
			content.wealth.unpaidLifestyleStress + 2 * content.wealth.downgradeStressPerLevel
		);
	});

	it('ne fait du train de vie spartiate un déclassement que pour les origines aisées (B-31)', () => {
		for (const originId of content.originIds) {
			const charge = lifestyleCharge('lifestyle.frugal', cost('lifestyle.frugal'), content);
			const stress = comfortStress({ lifestyle: charge, producers: [] }, content, originId);
			if (content.origins[originId]!.lasting.downgrade) expect(stress).toBeGreaterThan(0);
			else expect(stress).toBe(0);
		}
	});
});
