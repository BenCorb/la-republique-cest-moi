/**
 * Rapport d'équilibrage du catalogue (`npm run content:report`, B-08, D-12) :
 * rendement par point de temps des actions de l'agenda (par action et format,
 * par thème et par type de carte), volumes de cartes par thème et par type,
 * montants au-delà de la fourchette habituelle (`balance.economy`) et cartes de
 * rotation plus rentables que la meilleure « toujours là » de leur thème (ou, si
 * aucune n'en produit, que la médiane des « toujours là » du catalogue, B-16b).
 *
 * Fonction pure du catalogue validé : le rapport signale, il n'échoue jamais ;
 * les bornes strictes appartiennent à `content:validate`. Les rendements sont
 * des moyennes des effets certains et aléatoires déclarés, coûts déduits ; les
 * bonus de contexte (base militante, entourage, origine) n'y entrent pas.
 */
import { actionMoneyAmounts, eventMoneyAmounts, expectedResourceDelta } from './economy.ts';
import type { ActionDefinition, AgendaCardKind, Content, ResourceId } from './types.ts';

export const REPORT_METRICS = [
	'budgetCents',
	'cashCents',
	'influence',
	'supports',
	'exposure'
] as const;
export type ReportMetric = (typeof REPORT_METRICS)[number];
export type MetricValues = Readonly<Record<ReportMetric, number>>;

export const CARD_KINDS: readonly AgendaCardKind[] = [
	'always',
	'context',
	'rotation',
	'opportunity'
];

export interface ActionYield {
	readonly id: string;
	readonly label: string;
	readonly theme: string;
	readonly card: AgendaCardKind;
	readonly family: string | null;
	readonly format: string | null;
	readonly timeCost: number;
	/** Variation moyenne par point de temps (argent en centimes). */
	readonly perPoint: MetricValues;
}

export interface GroupYield {
	readonly key: string;
	readonly label: string;
	readonly actions: number;
	readonly median: MetricValues;
	readonly max: MetricValues;
}

export interface ThemeVolume {
	readonly theme: string;
	readonly label: string;
	/** Cartes par type ; une famille à trois formats compte pour une carte. */
	readonly cards: Readonly<Record<AgendaCardKind, number>>;
	readonly total: number;
}

export interface OutOfRangeAmount {
	readonly scope: 'action' | 'event';
	readonly ownerId: string;
	readonly source: string;
	readonly path: string;
	readonly resource: 'politicalBudgetCents' | 'personalCashCents';
	readonly cents: number;
	readonly typicalMaxCents: number;
}

export interface RotationAlert {
	readonly theme: string;
	readonly actionId: string;
	readonly metric: ReportMetric;
	readonly value: number;
	/** Valeur de référence : meilleure « toujours là » du thème, ou médiane du catalogue. */
	readonly bestAlways: number;
	/** `catalogue` quand aucune « toujours là » du thème ne produit cette grandeur. */
	readonly reference: 'theme' | 'catalogue';
}

export interface ContentReport {
	readonly reportVersion: 1;
	readonly contentVersion: string;
	readonly actions: readonly ActionYield[];
	readonly byTheme: readonly GroupYield[];
	readonly byCard: readonly GroupYield[];
	readonly volumes: readonly ThemeVolume[];
	readonly outOfRange: readonly OutOfRangeAmount[];
	readonly rotationAboveAlways: readonly RotationAlert[];
}

export const CARD_LABELS: Readonly<Record<AgendaCardKind, string>> = {
	always: 'Toujours là',
	context: 'Contexte',
	rotation: 'Rotation',
	opportunity: 'Ce trimestre'
};

function resourceDelta(action: ActionDefinition, resource: ResourceId): number {
	return expectedResourceDelta(action, resource);
}

/** Valeurs brutes (non divisées par le temps) des effets d'une action. */
export function actionValues(action: ActionDefinition): MetricValues {
	let supports = 0;
	let exposure = 0;
	for (const effect of action.effects) {
		if (effect.op === 'addSupport') supports += effect.value;
		if (effect.op === 'addStat' && effect.stat === 'player.exposure') exposure += effect.value;
	}
	return {
		budgetCents: resourceDelta(action, 'politicalBudgetCents'),
		cashCents: resourceDelta(action, 'personalCashCents'),
		influence: resourceDelta(action, 'influence'),
		supports,
		exposure
	};
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

function perPoint(values: MetricValues, timeCost: number): MetricValues {
	return Object.fromEntries(
		REPORT_METRICS.map((metric) => [metric, round2(values[metric] / timeCost)])
	) as MetricValues;
}

function median(values: readonly number[]): number {
	if (values.length === 0) return 0;
	const sorted = [...values].sort((left, right) => left - right);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1
		? sorted[middle]!
		: round2((sorted[middle - 1]! + sorted[middle]!) / 2);
}

function group(key: string, label: string, list: readonly ActionYield[]): GroupYield {
	const pick = (fn: (values: number[]) => number): MetricValues =>
		Object.fromEntries(
			REPORT_METRICS.map((metric) => [metric, fn(list.map((entry) => entry.perPoint[metric]))])
		) as MetricValues;
	return {
		key,
		label,
		actions: list.length,
		median: pick(median),
		max: pick((values) => (values.length ? Math.max(...values) : 0))
	};
}

/** Actions de l'agenda : celles qui portent une carte et coûtent du temps. */
function agendaActions(content: Content): ActionDefinition[] {
	return content.actionIds
		.map((id) => content.actions[id]!)
		.filter((action) => action.card !== undefined && action.timeCost > 0);
}

export function buildContentReport(content: Content): ContentReport {
	const themeOf = new Map(
		content.actionCategories.map((category) => [category.id, category.theme ?? ''])
	);
	const actions: ActionYield[] = agendaActions(content).map((action) => ({
		id: action.id,
		label: action.label,
		theme: themeOf.get(action.category ?? '') ?? '',
		card: action.card!,
		family: action.scale?.family ?? null,
		format: action.scale?.format ?? null,
		timeCost: action.timeCost,
		perPoint: perPoint(actionValues(action), action.timeCost)
	}));

	const byTheme = content.agendaThemes
		.map((theme) =>
			group(
				theme.id,
				theme.label,
				actions.filter((entry) => entry.theme === theme.id)
			)
		)
		.filter((entry) => entry.actions > 0);
	const byCard = CARD_KINDS.map((card) =>
		group(
			card,
			CARD_LABELS[card],
			actions.filter((entry) => entry.card === card)
		)
	);

	const volumes = content.agendaThemes.map((theme) => {
		const seen = new Set<string>();
		const cards = { always: 0, context: 0, rotation: 0, opportunity: 0 };
		for (const entry of actions) {
			if (entry.theme !== theme.id) continue;
			const key = entry.family ?? entry.id;
			if (seen.has(key)) continue;
			seen.add(key);
			cards[entry.card] += 1;
		}
		return {
			theme: theme.id,
			label: theme.label,
			cards,
			total: CARD_KINDS.reduce((sum, card) => sum + cards[card], 0)
		};
	});

	const events = content.eventIds.map((id, index) => ({
		source: 'events',
		index,
		event: content.events[id]!
	}));
	const outOfRange = [
		...actionMoneyAmounts(content.actionIds.map((id) => content.actions[id]!)),
		...eventMoneyAmounts(events)
	].flatMap((amount): OutOfRangeAmount[] => {
		const band = content.balance.economy.moneyBands.find(
			(entry) => entry.scope === amount.scope && entry.resource === amount.resource
		);
		if (!band || amount.cents <= band.typicalMaxCents) return [];
		return [
			{
				scope: amount.scope,
				ownerId: amount.ownerId,
				source: amount.source,
				path: amount.path,
				resource: amount.resource,
				cents: amount.cents,
				typicalMaxCents: band.typicalMaxCents
			}
		];
	});

	// Référence (B-16b) : la meilleure « toujours là » du thème ; si aucune n'en produit,
	// la médiane des « toujours là » du catalogue qui en produisent.
	const catalogueAlways = actions.filter((entry) => entry.card === 'always');
	const catalogueReference = Object.fromEntries(
		REPORT_METRICS.map((metric) => [
			metric,
			median(catalogueAlways.map((entry) => entry.perPoint[metric]).filter((value) => value > 0))
		])
	) as MetricValues;
	const rotationAboveAlways: RotationAlert[] = [];
	for (const theme of content.agendaThemes) {
		const inTheme = actions.filter((entry) => entry.theme === theme.id);
		const always = inTheme.filter((entry) => entry.card === 'always');
		for (const entry of inTheme.filter((candidate) => candidate.card === 'rotation')) {
			for (const metric of REPORT_METRICS) {
				const best = Math.max(0, ...always.map((candidate) => candidate.perPoint[metric]));
				const reference = best > 0 ? best : catalogueReference[metric];
				if (entry.perPoint[metric] > 0 && entry.perPoint[metric] > reference) {
					rotationAboveAlways.push({
						theme: theme.id,
						actionId: entry.id,
						metric,
						value: entry.perPoint[metric],
						bestAlways: reference,
						reference: best > 0 ? 'theme' : 'catalogue'
					});
				}
			}
		}
	}

	return {
		reportVersion: 1,
		contentVersion: content.version,
		actions,
		byTheme,
		byCard,
		volumes,
		outOfRange,
		rotationAboveAlways
	};
}

// ---------------------------------------------------------------------------
// Rendu texte
// ---------------------------------------------------------------------------

const euros = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const decimals = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

const METRIC_HEADERS: Readonly<Record<ReportMetric, string>> = {
	budgetCents: 'Budget €/pt',
	cashCents: 'Perso €/pt',
	influence: 'Infl./pt',
	supports: 'Soutiens/pt',
	exposure: 'Expo./pt'
};

function formatMetric(metric: ReportMetric, value: number): string {
	return metric === 'budgetCents' || metric === 'cashCents'
		? euros.format(Math.round(value / 100))
		: decimals.format(value);
}

function table(headers: readonly string[], rows: readonly (readonly string[])[]): string {
	const widths = headers.map((header, index) =>
		Math.max(header.length, ...rows.map((row) => row[index]!.length))
	);
	const line = (cells: readonly string[]): string =>
		cells
			.map((cell, index) =>
				index === 0 ? cell.padEnd(widths[index]!) : cell.padStart(widths[index]!)
			)
			.join('  ')
			.trimEnd();
	return [
		line(headers),
		widths.map((width) => '-'.repeat(width)).join('  '),
		...rows.map(line)
	].join('\n');
}

const metricCells = (values: MetricValues): string[] =>
	REPORT_METRICS.map((metric) => formatMetric(metric, values[metric]));

export function renderContentReport(report: ContentReport): string {
	const headers = REPORT_METRICS.map((metric) => METRIC_HEADERS[metric]);
	const sections: string[] = [`Rapport d’équilibrage du catalogue (${report.contentVersion})`];

	sections.push(
		'## Rendement par action et format (moyenne par point de temps, coûts déduits)\n' +
			table(
				['Action', 'Thème', 'Carte', 'Format', 'Temps', ...headers],
				report.actions.map((entry) => [
					entry.id,
					entry.theme,
					CARD_LABELS[entry.card],
					entry.format ?? '—',
					String(entry.timeCost),
					...metricCells(entry.perPoint)
				])
			)
	);
	const groupRows = (list: readonly GroupYield[]): string[][] =>
		list.flatMap((entry) => [
			[`${entry.label} (médiane)`, String(entry.actions), ...metricCells(entry.median)],
			[`${entry.label} (max)`, '', ...metricCells(entry.max)]
		]);
	sections.push(
		'## Rendement par thème de l’agenda\n' +
			table(['Thème', 'Actions', ...headers], groupRows(report.byTheme))
	);
	sections.push(
		'## Rendement par type de carte\n' +
			table(['Carte', 'Actions', ...headers], groupRows(report.byCard))
	);
	sections.push(
		'## Volumes de cartes par thème (une famille compte pour une carte)\n' +
			table(
				['Thème', ...CARD_KINDS.map((card) => CARD_LABELS[card]), 'Total'],
				report.volumes.map((entry) => [
					entry.label,
					...CARD_KINDS.map((card) => String(entry.cards[card])),
					String(entry.total)
				])
			)
	);
	sections.push(
		'## Montants au-delà de la fourchette habituelle (balance.economy)\n' +
			(report.outOfRange.length === 0
				? 'Aucun.'
				: table(
						['Élément', 'Portée', 'Ressource', 'Montant €', 'Habituel ≤ €'],
						report.outOfRange.map((entry) => [
							entry.ownerId,
							entry.scope,
							entry.resource,
							euros.format(entry.cents / 100),
							euros.format(entry.typicalMaxCents / 100)
						])
					))
	);
	sections.push(
		'## Cartes de rotation plus rentables que leur référence « Toujours là »\n' +
			(report.rotationAboveAlways.length === 0
				? 'Aucune.'
				: table(
						['Action', 'Thème', 'Mesure', 'Valeur', 'Référence', 'Source'],
						report.rotationAboveAlways.map((entry) => [
							entry.actionId,
							entry.theme,
							METRIC_HEADERS[entry.metric],
							formatMetric(entry.metric, entry.value),
							formatMetric(entry.metric, entry.bestAlways),
							entry.reference === 'theme' ? 'thème' : 'catalogue (médiane)'
						])
					))
	);
	return sections.join('\n\n') + '\n';
}
