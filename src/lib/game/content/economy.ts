/**
 * Montants du catalogue (B-08, décision 0003) : relevé commun à la validation
 * (bornes strictes, `content:validate`) et au rapport d'équilibrage
 * (`content:report`). Fonctions pures sur les définitions, sans état de partie.
 */
import type {
	ActionDefinition,
	Effect,
	EventDefinition,
	MoneyBandScope,
	ResourceAmount,
	ResourceId
} from './types.ts';

export type MoneyResource = Extract<ResourceId, 'politicalBudgetCents' | 'personalCashCents'>;

export const MONEY_RESOURCES: readonly MoneyResource[] = [
	'politicalBudgetCents',
	'personalCashCents'
];

const isMoney = (resource: ResourceId): resource is MoneyResource =>
	resource === 'politicalBudgetCents' || resource === 'personalCashCents';

/** Un montant isolé du catalogue, en valeur absolue, avec son emplacement. */
export interface MoneyAmount {
	readonly scope: MoneyBandScope;
	readonly source: string;
	readonly path: string;
	readonly ownerId: string;
	readonly resource: MoneyResource;
	readonly cents: number;
}

function costAmounts(
	costs: readonly ResourceAmount[],
	base: Omit<MoneyAmount, 'resource' | 'cents' | 'path'>,
	path: string
): MoneyAmount[] {
	return costs.flatMap((cost, index) =>
		isMoney(cost.resource)
			? [{ ...base, path: `${path}[${index}]`, resource: cost.resource, cents: cost.amount }]
			: []
	);
}

function effectAmounts(
	effects: readonly Effect[],
	base: Omit<MoneyAmount, 'resource' | 'cents' | 'path'>,
	path: string
): MoneyAmount[] {
	return effects.flatMap((effect, index): MoneyAmount[] => {
		const at = `${path}[${index}]`;
		if (effect.op === 'addResource' && isMoney(effect.resource)) {
			return [{ ...base, path: at, resource: effect.resource, cents: Math.abs(effect.value) }];
		}
		if (effect.op === 'addResourceRandom' && isMoney(effect.resource)) {
			const cents = Math.max(Math.abs(effect.min), Math.abs(effect.max));
			return [{ ...base, path: at, resource: effect.resource, cents }];
		}
		return [];
	});
}

/** Montants des actions : coûts et effets monétaires. */
export function actionMoneyAmounts(actions: readonly ActionDefinition[]): MoneyAmount[] {
	return actions.flatMap((action, index) => {
		const base = { scope: 'action' as const, source: 'actions.json', ownerId: action.id };
		return [
			...costAmounts(action.costs, base, `actions[${index}].costs`),
			...effectAmounts(action.effects, base, `actions[${index}].effects`)
		];
	});
}

/** Montants des événements : effets immédiats, coûts et effets de chaque choix. */
export function eventMoneyAmounts(
	events: readonly {
		readonly source: string;
		readonly index: number;
		readonly event: EventDefinition;
	}[]
): MoneyAmount[] {
	return events.flatMap(({ source, index, event }) => {
		const base = { scope: 'event' as const, source, ownerId: event.id };
		const at = `events[${index}]`;
		if (!event.blocking) return effectAmounts(event.effects, base, `${at}.effects`);
		return event.choices.flatMap((choice, choiceIndex) => [
			...costAmounts(choice.costs, base, `${at}.choices[${choiceIndex}].costs`),
			...effectAmounts(choice.effects, base, `${at}.choices[${choiceIndex}].effects`)
		]);
	});
}

/** Variation attendue d'une ressource par une action : effets moyens moins coûts. */
export function expectedResourceDelta(action: ActionDefinition, resource: ResourceId): number {
	const cost = action.costs
		.filter((entry) => entry.resource === resource)
		.reduce((sum, entry) => sum + entry.amount, 0);
	const gain = action.effects.reduce((sum, effect) => {
		if (effect.op === 'addResource' && effect.resource === resource) return sum + effect.value;
		if (effect.op === 'addResourceRandom' && effect.resource === resource) {
			return sum + (effect.min + effect.max) / 2;
		}
		return sum;
	}, 0);
	return gain - cost;
}
