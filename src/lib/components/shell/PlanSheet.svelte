<script lang="ts">
	import { Check, Plus, Search, Undo2, X } from '@lucide/svelte';
	import PlanPanel from '#lib/components/agenda/PlanPanel.svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import TimeChip from '#lib/components/common/TimeChip.svelte';
	import { themeIdentity } from '#lib/components/common/identity.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Fenêtre « Modifier le plan » (P3-13, redesign B-21) : modale centrée (`<dialog>`)
	 * superposée à l'onglet courant, qui n'est ni changé ni défilé. Plan détaillé
	 * (ordre, épingles, prévisions) et ajout d'une activité par recherche dans les
	 * cartes de l'agenda du trimestre (B-11). Échap ou « Fermer » rendent le contexte précédent.
	 */
	interface Props {
		session: GameSession;
		open: boolean;
		focusSearch: boolean;
		onClose: () => void;
	}

	let { session, open, focusSearch, onClose }: Props = $props();
	const view = $derived(session.snapshot.view);
	const locked = $derived(view?.phase !== 'planning');

	let dialog = $state<HTMLDialogElement | null>(null);
	let search = $state<HTMLInputElement | null>(null);
	let query = $state('');

	/** Comparaison sans casse ni accents (« reunion » trouve « Réunion »). */
	const fold = (text: string): string =>
		text
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '')
			.toLocaleLowerCase('fr-FR');

	const groups = $derived.by(() => {
		const needle = fold(query.trim());
		// Cartes du trimestre seulement (B-11, décision du créateur : pas de recherche de
		// secours) ; les cartes ciblées se planifient depuis leur détail dans l'agenda.
		return (view?.agenda.themes ?? [])
			.map((group) => ({
				...group,
				matches: group.cards
					.map((card) => card.item)
					.filter(
						(action) =>
							!action.targets &&
							(needle === '' ||
								fold(action.label).includes(needle) ||
								fold(group.label).includes(needle))
					)
			}))
			.filter((group) => group.matches.length > 0);
	});

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			dialog.showModal();
			if (focusSearch) search?.focus();
		} else if (!open && dialog.open) dialog.close();
	});
</script>

<dialog
	bind:this={dialog}
	class="m-auto max-h-none max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-[rgba(23,30,40,0.55)]"
	aria-labelledby="plan-sheet-title"
	data-testid="plan-sheet"
	onclose={onClose}
>
	{#if open && view}
		<!-- Fenêtre (B-21, `rc-window`) : ordre et prévisions, puis ajout par recherche. -->
		<div class="rc-window w-[min(720px,94vw)]">
			<header class="rc-window__head">
				<div class="rc-window__titles">
					<h2 id="plan-sheet-title" class="rc-window__title">Modifier le plan</h2>
					<p class="rc-window__sub">
						{view.dateLabel} · les cartes s’exécutent dans cet ordre ; ← → les déplacent.
					</p>
				</div>
				<button
					type="button"
					class="rc-window__close"
					aria-label="Fermer"
					onclick={() => dialog?.close()}
				>
					<X class="size-5" aria-hidden="true" />
				</button>
			</header>
			<div class="rc-window__body flex flex-col gap-5">
				{#if locked}
					<p class="rounded-md border border-line bg-canvas px-3 py-2 text-sm text-muted">
						Le plan se modifie pendant la préparation du trimestre.
					</p>
				{/if}
				<PlanPanel {session} />

				<section aria-labelledby="plan-add-title">
					<h3 id="plan-add-title" class="rc-rubric !mt-0">Ajouter une activité</h3>
					<label
						class="flex items-center gap-2 rounded-md border border-line-strong bg-surface px-3"
					>
						<Search class="size-4 shrink-0 text-muted" aria-hidden="true" />
						<span class="sr-only">Rechercher une activité</span>
						<input
							bind:this={search}
							bind:value={query}
							type="search"
							id="plan-search"
							class="h-10 w-full bg-transparent text-sm outline-none"
							placeholder="Rechercher (tracts, collecte, repos…)"
							autocomplete="off"
						/>
					</label>
					<p class="mt-1 text-xs text-muted">
						Cartes de l’agenda de ce trimestre. Interviews et recrutement : depuis la carte dans
						l’agenda ; candidatures, promesses et biens : depuis leur écran.
					</p>
					{#if groups.length === 0}
						<p class="mt-3 text-sm text-muted">Aucune activité ne correspond.</p>
					{/if}
					{#each groups as group (group.id)}
						{@const identity = themeIdentity(group.id)}
						<h4
							class="mt-3 flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase"
							style:color={identity.color}
						>
							<identity.icon class="size-3.5" aria-hidden="true" />
							{group.label}
						</h4>
						<ul class="mt-1">
							{#each group.matches as action (action.id)}
								<li class="flex items-center gap-2 border-t border-line py-1.5 first:border-t-0">
									<div class="min-w-0 flex-1">
										<p class="text-sm font-medium {action.addable ? '' : 'text-muted'}">
											{action.label}
										</p>
										<div class="mt-0.5 flex flex-wrap gap-1">
											<TimeChip points={action.timeCost} />
											{#each action.costChips as chip, index (index)}
												<EffectChip {chip} />
											{/each}
											{#each action.effectChips.slice(0, 2) as chip, index (index)}
												<EffectChip {chip} />
											{/each}
										</div>
										{#if action.reason}
											<p class="text-xs text-warning" id="sheet-reason-{action.id}">
												{action.reason}
											</p>
										{/if}
									</div>
									{#if action.planned > 0}
										<span class="text-xs text-muted tabular-nums">× {action.planned}</span>
									{/if}
									<button
										type="button"
										class="rc-play shrink-0"
										disabled={!action.addable || locked}
										aria-label="Ajouter « {action.label} » au plan"
										aria-describedby={action.reason ? `sheet-reason-${action.id}` : undefined}
										onclick={() => session.controller.addStep({ kind: 'action', id: action.id })}
									>
										<Plus class="size-4" aria-hidden="true" />
									</button>
								</li>
							{/each}
						</ul>
					{/each}
				</section>
			</div>
			<footer class="rc-window__foot">
				<button
					type="button"
					class="rc-btn rc-btn--ghost"
					disabled={locked || view.plan.steps.length === 0}
					onclick={() => session.controller.clearPlan()}
				>
					<Undo2 class="size-[18px]" aria-hidden="true" /> Tout retirer
				</button>
				<span class="rc-spacer"></span>
				<button type="button" class="rc-btn rc-btn--primary" onclick={() => dialog?.close()}>
					<Check class="size-[18px]" aria-hidden="true" /> Terminer
				</button>
			</footer>
		</div>
	{/if}
</dialog>
