<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Coque desktop commune (DESIGN.md §3) : en-tête et barre d'état toujours visibles,
	 * contenu central défilant. Les zones de navigation, presse et commandes de tour
	 * seront ajoutées avec les écrans réellement implémentés (pas d'onglets factices).
	 */
	interface Props {
		children: Snippet;
		status: Snippet;
		/** Écran à grand titre (accueil) : la marque n'est lue que par le lecteur d'écran. */
		hero?: boolean;
		/** Précision à droite de la marque (« Nouvelle carrière »). */
		subtitle?: string | null;
	}

	let { children, status, hero = false, subtitle = null }: Props = $props();
</script>

<a
	href="#contenu"
	class="sr-only z-10 rounded bg-primary px-4 py-2 text-surface focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
>
	Aller au contenu principal
</a>

<div class="grid h-dvh grid-rows-[auto_1fr_auto]">
	<!-- Gabarit B-21 : filet tricolore, marque en petites capitales, précision de l'écran. -->
	<header class={hero ? 'bg-canvas' : 'border-b border-line bg-surface'}>
		<div class="rc-tricolor"></div>
		<div class="flex h-9 items-center gap-4 px-4 text-[13px] text-muted {hero ? 'sr-only' : ''}">
			<h1 class="font-display text-xs tracking-[0.03em] whitespace-nowrap text-ink uppercase">
				La République, c’est moi !
			</h1>
			{#if subtitle}<span>{subtitle}</span>{/if}
		</div>
	</header>

	<main id="contenu" tabindex="-1" class="overflow-y-auto focus:outline-none">
		{@render children()}
	</main>

	<footer
		class="flex min-h-10 items-center gap-4 border-t border-line bg-sidebar px-4 py-2 text-[13px] text-muted"
	>
		{@render status()}
	</footer>
</div>
