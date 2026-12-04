<script lang="ts">
	import { tip } from '#lib/components/common/tip.ts';
	import type { PlanView } from '#lib/game/app/view-model.ts';
	import { planSegments } from './plan-segments.ts';

	/**
	 * Barre de temps du plan (P3-26) : segments par thème, temps des mandats
	 * hachuré, légende facultative. Le texte du compteur est donné à côté par
	 * l'appelant ; la barre porte aussi une valeur accessible.
	 */
	interface Props {
		plan: PlanView;
		legend?: boolean;
		thin?: boolean;
	}

	let { plan, legend = false, thin = false }: Props = $props();
	const segments = $derived(planSegments(plan));
</script>

<div
	class="rc-timeplan__bar {thin ? '!h-2' : ''}"
	role="meter"
	aria-label="Temps utilisé"
	aria-valuemin={0}
	aria-valuemax={plan.timeAvailable}
	aria-valuenow={plan.timeUsed}
	aria-valuetext="{plan.timeUsed} points utilisés sur {plan.timeAvailable}"
>
	{#each segments as segment (segment.key)}
		<span
			class="rc-timeplan__seg {segment.reserved
				? 'rc-timeplan__seg--reserved'
				: segment.rest
					? 'rc-timeplan__seg--rest'
					: ''}"
			style:flex-basis="{segment.width}%"
			style:--theme={segment.color}
			use:tip={`${segment.label} : ${segment.points}`}
		></span>
	{/each}
</div>
{#if legend && segments.length > 0}
	<ul class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
		{#each segments as segment (segment.key)}
			<li class="flex items-center gap-1">
				<span
					class="inline-block size-2.5 rounded-sm {segment.reserved
						? 'rc-timeplan__seg--reserved'
						: segment.rest
							? 'rc-timeplan__seg--rest'
							: ''}"
					style:background={segment.reserved || segment.rest ? undefined : segment.color}
					aria-hidden="true"
				></span>
				{segment.label}
				{segment.points}
			</li>
		{/each}
	</ul>
{/if}
