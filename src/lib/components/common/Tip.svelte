<script lang="ts">
	import { Info } from '@lucide/svelte';
	import { tick, type Snippet } from 'svelte';
	import { closeLayer, openLayer, placeBubble } from './tip-place.ts';

	/**
	 * Infobulle signalée (B-21, retour du créateur) : une info complémentaire reste au
	 * survol, mais l'élément l'annonce toujours de la même façon — soulignement
	 * pointillé pour un texte, petit « i » pour une icône ou une pastille. La bulle,
	 * au style du design, s'ouvre au survol, au clic et au clavier (focus), se ferme
	 * avec Échap ; elle est en position fixe pour ne pas être rognée par un panneau.
	 */
	interface Props {
		/** Texte de la bulle. */
		text: string;
		/** Repère : `underline` (texte), `icon` (petit « i » après le contenu), `none` (curseur seul). */
		mark?: 'underline' | 'icon' | 'none';
		/**
		 * Dans un élément déjà interactif (carte-bouton) : survol seulement, ni focus ni
		 * clic propres ; le texte est déjà lu par le nom accessible du parent.
		 */
		passive?: boolean;
		/** Classes du déclencheur (mise en page). */
		class?: string;
		testid?: string;
		children: Snippet;
	}

	let {
		text,
		mark = 'underline',
		passive = false,
		class: extra = '',
		testid,
		children
	}: Props = $props();
	const id = $props.id();
	let anchor = $state<HTMLElement | null>(null);
	let open = $state(false);
	let pinned = $state(false);
	let bubble = $state<HTMLElement | null>(null);

	const BUBBLE_MAX = 288;

	/** Ouvre la bulle dans la couche supérieure, puis la place d'après sa taille réelle. */
	async function show(): Promise<void> {
		if (!anchor) return;
		open = true;
		await tick();
		if (!bubble || !anchor || !open) return;
		openLayer(bubble);
		placeBubble(bubble, anchor);
	}

	$effect(() => {
		if (!open && bubble) closeLayer(bubble);
	});

	/**
	 * Bulle rattachée à `body` : un parent transformé (carte soulevée, coupure inclinée)
	 * ferait sinon de lui le repère de la position fixe.
	 */
	function portal(node: HTMLElement): { destroy: () => void } {
		document.body.appendChild(node);
		return { destroy: () => node.remove() };
	}

	function hide(): void {
		if (!pinned) open = false;
	}
</script>

<svelte:window
	onkeydown={(event: KeyboardEvent) => {
		if (event.key === 'Escape' && open) {
			pinned = false;
			open = false;
		}
	}}
/>
<!-- Défilement d'une colonne (pas seulement de la fenêtre) : la bulle se fermerait sinon décalée. -->
<svelte:document
	onscrollcapture={() => {
		pinned = false;
		open = false;
	}}
/>

{#if passive}
	<span
		bind:this={anchor}
		class="rc-tip {mark === 'underline' ? 'rc-tip--underline' : ''} {extra}"
		data-testid={testid}
		role="presentation"
		onmouseenter={show}
		onmouseleave={hide}
	>
		{@render children()}
		{#if mark === 'icon'}
			<Info class="rc-tip__ico" aria-hidden="true" />
		{/if}
	</span>
{:else}
	<span
		bind:this={anchor}
		class="rc-tip {mark === 'underline' ? 'rc-tip--underline' : ''} {extra}"
		tabindex="0"
		aria-describedby="tip-{id}"
		data-testid={testid}
		role="button"
		onmouseenter={show}
		onmouseleave={hide}
		onfocus={show}
		onblur={() => {
			pinned = false;
			open = false;
		}}
		onclick={(event) => {
			event.stopPropagation();
			event.preventDefault();
			if (pinned) {
				pinned = false;
				open = false;
			} else {
				pinned = true;
				void show();
			}
		}}
		onkeydown={(event) => {
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				pinned = !pinned;
				if (pinned) void show();
				else open = false;
			}
		}}
	>
		{@render children()}
		{#if mark === 'icon'}
			<Info class="rc-tip__ico" aria-hidden="true" />
		{/if}
	</span>
{/if}
<!-- Ancre fixe de la bulle : Svelte retire un bloc de sa première à sa dernière
     racine. Si la dernière racine était la bulle elle-même, partie dans `body`, le
     retrait d'un `{#if}` contenant l'infobulle effacerait aussi tous les éléments qui
     le suivent (barre du bas vidée après une décision). La bulle part, l'ancre reste. -->
<span class="contents" data-tip-anchor>
	<span
		use:portal
		bind:this={bubble}
		id="tip-{id}"
		role="tooltip"
		aria-hidden={passive ? 'true' : undefined}
		class="rc-tip__bubble {open ? '' : 'sr-only'}"
		style:max-width="{BUBBLE_MAX}px"
	>
		<!-- Passive : texte seulement à l'ouverture (déjà lu par le parent, pas de doublon). -->
		{#if open || !passive}{text}{/if}
	</span>
</span>
