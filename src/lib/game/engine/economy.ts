/**
 * Économie récurrente des améliorations (ARCHITECTURE.md §5.1 étape 3, §8.1).
 *
 * Règles du prototype :
 *   - un exemplaire acheté au trimestre T est « en attente » pendant T et produit
 *     à partir de T+1 ;
 *   - toutes les charges sont d'abord prélevées, exemplaire par exemplaire dans
 *     l'ordre d'acquisition, chacune sur sa trésorerie ;
 *   - un exemplaire dont les charges ne peuvent pas être payées en totalité est
 *     suspendu pour le trimestre : rien n'est prélevé, rien n'est produit, et la
 *     suspension figure au journal (pas de dette implicite) ;
 *   - les exemplaires actifs produisent ensuite.
 * Fonction pure et déterministe : la même fonction sert à la prévision et à la
 * résolution du trimestre.
 */
import {
	RESOURCE_IDS,
	type Content,
	type ResourceAmount,
	type ResourceId,
	type Resources
} from '../content/types.ts';
import type { Turn } from './calendar.ts';
import type { OwnedUpgrade, ProducerRecord, ResourceChange } from './state.ts';

export type ProducerStatus = 'active' | 'suspended' | 'pending';

export interface ProducerForecast {
	readonly instanceId: string;
	readonly upgradeId: string;
	readonly status: ProducerStatus;
	readonly upkeep: readonly ResourceAmount[];
	readonly production: readonly ResourceAmount[];
}

export interface LifestyleCharge {
	readonly lifestyleId: string;
	readonly costCents: number;
	/**
	 * Argent personnel insuffisant pour le train de vie choisi : le joueur se
	 * replie sur le plus coûteux des trains de vie moins chers qu'il peut payer,
	 * ou, sans rien pouvoir payer, vit au plus sobre sans rien prélever.
	 */
	readonly unpaid: boolean;
	/** Train de vie réellement vécu ce trimestre (le choisi, ou celui du repli). */
	readonly livedId: string;
	/** Montant réellement prélevé, en centimes. */
	readonly paidCents: number;
}

/**
 * Train de vie du trimestre (passe d'équilibrage du 1er décembre 2026) : il se
 * paie en entier ; à défaut, repli sur le plus coûteux des trains de vie moins
 * chers que l'argent personnel couvre ; sans aucun, le plus sobre, impayé.
 */
export function lifestyleCharge(
	lifestyleId: string,
	cashCents: number,
	content: Content
): LifestyleCharge {
	const costCents = content.lifestyles[lifestyleId]?.costCents ?? 0;
	if (costCents <= cashCents) {
		return { lifestyleId, costCents, unpaid: false, livedId: lifestyleId, paidCents: costCents };
	}
	const fallback = content.lifestyleIds
		.map((id) => content.lifestyles[id]!)
		.filter((option) => option.costCents < costCents && option.costCents <= cashCents)
		.sort((left, right) => right.costCents - left.costCents)[0];
	return {
		lifestyleId,
		costCents,
		unpaid: true,
		livedId: fallback?.id ?? content.wealth.defaultLifestyle,
		paidCents: fallback?.costCents ?? 0
	};
}

export interface EconomyResult {
	/** Train de vie, prélevé avant les charges de l'organisation. */
	readonly lifestyle: LifestyleCharge;
	readonly producers: readonly ProducerForecast[];
	readonly resources: Resources;
	/** Variation nette de l'économie par ressource (non nulle). */
	readonly changes: readonly ResourceChange[];
}

/** Un exemplaire produit pendant un trimestre postérieur à son achat. */
export function isProducing(upgrade: OwnedUpgrade, turn: Turn): boolean {
	return upgrade.acquiredTurn < turn;
}

function netChanges(deltas: ReadonlyMap<ResourceId, number>): ResourceChange[] {
	return RESOURCE_IDS.flatMap((resource) => {
		const delta = deltas.get(resource) ?? 0;
		return delta === 0 ? [] : [{ resource, delta }];
	});
}

/** Revenu passif trimestriel d'un actif : quart du rendement annuel de sa valeur, arrondi à l'euro inférieur. */
export function assetIncome(upgrade: OwnedUpgrade, content: Content): number {
	const asset = content.upgrades[upgrade.upgradeId]?.asset;
	if (!asset || upgrade.valueCents === null || asset.annualYieldPercent <= 0) return 0;
	return Math.floor((upgrade.valueCents * asset.annualYieldPercent) / 400 / 100) * 100;
}

/** Avertissement d'un train de vie que l'argent personnel ne couvre pas. */
export function lifestyleWarning(charge: LifestyleCharge, content: Content): string {
	const label = (id: string): string => content.lifestyles[id]?.label ?? id;
	if (charge.paidCents > 0) {
		return `« ${label(charge.lifestyleId)} » n’est pas couvert par votre argent personnel : repli sur « ${label(charge.livedId).toLocaleLowerCase('fr')} », et du stress en plus.`;
	}
	return `Même « ${label(charge.livedId).toLocaleLowerCase('fr')} » n’est pas couvert par votre argent personnel : fins de mois impossibles, et du stress en plus. Un emploi ou des missions vous renfloueraient.`;
}

export function resolveEconomy(
	resources: Resources,
	upgrades: readonly OwnedUpgrade[],
	turn: Turn,
	content: Content,
	lifestyleId: string = content.wealth.defaultLifestyle
): EconomyResult {
	const current: Record<ResourceId, number> = { ...resources };
	const deltas = new Map<ResourceId, number>();
	const add = (resource: ResourceId, delta: number): void => {
		current[resource] += delta;
		deltas.set(resource, (deltas.get(resource) ?? 0) + delta);
	};

	// 0. Train de vie, payé en entier, sinon repli sur un train de vie moins cher.
	const lifestyle = lifestyleCharge(lifestyleId, current.personalCashCents, content);
	if (lifestyle.paidCents > 0) add('personalCashCents', -lifestyle.paidCents);

	// 1. Charges, dans l'ordre d'acquisition.
	const producers: ProducerForecast[] = upgrades.map((owned) => {
		const definition = content.upgrades[owned.upgradeId];
		if (!definition) throw new Error(`Amélioration inconnue : ${owned.upgradeId}`);
		const income = assetIncome(owned, content);
		const base = {
			instanceId: owned.instanceId,
			upgradeId: owned.upgradeId,
			upkeep: definition.upkeep,
			production:
				income > 0
					? [...definition.production, { resource: 'personalCashCents' as const, amount: income }]
					: definition.production
		};
		if (!isProducing(owned, turn)) return { ...base, status: 'pending' };
		const affordable = definition.upkeep.every((cost) => current[cost.resource] >= cost.amount);
		if (!affordable) return { ...base, status: 'suspended' };
		for (const cost of definition.upkeep) add(cost.resource, -cost.amount);
		return { ...base, status: 'active' };
	});

	// 2. Production des exemplaires actifs.
	for (const producer of producers) {
		if (producer.status !== 'active') continue;
		for (const output of producer.production) add(output.resource, output.amount);
	}

	return { lifestyle, producers, resources: current, changes: netChanges(deltas) };
}

/**
 * Journal du trimestre : un relevé par définition, dans l'ordre de première
 * acquisition : nombres d'exemplaires actifs et suspendus, variation cumulée.
 */
export function economyRecords(result: EconomyResult): ProducerRecord[] {
	const groups = new Map<
		string,
		{ active: number; suspended: number; deltas: Map<ResourceId, number> }
	>();
	for (const producer of result.producers) {
		if (producer.status === 'pending') continue;
		let group = groups.get(producer.upgradeId);
		if (!group) {
			group = { active: 0, suspended: 0, deltas: new Map() };
			groups.set(producer.upgradeId, group);
		}
		if (producer.status === 'suspended') {
			group.suspended += 1;
			continue;
		}
		group.active += 1;
		for (const cost of producer.upkeep) {
			group.deltas.set(cost.resource, (group.deltas.get(cost.resource) ?? 0) - cost.amount);
		}
		for (const output of producer.production) {
			group.deltas.set(output.resource, (group.deltas.get(output.resource) ?? 0) + output.amount);
		}
	}
	return [...groups].map(([upgradeId, group]) => ({
		upgradeId,
		active: group.active,
		suspended: group.suspended,
		changes: netChanges(group.deltas)
	}));
}
