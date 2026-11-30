<script lang="ts">
	import { ChevronDown, ChevronUp, Compass, X } from '@lucide/svelte';
	import type { FirstStepsView } from '#lib/game/app/view-model.ts';
	import { TAB_LABELS, type GameTab } from './tabs.ts';

	/**
	 * Premiers pas guidés (P3-40) : ligne compacte dépliable à l’onglet Trimestre, bulle sur
	 * l'onglet où agir. Aucun effet de jeu ; masquable, réactivable à l'accueil.
	 */
	interface Props {
		steps: FirstStepsView;
		tab: GameTab;
		onTab: (tab: GameTab) => void;
		onHide: () => void;
	}

	let { steps, tab, onTab, onHide }: Props = $props();
	const current = $derived(steps.current);
	const full = $derived(tab === 'quarter');
	/** Consigne et liste des étapes : repliées par défaut. */
	let expanded = $state(false);
</script>

{#if current && full}
	<!-- Onglet Trimestre : une seule ligne (pistes UI 4) ; consigne et liste des étapes
	     dépliables, repliées par défaut, pour laisser l'agenda au-dessus de la ligne de flottaison. -->
	<aside
		class="mb-4 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2"
		aria-label="Premiers pas"
		data-testid="first-steps"
	>
		<div class="flex items-center gap-3">
			<Compass class="size-4 shrink-0 text-primary" aria-hidden="true" />
			<p
				class="shrink-0 text-xs font-semibold tracking-wide whitespace-nowrap text-primary uppercase"
			>
				Premiers pas · {steps.doneCount + 1}/{steps.steps.length}
			</p>
			<p class="min-w-0 flex-1 truncate text-sm font-semibold" title={current.label}>
				{current.label}
			</p>
			<button
				type="button"
				class="flex shrink-0 items-center gap-1 text-xs whitespace-nowrap text-primary underline"
				aria-expanded={expanded}
				aria-controls="first-steps-detail"
				onclick={() => (expanded = !expanded)}
			>
				{#if expanded}
					<ChevronUp class="size-3.5" aria-hidden="true" /> Masquer les étapes
				{:else}
					<ChevronDown class="size-3.5" aria-hidden="true" /> Voir les étapes
				{/if}
			</button>
			{#if current.tab !== tab}
				<button
					type="button"
					class="btn-secondary btn-small shrink-0 whitespace-nowrap"
					onclick={() => onTab(current.tab)}
				>
					Aller à : {TAB_LABELS[current.tab]}
				</button>
			{/if}
			<button
				type="button"
				class="shrink-0 rounded p-1 text-muted hover:text-ink"
				aria-label="Masquer les premiers pas"
				onclick={onHide}
			>
				<X class="size-4" aria-hidden="true" />
			</button>
		</div>
		{#if expanded}
			<div id="first-steps-detail" class="mt-2 pl-7">
				<p class="text-sm text-muted">{current.hint}</p>
				<ol class="mt-2 flex flex-col gap-1 text-sm">
					{#each steps.steps as step (step.id)}
						<li class={step.done ? 'text-muted line-through' : ''}>
							{step.done ? '✓' : '·'}
							{step.label}
						</li>
					{/each}
				</ol>
			</div>
		{/if}
	</aside>
{:else if current && current.tab === tab}
	<aside
		class="mb-4 rounded-lg border border-primary/40 bg-primary/5 p-4"
		aria-label="Premiers pas"
		data-testid="first-steps-bubble"
	>
		<div class="flex items-start gap-3">
			<Compass class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
			<div class="flex-1">
				<p class="text-xs font-semibold tracking-wide text-primary uppercase">
					Premiers pas · {steps.doneCount + 1}/{steps.steps.length}
				</p>
				<p class="mt-1 font-semibold">{current.label}</p>
				<p class="mt-1 text-sm text-muted">{current.hint}</p>
			</div>
			<button
				type="button"
				class="rounded p-1 text-muted hover:text-ink"
				aria-label="Masquer les premiers pas"
				onclick={onHide}
			>
				<X class="size-4" aria-hidden="true" />
			</button>
		</div>
	</aside>
{/if}
