import { describe, expect, it } from 'vitest';
import {
	RESOURCE_IDENTITY,
	SUPPORT_IDENTITY,
	THEME_IDENTITY,
	identityOf,
	themeIdentity
} from '../../src/lib/components/common/identity.ts';
import { loadContentFromFiles } from '../../src/lib/game/content/load-node.ts';
import {
	describeHealth,
	describeJudicialRisk,
	describeStress,
	formatCompactRange,
	formatMoneyShort,
	formatRange
} from '../../src/lib/game/app/format.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { GAUGE_IDS, RESOURCE_IDS } from '../../src/lib/game/content/types.ts';
import { createGame } from '../../src/lib/game/engine/index.ts';
import { fixtureContent } from '../fixtures/content.ts';

/** Direction visuelle (P3-26) : table d'identité, paliers et pastilles de la vue. */
describe('table d’identité', () => {
	const content = loadContentFromFiles();

	it('couvre chaque ressource, jauge, groupe de soutien et thème du catalogue réel', () => {
		for (const id of RESOURCE_IDS) expect(identityOf(id)).not.toBeNull();
		for (const id of GAUGE_IDS) expect(identityOf(id)).not.toBeNull();
		for (const id of content.supportGroupIds) expect(SUPPORT_IDENTITY[id]).toBeDefined();
		for (const theme of content.agendaThemes) expect(THEME_IDENTITY[theme.id]).toBeDefined();
	});

	it('attribue une icône distincte à chaque ressource et jauge', () => {
		const icons = Object.values(RESOURCE_IDENTITY).map((identity) => identity.icon);
		expect(new Set(icons).size).toBe(icons.length);
	});

	it('se replie sans erreur sur un identifiant inconnu', () => {
		expect(identityOf('support.inconnu')).toBeNull();
		expect(identityOf(null)).toBeNull();
		expect(themeIdentity('inconnue').label).toBe('Autres actions');
		expect(themeIdentity(null).label).toBe('Autres actions');
	});
});

describe('paliers des jauges', () => {
	it('expose les seuils publics sans changer les mots', () => {
		expect(describeHealth(74)).toMatchObject({ label: 'Correcte', tone: 'neutral' });
		expect(describeHealth(75).label).toBe('Bonne');
		expect(describeStress(29).label).toBe('Serein');
		expect(describeStress(70).label).toBe('Épuisé');
		expect(describeJudicialRisk(0).label).toBe('Nul');
		expect(describeJudicialRisk(1).label).toBe('Faible');
		expect(describeHealth(10).tiers.map((tier) => tier.from)).toEqual([0, 25, 50, 75]);
	});
});

/** Les montants `fr-FR` utilisent une espace insécable avant « € ». */
const plain = (text: string): string => text.replace(/\s/g, ' ');

describe('format compact des pastilles', () => {
	it('écrit signe, fourchette et unité', () => {
		expect(formatCompactRange('influence', 3, 3)).toBe('+3');
		expect(formatCompactRange('influence', 1, 3)).toBe('+1–3');
		expect(formatCompactRange('influence', -3, -1)).toBe('−1–3');
		expect(formatCompactRange('influence', -2, 3)).toBe('−2 à +3');
		expect(plain(formatCompactRange('politicalBudgetCents', -2000, -2000))).toBe('−20 €');
		expect(plain(formatCompactRange('politicalBudgetCents', 20000, 40000))).toBe('+200–400 €');
		expect(formatCompactRange(null, 0, 0)).toBe('0');
	});
});

describe('montants abrégés de l’en-tête (B-08)', () => {
	it('garde le montant exact sous 100 000 €, puis passe aux k€ et aux M€', () => {
		expect(plain(formatMoneyShort(9_999_900))).toBe('99 999 €');
		expect(plain(formatMoneyShort(15_300_000))).toBe('153 k€');
		expect(plain(formatMoneyShort(134_017_000))).toBe('1,34 M€');
		expect(plain(formatMoneyShort(1_534_017_000))).toBe('15,34 M€');
		expect(plain(formatMoneyShort(-25_000_000))).toBe('−250 k€');
	});

	it('abrège aussi la variation prévue, à la demande seulement', () => {
		expect(plain(formatRange('personalCashCents', 125_000_000, 125_000_000, true))).toBe(
			'+ 1,25 M€'
		);
		expect(plain(formatRange('personalCashCents', 125_000_000, 125_000_000))).toBe('+ 1 250 000 €');
		expect(formatRange('influence', 2, 5, true)).toBe('+ 2 à + 5');
	});
});

describe('pastilles de la vue', () => {
	const state = createGame({ seed: 'p3-26' }, fixtureContent);
	const view = projectView(state, [], fixtureContent);
	const action = (id: string) => view.actions.find((item) => item.id === id)!;

	it('donne le sens du point de vue du joueur', () => {
		const [cost] = action('test.fixed').costChips;
		expect(cost).toMatchObject({ identity: 'politicalBudgetCents', sense: 'cost' });
		expect(plain(cost!.value)).toBe('−10 €');
		// Une baisse du stress est un gain.
		expect(action('test.rest').effectChips[0]).toMatchObject({
			identity: 'player.stress',
			sense: 'gain',
			value: '−15'
		});
		// Fourchette sans titulaire pour la lire (B-12) : direction et intensité seulement.
		expect(action('test.random').effectChips[0]).toMatchObject({ variable: true, value: '↑↑' });
	});

	it('garde la phrase complète de chaque coût et effet', () => {
		for (const item of view.actions) {
			expect(item.costChips.map((chip) => chip.text)).toEqual(item.costs);
			expect(item.effectChips.map((chip) => chip.text)).toEqual(item.effects);
		}
	});

	it('annonce le sens des variations prévues des ressources', () => {
		expect(view.resources.map((resource) => resource.trend)).toEqual([0, 0, 0]);
		const planned = projectView(state, [{ kind: 'action', id: 'test.fixed' }], fixtureContent);
		expect(planned.resources.find((r) => r.id === 'influence')!.trend).toBe(1);
		expect(planned.resources.find((r) => r.id === 'politicalBudgetCents')!.trend).toBe(-1);
		expect(planned.plan.steps[0]!.chips.map((chip) => chip.sense)).toEqual(['cost', 'gain']);
	});
});
