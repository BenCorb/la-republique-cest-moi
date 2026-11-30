<script lang="ts">
	import { ChevronRight, Hammer, ScrollText, TriangleExclamationPoint } from '@lucide/svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import Meter from '#lib/components/tabs/Meter.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { PledgeView } from '#lib/game/app/view-model.ts';

	/**
	 * Promesses en cours en cartes (refonte de l'onglet Politique, B-21) : avancement,
	 * échéance, « Préparer la réforme ». Un clic ouvre la fiche de la promesse. Les
	 * promesses annoncées sont dans la fiche de leur scrutin, les closes à l'historique.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const promises = $derived(session.snapshot.view?.career.promises ?? null);
	const open = $derived(promises?.pledges.filter((pledge) => pledge.inProgress) ?? []);
	let chosen = $state<string | null>(null);
	const pledge = $derived(open.find((entry) => entry.pledgeId === chosen) ?? null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function show(id: string): void {
		chosen = id;
		sheet?.show();
	}

	function prepare(entry: PledgeView): void {
		if (!promises?.prepareActionId) return;
		session.controller.addStep({
			kind: 'action',
			id: promises.prepareActionId,
			target: entry.pledgeId
		});
	}

	function unprepare(entry: PledgeView): void {
		if (!promises?.prepareActionId) return;
		session.controller.cancelStep({
			kind: 'action',
			id: promises.prepareActionId,
			target: entry.pledgeId
		});
	}

	const iconOf = (entry: PledgeView | null) => (entry?.icon ? actionIcon(entry.icon) : ScrollText);
	const THEME = 'var(--color-cat-institution)';
</script>

{#snippet prepareButton(entry: PledgeView, small: boolean)}
	{#if entry.preparePlanned}
		<span class="inline-flex items-center gap-2">
			<span class="text-xs font-semibold text-positive">Préparée ce trimestre</span>
			<button
				type="button"
				class="text-xs font-medium text-primary underline underline-offset-2 hover:no-underline"
				aria-label="Retirer la préparation : {entry.label}"
				onclick={() => unprepare(entry)}
			>
				Retirer
			</button>
		</span>
	{:else}
		<span class="inline-flex items-center gap-1">
			<button
				type="button"
				class="rc-btn {small ? 'rc-btn--secondary rc-btn--sm' : 'rc-btn--primary'}"
				disabled={!entry.prepareAddable}
				aria-label="Préparer la réforme : {entry.label}"
				data-testid="prepare-{entry.pledgeId}"
				onclick={() => prepare(entry)}
			>
				<Hammer class="size-3.5" aria-hidden="true" />{small ? 'Préparer' : 'Préparer la réforme'}
			</button>
			{#if entry.prepareReason}
				<Tip text={entry.prepareReason} mark="icon"><span class="sr-only">Pourquoi ?</span></Tip>
			{/if}
		</span>
	{/if}
{/snippet}

{#if promises}
	{#if open.length === 0}
		<p class="rc-panel text-sm text-muted">
			Aucune promesse en cours. Les engagements se prennent pendant une campagne.
		</p>
	{:else}
		<ul class="rc-hand" aria-label="Promesses en cours">
			{#each open as entry (entry.pledgeId)}
				<li>
					<InfoCard
						theme={THEME}
						icon={iconOf(entry)}
						mark={entry.due ? `Échéance ${entry.due}` : 'Annoncée'}
						kicker={entry.theme}
						title={entry.label}
						hint={entry.label}
						testid="pledge-card-{entry.pledgeId}"
					>
						{#if entry.inProgress}
							Avancement {entry.progress} / 100{entry.amended || entry.limited
								? ' · au mieux partielle'
								: ''}
						{:else}
							À réaliser en cas de victoire
						{/if}
						{#snippet foot()}
							{#if entry.inProgress && promises.prepareActionId && entry.prepareAddable && !entry.preparePlanned}
								{@render prepareButton(entry, true)}
							{:else if entry.preparePlanned}
								<span class="text-xs font-semibold text-positive">Préparée</span>
							{/if}
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
								aria-label="Voir la promesse : {entry.label}"
								data-testid="open-pledge-{entry.pledgeId}"
								onclick={() => show(entry.pledgeId)}
							>
								Voir<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
						{/snippet}
					</InfoCard>
				</li>
			{/each}
		</ul>
	{/if}

	<Sheet
		bind:this={sheet}
		theme={THEME}
		icon={iconOf(pledge)}
		mark={pledge?.due ? `Échéance ${pledge.due}` : pledge ? pledge.status : null}
		kicker={pledge ? `Promesse · ${pledge.theme}` : null}
		title={pledge?.label ?? ''}
		sub={pledge?.origin ?? null}
		testid="pledge-sheet"
		onclose={() => (chosen = null)}
	>
		{#if pledge}
			<div class="flex flex-col gap-4" data-testid="pledge-{pledge.pledgeId}">
				{#if pledge.inProgress}
					<section class="flex flex-col gap-1.5" aria-label="Avancement">
						<div class="flex items-baseline justify-between gap-2 text-sm">
							<Tip
								text="Tenue à 100, partiellement à {promises.partialProgress}, abandonnée en dessous à l’échéance."
							>
								Avancement
							</Tip>
							<b class="tabular-nums">{pledge.progress} / 100</b>
						</div>
						<Meter
							label="Avancement : {pledge.label}"
							value={pledge.progress}
							color="var(--color-cat-institution)"
							ticks={[promises.partialProgress]}
						/>
					</section>
				{/if}
				<p class="text-sm">{pledge.detail}</p>
				{#if pledge.lever}
					<p class="text-sm">{pledge.lever}</p>
				{/if}
				{#if pledge.amended}
					<p class="flex items-start gap-1.5 text-sm text-warning">
						<TriangleExclamationPoint class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						Compromis accepté : au mieux partiellement tenue.
					</p>
				{/if}
				{#if pledge.limited}
					<p class="flex items-start gap-1.5 text-sm text-warning">
						<TriangleExclamationPoint class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						Élu sans ce levier : vous pourrez porter la promesse, au mieux partiellement tenue.
					</p>
				{/if}
			</div>
		{/if}
		{#snippet foot()}
			{#if pledge?.inProgress && promises.prepareActionId}
				<span class="mr-auto text-xs text-muted">
					Préparer la réforme est une activité de l’agenda.
				</span>
				{@render prepareButton(pledge, false)}
			{/if}
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}
