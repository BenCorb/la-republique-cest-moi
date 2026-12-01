<script lang="ts">
	import { keepQuotes } from '#lib/game/app/format.ts';
	import { Award, BookOpen, Trash2 } from '@lucide/svelte';
	import { logbookDistinctions } from '#lib/game/app/logbook.ts';
	import type { LogbookEntry } from '#lib/game/app/view-model.ts';

	/** Carnet des carrières (P3-41) : affichage seul, supprimable ; coupures de presse (B-21). */
	interface Props {
		entries: readonly LogbookEntry[];
		onRemove: (id: string | null) => void;
	}

	let { entries, onRemove }: Props = $props();
	const distinctions = $derived(logbookDistinctions(entries));
	const ROTATE = ['-0.6deg', '0.5deg', '-0.3deg'];
</script>

<section class="flex flex-col gap-3" aria-labelledby="carnet-titre" data-testid="logbook">
	<div class="rc-section !mb-0 items-center">
		<h2 id="carnet-titre" class="rc-section__title flex items-center gap-2">
			<BookOpen class="size-5 text-muted" aria-hidden="true" /> Carnet des carrières
		</h2>
		<span class="rc-section__meta">
			{entries.length === 0
				? 'vide'
				: `${entries.length} carrière${entries.length > 1 ? 's' : ''} terminée${entries.length > 1 ? 's' : ''}`}
			· gardé dans ce navigateur
		</span>
		{#if entries.length > 0}
			<button
				type="button"
				class="rc-btn rc-btn--ghost rc-btn--sm ml-auto"
				onclick={() => onRemove(null)}
			>
				<Trash2 class="size-4" aria-hidden="true" /> Vider le carnet
			</button>
		{/if}
	</div>
	{#if entries.length === 0}
		<p class="text-sm text-muted">
			Vos carrières terminées s’inscriront ici : nécrologie, plus haute fonction, objectif et
			distinctions.
		</p>
	{:else}
		{#if distinctions.length > 0}
			<div class="rc-awards">
				<span class="rc-label mr-1 text-muted">Distinctions obtenues</span>
				{#each distinctions as entry (entry.label)}
					<span class="rc-award">
						<span class="rc-award__medal"><Award class="size-3.5" aria-hidden="true" /></span>
						{entry.label}
						{#if entry.count > 1}<span class="rc-award__count">×{entry.count}</span>{/if}
					</span>
				{/each}
			</div>
		{/if}
		<ul class="grid items-start gap-6 pt-1 md:grid-cols-2 xl:grid-cols-3">
			{#each entries as entry, index (entry.id)}
				<li
					class="rc-press !pr-11"
					style:rotate={ROTATE[index % ROTATE.length]}
					data-testid="logbook-entry"
				>
					<div class="rc-press__paper">
						<span class="min-w-0 truncate">{entry.name ?? 'Carrière'}</span><span class="shrink-0">
							{entry.dates.split(' · ')[0]}
						</span>
					</div>
					<h3 class="rc-press__head !text-lg !leading-[21px]">{keepQuotes(entry.headline)}</h3>
					<p class="rc-press__lede">
						<b class="text-ink">Plus haute fonction :</b>
						{entry.office}{#if entry.ambition}
							· <b class="text-ink">Objectif :</b> {entry.ambition}{/if}
					</p>
					<p class="rc-press__lede !mt-1 text-xs">{entry.cause}</p>
					{#if entry.distinctions.length > 0}
						<div class="rc-awards mt-2.5 !gap-1.5">
							{#each entry.distinctions as item (item.label)}
								<span class="rc-award rc-award--sm">
									<span class="rc-award__medal"><Award class="size-3" aria-hidden="true" /></span>
									{item.label}
								</span>
							{/each}
						</div>
					{/if}
					<p class="mt-2.5 font-mono text-[11px] text-muted">Graine : {entry.seed}</p>
					<button
						type="button"
						class="absolute top-7 right-1.5 grid size-8 place-items-center rounded-md text-muted hover:text-danger"
						aria-label="Retirer cette carrière du carnet"
						onclick={() => onRemove(entry.id)}
					>
						<Trash2 class="size-4" aria-hidden="true" />
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</section>
