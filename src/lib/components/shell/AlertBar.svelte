<script lang="ts">
	import {
		ChevronDown,
		ChevronUp,
		Info,
		OctagonExclamationPoint,
		TriangleExclamationPoint
	} from '@lucide/svelte';
	import AlertList from '#lib/components/common/AlertList.svelte';
	import { tip } from '#lib/components/common/tip.ts';
	import type { Alert } from '#lib/game/app/view-model.ts';

	/**
	 * Alertes de la barre du bas (P3-13, redesign B-21) : la première urgence est
	 * écrite (tronquée, texte complet en infobulle) ; « à traiter » aussi s'il n'y
	 * en a qu'une ; sinon, et pour les informations, une pastille à compteur ouvre
	 * la liste au-dessus de la barre (Échap la referme).
	 */
	interface Props {
		alerts: readonly Alert[];
	}

	let { alerts }: Props = $props();
	let expanded = $state<'warning' | 'info' | null>(null);

	const danger = $derived(alerts.filter((alert) => alert.level === 'danger'));
	const warning = $derived(alerts.filter((alert) => alert.level === 'warning'));
	const info = $derived(alerts.filter((alert) => alert.level === 'info'));
	const opened = $derived(
		expanded === 'warning' ? warning : expanded === 'info' ? info : ([] as Alert[])
	);

	function toggle(level: 'warning' | 'info'): void {
		expanded = expanded === level ? null : level;
	}
</script>

<svelte:window
	onkeydown={(event: KeyboardEvent) => {
		if (event.key === 'Escape') expanded = null;
	}}
/>

<!-- Barre du bas (B-21) : urgences en aplat rouge, « à traiter » encadré, informations
     discrètes ; les listes s'ouvrent vers le haut. -->
<section
	class="relative flex min-w-0 shrink-[4] items-center gap-2"
	aria-label="Alertes"
	data-testid="alert-bar"
>
	{#each danger.slice(0, 1) as alert, index (index)}
		<p class="rc-alert rc-alert--urgent min-h-7 min-w-0" use:tip={alert.text}>
			<OctagonExclamationPoint class="size-4 shrink-0" aria-hidden="true" />
			<span class="rc-alert__kind shrink-0 whitespace-nowrap">
				Urgent<span class="sr-only"> :</span>
			</span>
			<span class="min-w-0 truncate">{alert.text}</span>
		</p>
	{/each}
	{#if danger.length > 1}
		<span class="sr-only">
			{#each danger.slice(1) as alert, index (index)}Urgent : {alert.text}.
			{/each}
		</span>
	{/if}
	{#if warning.length === 1 && danger.length === 0}
		<p class="rc-alert rc-alert--todo min-h-7 min-w-0" use:tip={warning[0]!.text}>
			<TriangleExclamationPoint class="size-4 shrink-0" aria-hidden="true" />
			<span class="rc-alert__kind shrink-0 whitespace-nowrap">
				À traiter<span class="sr-only"> :</span>
			</span>
			<span class="min-w-0 truncate font-medium text-ink">{warning[0]!.text}</span>
		</p>
	{:else if warning.length > 0}
		<button
			type="button"
			class="rc-alert rc-alert--todo min-h-7 shrink-0"
			aria-expanded={expanded === 'warning'}
			aria-controls="alert-bar-list"
			onclick={() => toggle('warning')}
		>
			<TriangleExclamationPoint class="size-4" aria-hidden="true" />
			{warning.length} à traiter
			{#if expanded === 'warning'}<ChevronDown
					class="size-3.5"
					aria-hidden="true"
				/>{:else}<ChevronUp class="size-3.5" aria-hidden="true" />{/if}
		</button>
	{/if}
	{#if info.length > 0}
		<button
			type="button"
			class="rc-alert rc-alert--info min-h-7 shrink-0 hover:bg-surface"
			aria-expanded={expanded === 'info'}
			aria-controls="alert-bar-list"
			aria-label="{info.length} information{info.length > 1 ? 's' : ''}"
			onclick={() => toggle('info')}
		>
			<Info class="size-4 text-primary" aria-hidden="true" />
			{info.length} info{info.length > 1 ? 's' : ''}
			{#if expanded === 'info'}<ChevronDown class="size-3.5" aria-hidden="true" />{:else}<ChevronUp
					class="size-3.5"
					aria-hidden="true"
				/>{/if}
		</button>
	{/if}
	{#if opened.length > 0}
		<div
			id="alert-bar-list"
			class="absolute bottom-full left-0 z-30 mb-3 max-h-[60vh] w-[min(40rem,calc(100vw-2.5rem))] overflow-y-auto rounded-lg border border-line bg-canvas p-2 shadow-[var(--shadow-window)]"
		>
			<AlertList alerts={opened} />
		</div>
	{/if}
</section>
