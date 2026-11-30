<script lang="ts">
	import { ChevronRight } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import EffectChip from './EffectChip.svelte';
	import ProcedureButton from './ProcedureButton.svelte';
	import Sheet from './Sheet.svelte';
	import { themeIdentity, type Identity } from './identity.ts';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Démarches d'un thème du catalogue en cartes (refonte B-21, toutes les actions
	 * au format carte) : signature directe depuis la carte, ou choix du format dans
	 * la fiche. Le bouton grisé porte le motif dans un ⓘ. Les démarches hors de
	 * portée restent masquées, comme dans l'agenda. `lead` place d'autres cartes
	 * (`<li>`) en tête de la même rangée.
	 */
	interface Props {
		session: GameSession;
		/** Thème du catalogue (`category` des actions). */
		groupId: string;
		/** Nom accessible de la rangée. */
		label?: string;
		/** Couleur et icône imposées (sinon celles du thème du catalogue). */
		theme?: string | null;
		icon?: Identity['icon'] | null;
		lead?: Snippet;
	}

	let { session, groupId, label = 'Démarches', theme = null, icon = null, lead }: Props = $props();
	const lookOf = (category: string | null): { color: string; icon: Identity['icon'] } => {
		const base = themeIdentity(category ?? groupId);
		return { color: theme ?? base.color, icon: icon ?? base.icon };
	};
	const items = $derived(
		session.snapshot.view?.procedureGroups.find((group) => group.id === groupId)?.actions ?? []
	);
	let chosen = $state<string | null>(null);
	const item = $derived(items.find((entry) => entry.id === chosen) ?? null);
	const identity = $derived(lookOf(item?.category ?? null));
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function open(id: string): void {
		chosen = id;
		sheet?.show();
	}

	const signedCount = (entry: (typeof items)[number]): number =>
		entry.formats ? entry.formats.reduce((sum, format) => sum + format.planned, 0) : entry.planned;
</script>

{#if lead || items.length > 0}
	<ul class="rc-hand" aria-label={label} data-testid="procedures-{groupId}">
		{#if lead}{@render lead()}{/if}
		{#each items as entry (entry.id)}
			{@const look = lookOf(entry.category)}
			{@const step = { kind: 'action', id: entry.id } as const}
			<li>
				<InfoCard
					theme={look.color}
					icon={look.icon}
					mark={signedCount(entry) > 0 ? 'Signée' : null}
					kicker="Démarche · sans temps"
					title={entry.label}
					testid="procedure-{entry.id}"
				>
					<span class="line-clamp-2">{entry.description}</span>
					{#snippet foot()}
						{#if !entry.formats}
							<ProcedureButton
								label="Signer"
								ariaLabel="Signer : {entry.label}"
								subject={entry.label}
								signed={entry.planned > 0}
								addable={entry.addable}
								reason={entry.planned > 0 ? null : entry.reason}
								onsign={() => session.controller.addStep(step)}
								oncancel={() => session.controller.cancelStep(step)}
							/>
						{/if}
						<button
							type="button"
							class="rc-btn rc-btn--secondary rc-btn--sm ml-auto shrink-0"
							aria-label="{entry.formats
								? 'Choisir le format'
								: 'Voir la démarche'} : {entry.label}"
							data-testid="open-procedure-{entry.id}"
							onclick={() => open(entry.id)}
						>
							{entry.formats ? 'Choisir' : 'Voir'}<ChevronRight
								class="size-3.5"
								aria-hidden="true"
							/>
						</button>
					{/snippet}
				</InfoCard>
			</li>
		{/each}
	</ul>
{/if}

{#if items.length > 0}
	<Sheet
		bind:this={sheet}
		theme={identity.color}
		icon={identity.icon}
		mark={item && signedCount(item) > 0 ? 'Signée' : null}
		kicker="Démarche · sans temps"
		title={item?.label ?? ''}
		sub={item?.description ?? null}
		testid="procedure-sheet"
		onclose={() => (chosen = null)}
	>
		{#if item}
			<div class="flex flex-col gap-3 text-sm" data-testid="procedure-sheet-{item.id}">
				{#if item.familyNote}<p class="text-muted">{item.familyNote}</p>{/if}
				{#if item.formats}
					<h4 class="rc-rubric !my-0">Formats</h4>
					<ul class="flex flex-col gap-2">
						{#each item.formats as format (format.id)}
							{@const step = { kind: 'action', id: format.id } as const}
							<li class="flex flex-wrap items-center justify-between gap-2">
								<span class="flex flex-wrap items-center gap-1">
									<b class="mr-1">{format.format}</b>
									{#each [...format.costChips, ...format.effectChips] as chip, index (index)}
										<EffectChip {chip} />
									{/each}
								</span>
								<ProcedureButton
									label={format.label}
									signed={format.planned > 0}
									addable={format.addable}
									reason={format.planned > 0 ? null : format.reason}
									onsign={() => session.controller.addStep(step)}
									oncancel={() => session.controller.cancelStep(step)}
								/>
							</li>
						{/each}
					</ul>
				{:else if item.costChips.length + item.effectChips.length > 0}
					<h4 class="rc-rubric !my-0">Effets</h4>
					<span class="flex flex-wrap items-center gap-1">
						{#each [...item.costChips, ...item.effectChips] as chip, index (index)}
							<EffectChip {chip} />
						{/each}
					</span>
				{/if}
				<p class="text-xs text-muted">Sans temps, appliquée à la résolution du trimestre.</p>
			</div>
		{/if}
		{#snippet foot()}
			{#if item && !item.formats}
				{@const step = { kind: 'action', id: item.id } as const}
				<span class="mr-auto">
					<ProcedureButton
						label="Signer"
						ariaLabel="Signer : {item.label}"
						subject={item.label}
						signed={item.planned > 0}
						addable={item.addable}
						reason={item.planned > 0 ? null : item.reason}
						onsign={() => session.controller.addStep(step)}
						oncancel={() => session.controller.cancelStep(step)}
					/>
				</span>
			{/if}
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}
