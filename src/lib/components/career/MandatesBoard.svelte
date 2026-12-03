<script lang="ts">
	import { ChevronRight, Landmark, Lock, LogOut } from '@lucide/svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import ProcedureCards from '#lib/components/common/ProcedureCards.svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { MandateView } from '#lib/game/app/view-model.ts';

	/**
	 * Mandats d'une arène en registre (audit B-21, onglets par arène B-30) : une ligne
	 * par mandat (temps réservé, échéance), la ligne du cumul, commune à toutes les
	 * arènes (incompatibilités et prérequis en infobulle), puis la fiche du mandat au
	 * clic, avec la démission en pied.
	 */
	interface Props {
		session: GameSession;
		/** Mandats de l'arène (onglets par arène, B-30). */
		mandates: readonly MandateView[];
		/** Phrase quand l'arène n'a aucun mandat (rien si vide : le résumé le dit déjà). */
		empty?: string;
		/** Démarches sans temps des mandats (démission de Matignon) : onglet du Gouvernement. */
		procedures?: boolean;
	}

	let { session, mandates, empty = '', procedures = false }: Props = $props();
	const career = $derived(session.snapshot.view?.career ?? null);
	let chosen = $state<string | null>(null);
	const mandate = $derived(mandates.find((entry) => entry.instanceId === chosen) ?? null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function open(id: string): void {
		chosen = id;
		sheet?.show();
	}

	const THEME = 'var(--color-cat-institution)';
	/** Échéance courte pour la marque de la carte (« Terme T1 2010 ») ; la fiche garde le texte complet. */
	const term = (ends: string): string | null => {
		const date = /T\d \d{4}/u.exec(ends)?.[0];
		return date ? `Terme ${date}` : null;
	};
	const rules = $derived(
		career
			? [
					...(career.incompatibilities.length > 0
						? [`Incompatibles : ${career.incompatibilities.join(' ; ')}.`]
						: []),
					...(career.prerequisites.length > 0
						? [`Prérequis : ${career.prerequisites.join(' ; ')}.`]
						: [])
				].join(' ')
			: ''
	);
</script>

{#if career}
	{#if mandates.length > 0}
		<ul class="rc-rows" aria-label="Mandats" style:--theme={THEME} data-testid="mandates">
			{#each mandates as entry (entry.instanceId)}
				<li data-testid="mandate-card-{entry.instanceId}">
					<button
						type="button"
						class="rc-row"
						aria-label="Voir le mandat : {entry.label}"
						aria-haspopup="dialog"
						data-testid="open-mandate-{entry.instanceId}"
						onclick={() => open(entry.instanceId)}
					>
						<span class="rc-row__swatch"><Landmark class="size-4" aria-hidden="true" /></span>
						<span class="rc-row__main">
							<span class="rc-row__title">{entry.label}</span>
							<span class="rc-row__sub">
								{entry.within ? 'Fonction' : 'Mandat'} depuis le {entry.since}{term(entry.ends)
									? ` · ${term(entry.ends)}`
									: ''}
							</span>
						</span>
						{#if entry.resignPlanned}<span class="rc-row__tag">Démission signée</span>{/if}
						<span class="rc-row__value">
							{entry.timePerTurn} pts<span class="block text-xs font-normal text-muted">
								par trimestre
							</span>
						</span>
						<ChevronRight class="rc-row__chev size-4" aria-hidden="true" />
					</button>
				</li>
			{/each}
		</ul>
	{:else if empty}
		<p class="text-sm text-muted">
			<Lock class="inline size-3.5 align-[-2px]" aria-hidden="true" />
			{empty}
		</p>
	{/if}

	<p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted" data-testid="cumul">
		<span>
			Cumul <b class="text-ink tabular-nums">{career.cumulCount}/{career.maxMandates}</b>
			{#if rules}
				<Tip text={rules} mark="icon"><span class="sr-only">Règles du cumul</span></Tip>
			{/if}
		</span>
		{#if career.mandates.length > 0}
			<span aria-hidden="true">·</span>
			<span>{career.reservedTime} pts réservés par trimestre</span>
		{/if}
		<span aria-hidden="true">·</span>
		<span data-testid="main-function">Fonction principale : {career.mainFunction}</span>
	</p>

	{#if procedures}
		<ProcedureCards {session} groupId="mandate" label="Démarches des mandats" />
	{/if}

	<Sheet
		bind:this={sheet}
		theme={THEME}
		icon={Landmark}
		time={mandate?.timePerTurn ?? null}
		mark={mandate?.resignPlanned ? 'Démission signée' : null}
		kicker={mandate
			? `${mandate.within ? 'Fonction' : 'Mandat'} · depuis le ${mandate.since}`
			: null}
		title={mandate?.label ?? ''}
		sub={mandate?.ends ?? null}
		testid="mandate-sheet"
		onclose={() => (chosen = null)}
	>
		{#if mandate}
			<div class="flex flex-col gap-3 text-sm" data-testid="mandate-{mandate.instanceId}">
				<h4 class="rc-rubric !my-0">Chaque trimestre</h4>
				<ul class="flex flex-col gap-1">
					<li>{mandate.timePerTurn} points de temps réservés</li>
					{#each mandate.income as income (income)}
						<li class="font-semibold text-positive">{income}</li>
					{/each}
					{#if mandate.stressPerTurn > 0}
						<li>Stress + {mandate.stressPerTurn}</li>
					{/if}
				</ul>
				{#if mandate.within}
					<p class="text-muted">
						Exercée au sein du mandat « {mandate.within} » : ne compte pas à part dans le cumul.
					</p>
				{/if}
			</div>
		{/if}
		{#snippet foot()}
			{#if mandate && career.resignActionId}
				{@const resign = {
					kind: 'action',
					id: career.resignActionId,
					target: mandate.instanceId
				} as const}
				<span class="mr-auto">
					<ProcedureButton
						label="Démissionner"
						icon={LogOut}
						ariaLabel="Démissionner : {mandate.label}"
						subject="démission, {mandate.label}"
						signed={mandate.resignPlanned}
						addable={mandate.resignable}
						reason={mandate.resignReason}
						note="Effet à la fin du trimestre."
						onsign={() => session.controller.addStep(resign)}
						oncancel={() => session.controller.cancelStep(resign)}
					/>
				</span>
			{/if}
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}
