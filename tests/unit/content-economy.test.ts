import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONTENT_DIR, validateGameContent } from '../../scripts/validate-content.ts';
import { parseReportArgs } from '../../scripts/content-report.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import {
	buildContentReport,
	renderContentReport,
	type ContentReport
} from '../../src/lib/game/content/report.ts';
import type { ActionDefinition, Content } from '../../src/lib/game/content/types.ts';

const content = loadContent();
const report: ContentReport = buildContentReport(content);

const temporary: string[] = [];
afterEach(() => {
	for (const dir of temporary.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Copie du catalogue réel, modifiée fichier par fichier, puis validée. */
function validateWith(changes: Record<string, (data: never) => void>): string[] {
	const dir = mkdtempSync(join(tmpdir(), 'lrcm-economy-'));
	temporary.push(dir);
	cpSync(DEFAULT_CONTENT_DIR, dir, { recursive: true });
	for (const [file, change] of Object.entries(changes)) {
		const path = join(dir, file);
		const data = JSON.parse(readFileSync(path, 'utf8')) as never;
		change(data);
		writeFileSync(path, JSON.stringify(data));
	}
	return validateGameContent(dir).issues.map((issue) => issue.message);
}

interface RawAction {
	id: string;
	costs: { resource: string; amount: number }[];
	effects: { op: string; resource?: string; min?: number; max?: number }[];
}

describe('barème économique validé (B-08)', () => {
	it('accepte le catalogue réel', () => {
		expect(validateWith({})).toEqual([]);
	});

	it('refuse un montant au-delà de la borne stricte de sa fourchette', () => {
		const issues = validateWith({
			'actions.json': (data: { actions: RawAction[] }) => {
				data.actions.find((action) => action.id === 'activism.zenith')!.costs[0]!.amount =
					10_000_001;
			}
		});
		expect(issues.some((message) => message.includes('montant hors barème'))).toBe(true);
	});

	it('refuse un format majeur qui rapporte moins que le soutenu', () => {
		const issues = validateWith({
			'actions.json': (data: { actions: RawAction[] }) => {
				const gala = data.actions.find((action) => action.id === 'organization.fundraising_gala')!;
				const random = gala.effects.find((effect) => effect.op === 'addResourceRandom')!;
				random.min = 1_000;
				random.max = 2_000;
			}
		});
		expect(issues.some((message) => message.includes('le gain des formats décroît'))).toBe(true);
	});

	it('fait payer un minimum incompressible, même au train de vie le plus sobre (créateur, 1er décembre 2026)', () => {
		const sorted = content.lifestyleIds
			.map((id) => content.lifestyles[id]!)
			.sort((left, right) => left.level - right.level);
		expect(sorted[0]!.id).toBe(content.wealth.defaultLifestyle);
		expect(sorted[0]!.costCents).toBeGreaterThan(0);
		// Le mi-temps le moins payé ne couvre pas le train de vie modeste : l'emploi compte.
		const cheapestJob = Math.min(
			...content.jobIds
				.map((id) => content.jobs[id]!)
				.filter((job) => !job.sinecure)
				.map((job) => job.salaryCents)
		);
		const modest = content.lifestyles['lifestyle.modest']!.costCents;
		expect(cheapestJob / 2).toBeLessThan(modest);
		expect(cheapestJob).toBeGreaterThanOrEqual(modest);
	});

	it('exige des trains de vie croissants', () => {
		const issues = validateWith({
			'wealth.json': (data: { lifestyles: { level: number; costCents: number }[] }) => {
				for (const lifestyle of data.lifestyles) lifestyle.costCents = 100_000;
			}
		});
		expect(issues.some((message) => message.includes('ne croît pas avec le niveau'))).toBe(true);
	});

	it('exige des recherches, paliers militants et salaires croissants', () => {
		const issues = validateWith({
			'balance.json': (data: {
				entourage: {
					search: { levels: Record<string, { costCents: number }> };
					recruitment: { salaryCurve: { percent: number }[] };
				};
				activists: { tiers: { upkeepCents: number }[] };
			}) => {
				data.entourage.search.levels.headhunt!.costCents = 1;
				data.entourage.recruitment.salaryCurve.at(-1)!.percent = 1;
				data.activists.tiers.at(-1)!.upkeepCents = 0;
			}
		});
		expect(issues.some((message) => message.includes('le coût des recherches croît'))).toBe(true);
		expect(issues.some((message) => message.includes('la courbe de salaire décroît'))).toBe(true);
		expect(issues.some((message) => message.includes('inférieurs au palier précédent'))).toBe(true);
	});

	it('refuse une fourchette habituelle au-delà de sa borne stricte', () => {
		const issues = validateWith({
			'balance.json': (data: { economy: { moneyBands: { typicalMaxCents: number }[] } }) => {
				data.economy.moneyBands[0]!.typicalMaxCents = 999_999_999;
			}
		});
		expect(issues.some((message) => message.includes('fourchette habituelle'))).toBe(true);
	});
});

describe('rapport content:report (B-08, D-12)', () => {
	it('mesure chaque action de l’agenda une fois, procédures exclues', () => {
		const agenda = content.actionIds.filter((id) => {
			const action = content.actions[id]!;
			return action.card !== undefined && action.timeCost > 0;
		});
		expect(report.actions.map((entry) => entry.id)).toEqual(agenda);
		expect(report.actions.some((entry) => content.actions[entry.id]!.procedure)).toBe(false);
	});

	it('calcule le rendement moyen par point de temps, coûts déduits', () => {
		const action = content.actions['organization.fundraising_dinner']!;
		const random = action.effects.find((effect) => effect.op === 'addResourceRandom');
		const cost = action.costs.find((entry) => entry.resource === 'politicalBudgetCents')!.amount;
		if (random?.op !== 'addResourceRandom') throw new Error('collecte sans gain aléatoire');
		const expected = ((random.min + random.max) / 2 - cost) / action.timeCost;
		const entry = report.actions.find((candidate) => candidate.id === action.id)!;
		expect(entry.perPoint.budgetCents).toBeCloseTo(expected, 2);
		expect(entry.format).toBe('sustained');
		expect(entry.theme).toBe('network');
	});

	it('compte les cartes par thème et par type, une famille pour une carte', () => {
		const field = report.volumes.find((entry) => entry.theme === 'field')!;
		expect(field.cards).toEqual({ always: 2, context: 4, rotation: 16, opportunity: 4 });
		const network = report.volumes.find((entry) => entry.theme === 'network')!;
		expect(network.cards.always).toBe(2);
		expect(report.volumes.map((entry) => entry.theme)).toEqual(
			content.agendaThemes.map((theme) => theme.id)
		);
	});

	it('agrège par thème et par type de carte (médiane ≤ maximum)', () => {
		for (const group of [...report.byTheme, ...report.byCard]) {
			for (const metric of Object.keys(group.median) as (keyof typeof group.median)[]) {
				expect(group.median[metric]).toBeLessThanOrEqual(group.max[metric]);
			}
		}
		expect(report.byCard.map((group) => group.key)).toEqual([
			'always',
			'context',
			'rotation',
			'opportunity'
		]);
	});

	it('signale les montants au-delà de la fourchette habituelle, sous la borne stricte', () => {
		for (const amount of report.outOfRange) {
			const band = content.balance.economy.moneyBands.find(
				(entry) => entry.scope === amount.scope && entry.resource === amount.resource
			)!;
			expect(amount.cents).toBeGreaterThan(band.typicalMaxCents);
			expect(amount.cents).toBeLessThanOrEqual(band.maxCents);
		}
	});

	it('ne signale aucune rotation au-delà de sa référence dans le catalogue (B-16b)', () => {
		expect(report.rotationAboveAlways).toEqual([]);
	});

	it('signale une rotation plus rentable que sa référence « toujours là »', () => {
		const leaflets = content.actions['activism.leaflets']!;
		const boosted = (
			category: string,
			id: string,
			effects: ActionDefinition['effects']
		): ActionDefinition => ({
			...leaflets,
			id,
			category,
			card: 'rotation',
			timeCost: 5,
			costs: [],
			effects
		});
		const field = boosted('activism', 'activism.too_good', [
			{ op: 'addSupport', group: 'support.working_class', value: 3 }
		]);
		// Aucune « toujours là » des Médias ne produit d'influence : référence du catalogue.
		const media = boosted('media', 'media.too_good', [
			{ op: 'addResource', resource: 'influence', value: 5 }
		]);
		const tweaked: Content = {
			...content,
			actions: { ...content.actions, [field.id]: field, [media.id]: media },
			actionIds: [...content.actionIds, field.id, media.id]
		};
		const alerts = buildContentReport(tweaked).rotationAboveAlways;
		const fieldAlert = alerts.find((alert) => alert.actionId === field.id)!;
		expect(fieldAlert).toMatchObject({ theme: 'field', metric: 'supports', reference: 'theme' });
		const always = report.actions.filter(
			(entry) => entry.theme === 'field' && entry.card === 'always'
		);
		expect(Math.max(...always.map((entry) => entry.perPoint.supports))).toBe(fieldAlert.bestAlways);
		expect(alerts.find((alert) => alert.actionId === media.id)).toMatchObject({
			theme: 'media',
			metric: 'influence',
			reference: 'catalogue',
			value: 1
		});
	});

	it('rend un texte en sections, stable pour le même catalogue', () => {
		const text = renderContentReport(report);
		for (const heading of [
			'## Rendement par action et format',
			'## Rendement par thème de l’agenda',
			'## Rendement par type de carte',
			'## Volumes de cartes par thème',
			'## Montants au-delà de la fourchette habituelle',
			'## Cartes de rotation plus rentables'
		]) {
			expect(text).toContain(heading);
		}
		expect(renderContentReport(buildContentReport(content))).toBe(text);
	});

	it('lit ses options', () => {
		expect(parseReportArgs([])).toEqual({ format: 'text', output: null });
		expect(parseReportArgs(['--format', 'json', '--output', 'r.json'])).toEqual({
			format: 'json',
			output: 'r.json'
		});
		expect(parseReportArgs(['--help'])).toBeNull();
		expect(() => parseReportArgs(['--format', 'csv'])).toThrow('Format inconnu');
		expect(() => parseReportArgs(['--seed', 'x'])).toThrow('Option inconnue');
	});
});
