<script lang="ts">
	import { ChevronDown, ChevronRight } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { SectionId } from '#lib/game/app/view-model.ts';
	import { isOpen, setOpen } from './sections.svelte.ts';

	/**
	 * Section d'un onglet en tableau de bord (B-19, D-02 ; gabarit B-21) : titre
	 * `rc-section` et ligne de résumé, l'essentiel en panneau ou en cartes ; le détail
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
		/** Contenu posé à même la page (rangée de cartes, coupures), sans panneau. */
		bare?: boolean;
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
		bare = false,
		aside,
		children,
		detail
	}: Props = $props();
	const open = $derived(isOpen(id, false));
</script>

<section
	class="flex min-w-0 flex-col {wide ? 'col-span-full' : ''}"
	aria-labelledby="section-{id}"
	data-testid="section-{id}"
>
	<div class="rc-section">
		<h2 id="section-{id}" class="rc-section__title flex shrink-0 items-center gap-2">
			<Icon class="size-5 shrink-0 text-muted" aria-hidden="true" />
			{title}
		</h2>
		<span
			class="rc-section__meta min-w-0 truncate"
			title={summary}
			data-testid="section-summary-{id}"
		>
			{summary}
		</span>
		{#if aside}<span class="ml-auto self-center">{@render aside()}</span>{/if}
	</div>
	<div
		class="{bare ? '' : 'rc-panel'} flex min-w-0 flex-col gap-3"
		style:border-top={accent && accentSide === 'top' ? `4px solid ${accent}` : undefined}
		style:border-left={accent && accentSide === 'left' ? `4px solid ${accent}` : undefined}
	>
		{#if children}{@render children()}{/if}
		{#if detail}
			<button
				type="button"
				class="mt-auto flex items-center gap-1.5 self-start rounded px-1 py-0.5 text-left text-sm font-semibold text-primary hover:bg-sidebar {bare
					? ''
					: '-mx-1'}"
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
				<div id="section-{id}-body" class="tile-detail {bare ? 'tile-detail--bare' : ''}">
					{@render detail()}
				</div>
			{/if}
		{/if}
	</div>
</section>
