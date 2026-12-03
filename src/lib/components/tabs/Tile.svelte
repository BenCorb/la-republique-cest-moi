<script lang="ts">
	import type { ChevronDown } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { SectionId } from '#lib/game/app/view-model.ts';

	/** Sections propres aux onglets d'arène (B-30). */
	type ArenaSectionId = 'commune' | 'investitures' | 'assembly';

	/**
	 * Section d'un onglet en tableau de bord (B-19, D-02 ; gabarit B-21) : titre
	 * `rc-section` et ligne de résumé, l'essentiel en panneau ou en cartes. Sans
	 * dépliant (refonte B-21) : le détail s'ouvre dans une fiche (`common/Sheet.svelte`).
	 */
	interface Props {
		/** Identifiant de section (`SectionId`, ou section propre à une arène). */
		id: SectionId | ArenaSectionId;
		title: string;
		icon: typeof ChevronDown;
		/** Ligne de résumé calculée par la projection (`PlayerView.sections`). */
		summary: string;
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
	}

	let {
		id,
		title,
		icon: Icon,
		summary,
		accent = null,
		accentSide = 'top',
		wide = false,
		bare = false,
		aside,
		children
	}: Props = $props();
</script>

<section
	class="flex min-w-0 flex-col {wide ? 'col-span-full' : ''}"
	aria-labelledby="section-{id}"
	data-testid="section-{id}"
>
	<div class="rc-section flex-wrap gap-y-1">
		<h2 id="section-{id}" class="rc-section__title flex shrink-0 items-center gap-2">
			<Icon class="size-5 shrink-0 text-muted" aria-hidden="true" />
			{title}
		</h2>
		<span class="rc-section__meta min-w-0" data-testid="section-summary-{id}">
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
	</div>
</section>
