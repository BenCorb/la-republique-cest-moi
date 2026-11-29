<script lang="ts">
	import { ChevronDown, ChevronRight } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { SectionId } from '#lib/game/app/view-model.ts';
	import { isOpen, setOpen } from './sections.svelte.ts';

	/**
	 * Carte résumée d'un onglet en tableau de bord (B-19, D-02, maquette de la
	 * coque) : titre, ligne de résumé et l'essentiel toujours visibles ; le détail
	 * (panneau complet) se déplie en second niveau, sous un bouton « fold ». L'état
	 * déplié survit au changement d'onglet pendant la session (hors sauvegarde).
	 */
	interface Props {
		id: SectionId;
		title: string;
		icon: typeof ChevronDown;
		/** Ligne de résumé calculée par la projection (`PlayerView.sections`). */
		summary: string;
		/** Libellé du bouton qui déplie le détail. */
		detailLabel?: string;
		/** Liseré de catégorie (couleur CSS) : en haut, ou à gauche pour un parti. */
		accent?: string | null;
		accentSide?: 'top' | 'left';
		/** Occupe toute la largeur de la grille. */
		wide?: boolean;
		/** Élément aligné à droite du titre (tampon, palier). */
		aside?: Snippet;
		children?: Snippet;
		detail?: Snippet;
	}

	let {
		id,
		title,
		icon: Icon,
		summary,
		detailLabel = 'Voir le détail',
		accent = null,
		accentSide = 'top',
		wide = false,
		aside,
		children,
		detail
	}: Props = $props();
	const open = $derived(isOpen(id, false));
</script>

<section
	class="card flex min-w-0 flex-col gap-3 {wide ? 'col-span-full' : ''}"
	style:border-top={accent && accentSide === 'top' ? `4px solid ${accent}` : undefined}
	style:border-left={accent && accentSide === 'left' ? `4px solid ${accent}` : undefined}
	aria-labelledby="section-{id}"
	data-testid="section-{id}"
>
	<div class="flex flex-col gap-0.5">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h2 id="section-{id}" class="section-title flex items-center gap-2 text-base">
				<Icon class="size-4 shrink-0" aria-hidden="true" />
				{title}
			</h2>
			{#if aside}{@render aside()}{/if}
		</div>
		<p class="text-xs text-muted" data-testid="section-summary-{id}">{summary}</p>
	</div>
	{#if children}{@render children()}{/if}
	{#if detail}
		<button
			type="button"
			class="-mx-1 mt-auto flex items-center gap-1.5 self-start rounded px-1 py-0.5 text-left text-sm font-medium text-primary hover:bg-sidebar"
			aria-expanded={open}
			aria-controls="section-{id}-body"
			data-testid="section-{id}-toggle"
			onclick={() => setOpen(id, !open)}
		>
			{#if open}
				<ChevronDown class="size-4 shrink-0" aria-hidden="true" />
			{:else}
				<ChevronRight class="size-4 shrink-0" aria-hidden="true" />
			{/if}
			{detailLabel}
		</button>
		{#if open}
			<div id="section-{id}-body" class="tile-detail">
				{@render detail()}
			</div>
		{/if}
	{/if}
</section>
