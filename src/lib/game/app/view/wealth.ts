/**
 * Projection du patrimoine et du train de vie (fiche patrimoine).
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Point d’entrée : `../view-model.ts`.
 */
import type { Content } from '../../content/types.ts';
import type { GameState, PlanStep } from '../../engine/index.ts';
import {
	aboveOriginSupportPenalty,
	activeLoans,
	assetIncome,
	assetProceeds,
	assetsValue,
	downgradeStress,
	formatTurn,
	netWorth
} from '../../engine/index.ts';
import { formatMoney } from '../format.ts';
import type { CatalogItemView, UpgradeView } from './agenda.ts';
import { addability } from './agenda.ts';
import { upgradeLabel } from './shared.ts';

export interface AssetView {
	readonly instanceId: string;
	readonly label: string;
	readonly acquired: string;
	readonly value: string;
	/** Revenu du trimestre en cours, `null` avant le premier trimestre actif. */
	readonly income: string | null;
	readonly proceeds: string;
	readonly lost: boolean;
	/** Vente (démarche, B-05) : étape à signer ou à annuler, possibilité, motif. */
	readonly sale: {
		readonly step: PlanStep | null;
		readonly addable: boolean;
		readonly reason: string | null;
		readonly planned: boolean;
	};
}

/** Changement de train de vie, avec ce qu'il fait au stress et au regard du milieu (B-31). */
export type LifestyleActionView = CatalogItemView & {
	/** « Apaise : − 3 de stress par trimestre. Au-dessus de votre milieu : … » ; `null` si rien. */
	readonly note: string | null;
};

export interface WealthView {
	readonly netWorth: string;
	readonly cash: string;
	readonly assetsValue: string;
	readonly lifestyle: {
		readonly label: string;
		readonly description: string;
		readonly cost: string;
	};
	/** Changements de train de vie : démarches (B-05) signées depuis le patrimoine. */
	readonly lifestyleActions: readonly LifestyleActionView[];
	readonly owned: readonly AssetView[];
	readonly offers: readonly UpgradeView[];
	/** Prêts en cours (B-09) : reste dû et échéance, du plus ancien au plus récent. */
	readonly loans: readonly {
		readonly key: string;
		readonly label: string;
		readonly detail: string;
	}[];
}

export function buildWealth(
	state: GameState,
	plan: readonly PlanStep[],
	procedures: readonly CatalogItemView[],
	offers: readonly UpgradeView[],
	content: Content
): WealthView {
	const lifestyle = content.lifestyles[state.player.lifestyle];
	const sellActionId =
		content.actionIds.find((id) => content.actions[id]?.target === 'asset') ?? null;
	const selling = new Set(
		plan.flatMap((step) =>
			step.kind === 'action' && step.id === sellActionId && step.target ? [step.target] : []
		)
	);
	const owned = state.upgrades.flatMap((upgrade): AssetView[] => {
		const definition = content.upgrades[upgrade.upgradeId];
		if (!definition?.asset || upgrade.valueCents === null) return [];
		const step: PlanStep | null = sellActionId
			? { kind: 'action', id: sellActionId, target: upgrade.instanceId }
			: null;
		const planned = selling.has(upgrade.instanceId);
		const check = step && !planned ? addability(state, plan, step, content) : null;
		const income = assetIncome(upgrade, content);
		return [
			{
				instanceId: upgrade.instanceId,
				label: upgradeLabel(upgrade.upgradeId, state, content, true),
				acquired: formatTurn(upgrade.acquiredTurn),
				value: formatMoney(upgrade.valueCents),
				income: upgrade.acquiredTurn < state.turn ? formatMoney(income) : null,
				proceeds: formatMoney(assetProceeds(upgrade, content)),
				lost: upgrade.valueCents === 0,
				sale: {
					step,
					addable: check?.addable ?? false,
					reason: planned ? null : (check?.reason ?? null),
					planned
				}
			}
		];
	});
	return {
		netWorth: formatMoney(netWorth(state.resources, state.upgrades)),
		cash: formatMoney(state.resources.personalCashCents),
		assetsValue: formatMoney(assetsValue(state.upgrades)),
		lifestyle: {
			label: lifestyle?.label ?? state.player.lifestyle,
			description: lifestyle?.description ?? '',
			cost: formatMoney(lifestyle?.costCents ?? 0)
		},
		lifestyleActions: procedures.flatMap((item): LifestyleActionView[] => {
			const effect = content.actions[item.id]?.effects.find((entry) => entry.op === 'setLifestyle');
			return effect?.op === 'setLifestyle'
				? [{ ...item, note: lifestyleNote(effect.lifestyle, state, content) }]
				: [];
		}),
		owned,
		offers,
		loans: activeLoans(state.finance).map((loan) => ({
			key: loan.loanId,
			label: `${loan.kind === 'campaign' ? 'Prêt de campagne' : 'Prêt personnel'} de ${formatMoney(loan.principalCents)}`,
			detail:
				loan.status === 'awaiting_refund'
					? `${formatMoney(loan.balanceCents)} dus, en attente du remboursement public de la campagne`
					: `Reste dû : ${formatMoney(loan.balanceCents)} · échéance de ${formatMoney(loan.installmentCents)} par trimestre${loan.defaults > 0 ? ` · ${loan.defaults} échéance${loan.defaults > 1 ? 's' : ''} impayée${loan.defaults > 1 ? 's' : ''}` : ''}`
		}))
	};
}

/**
 * Ce que change un train de vie, en clair (B-31, N5b) : stress du confort,
 * déclassement d'une origine aisée, contrepartie d'un train de vie au-dessus de
 * son milieu pour les autres.
 */
export function lifestyleNote(
	lifestyleId: string,
	state: GameState,
	content: Content
): string | null {
	const parts: string[] = [];
	const relief = content.lifestyles[lifestyleId]?.stressPerTurn ?? 0;
	if (relief < 0) parts.push(`Apaise : − ${-relief} de stress par trimestre.`);
	const downgrade = downgradeStress(lifestyleId, state.player.origin, content);
	if (downgrade > 0) {
		parts.push(`Sous le train de vie de votre milieu : + ${downgrade} de stress par trimestre.`);
	}
	const rule = content.wealth.aboveOrigin;
	const above = aboveOriginSupportPenalty(rule.group, lifestyleId, state.player.origin, content);
	if (above > 0) {
		const group = (content.supportGroups[rule.group]?.label ?? rule.group).toLocaleLowerCase('fr');
		parts.push(
			`Au-dessus de votre milieu : soutien des ${group} tiré vers le bas (− ${above}), et la presse guette l’élu qui « ne se refuse rien ».`
		);
	}
	return parts.length > 0 ? parts.join(' ') : null;
}
