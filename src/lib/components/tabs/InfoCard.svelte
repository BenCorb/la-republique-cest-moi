<script lang="ts">
	import { Hourglass } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import { tip } from '#lib/components/common/tip.ts';

	/**
	 * Carte d'un onglet (B-21, gabarit `rc-card`) : scrutin, mandat, emploi, proche,
	 * collaborateur… Même face que l'agenda, sans action propre : bandeau à icône ou
	 * médaillon, sablier, prix, marque ; surtitre et titre ; pied libre (bouton,
	 * effets). Variante `slot` : emplacement vide en pointillé (poste à pourvoir).
	 * Gabarit compact (audit B-21) : bandeau réduit à une ligne (icône ou médaillon,
	 * sablier, prix, marque), hauteur au contenu ; la grande face reste à l'agenda.
	 */
	interface Props {
		/** Couleur du bandeau (variable CSS). */
		theme: string;
		icon?: typeof Hourglass | null;
		/** Initiales d'une personne : médaillon à la place de l'icône. */
		initials?: string | null;
		time?: number | null;
		price?: string | null;
		/** Marque en bas du bandeau (« Dans 3 trim. », « Expire T3 »). */
		mark?: string | null;
		kicker?: string | null;
		title: string;
		/** Emplacement vide en pointillé (titre et texte centrés). */
		slot?: boolean;
		/** Carte grisée (hors de portée). */
		dim?: boolean;
		testid?: string;
		/** Complément en infobulle du design (curseur « ? »), jamais l'infobulle native. */
		hint?: string;
		foot?: Snippet;
		children?: Snippet;
	}

	let {
		theme,
		icon: Icon = null,
		initials = null,
		time = null,
		price = null,
		mark = null,
		kicker = null,
		title,
		slot = false,
		dim = false,
		testid,
		hint,
		foot,
		children
	}: Props = $props();

	/**
	 * Carte entière cliquable, comme à l'agenda : un clic hors des boutons de la
	 * carte déclenche son bouton d'ouverture (`data-testid="open-…"`), cherché au
	 * moment du clic ; ce bouton reste le chemin du clavier et du lecteur d'écran.
	 * Curseur et soulèvement suivent la présence de ce bouton (`rc-card--info`, CSS).
	 */
	function openFromCard(event: MouseEvent): void {
		const target = event.target as Element | null;
		if (target?.closest('button, a, input, select, textarea, label, [role="button"]')) return;
		const opener = (event.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(
			'button[data-testid^="open-"]'
		);
		if (opener && !opener.disabled) opener.click();
	}
</script>

{#if slot}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (clavier : bouton d'ouverture) -->
	<div
		class="rc-card rc-card--info rc-card--compact rc-card--slot shrink-0 bg-canvas"
		style:--theme={theme}
		onclick={openFromCard}
		data-testid={testid}
		use:tip={hint}
	>
		{#if Icon}<span class="rc-ico">
				<Icon class="size-7" strokeWidth={1.6} aria-hidden="true" />
			</span>{/if}
		<b class="text-[15px] leading-5 text-ink">{title}</b>
		{#if children}<span class="text-[13px] leading-[18px]">{@render children()}</span>{/if}
		{#if foot}{@render foot()}{/if}
	</div>
{:else}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (clavier : bouton d'ouverture) -->
	<div
		class="rc-card rc-card--info rc-card--compact shrink-0 {initials ? 'rc-card--person' : ''} {dim
			? 'rc-card--locked'
			: ''}"
		style:--theme={theme}
		onclick={openFromCard}
		data-testid={testid}
		use:tip={hint}
	>
		<span class="rc-card__band">
			{#if initials}
				<span class="rc-medal rc-medal--sm" aria-hidden="true">{initials}</span>
			{:else if Icon}
				<span class="rc-ico"><Icon class="size-5" strokeWidth={2} aria-hidden="true" /></span>
			{/if}
			{#if time !== null}
				<span class="rc-time rc-card__time">
					<Tip text="{time} points de temps par trimestre" mark="none" passive>
						<Hourglass class="size-4" strokeWidth={2.25} aria-hidden="true" /><b
							class="tabular-nums"
						>
							{time}
						</b><span class="sr-only"> points de temps par trimestre</span>
					</Tip>
				</span>
			{/if}
			{#if price}
				<span class="rc-price rc-card__price max-w-[55%] truncate tabular-nums">{price}</span>
			{/if}
			{#if mark}<span class="rc-card__break" aria-hidden="true"></span><span class="rc-card__mark">
					{mark}
				</span>{/if}
		</span>
		<span class="rc-card__body">
			<span class="flex min-w-0 flex-col gap-0.5">
				{#if kicker}<span class="rc-card__kicker !whitespace-normal">{kicker}</span>{/if}
				<span class="rc-card__title rc-card__title--long" lang="fr">{title}</span>
				{#if children}<span class="text-xs text-muted">{@render children()}</span>{/if}
			</span>
			{#if foot}<span class="rc-card__foot">{@render foot()}</span>{/if}
		</span>
	</div>
{/if}
