<script lang="ts">
	import { ChevronRight, Landmark, Lock, LogOut } from '@lucide/svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import ProcedureCards from '#lib/components/common/ProcedureCards.svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Mandats en cartes (refonte de l'onglet Politique, B-21) : une carte par mandat
	 * (temps réservé, échéance), la ligne du cumul (incompatibilités et prérequis
	 * en infobulle), puis la fiche du mandat au clic, avec la démission en pied.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const career = $derived(session.snapshot.view?.career ?? null);
	let chosen = $state<string | null>(null);
	const mandate = $derived(career?.mandates.find((entry) => entry.instanceId === chosen) ?? null);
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
	<ProcedureCards {session} groupId="mandate" label="Mandats">
		{#snippet lead()}
			{#each career.mandates as entry (entry.instanceId)}
				<li>
					<InfoCard
						theme={THEME}
						icon={Landmark}
						time={entry.timePerTurn}
						mark={entry.resignPlanned ? 'Démission signée' : term(entry.ends)}
						kicker="{entry.within ? 'Fonction' : 'Mandat'} · {entry.since}"
						title={entry.label}
						testid="mandate-card-{entry.instanceId}"
					>
						{#snippet foot()}
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto shrink-0"
								aria-label="Voir le mandat : {entry.label}"
								data-testid="open-mandate-{entry.instanceId}"
								onclick={() => open(entry.instanceId)}
							>
								Voir<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
						{/snippet}
					</InfoCard>
				</li>
			{:else}
				<li>
					<InfoCard theme={THEME} icon={Lock} title="Sans mandat" slot>
						Les candidatures se déposent depuis les scrutins.
					</InfoCard>
				</li>
			{/each}
		{/snippet}
	</ProcedureCards>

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
