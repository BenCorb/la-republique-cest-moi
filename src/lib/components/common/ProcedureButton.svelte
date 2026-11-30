<script lang="ts">
	import Tip from './Tip.svelte';
	/**
	 * Démarche (B-05, D-02) : sans temps, signée depuis la fiche de l'objet, puis
	 * « Signé · Annuler » tant que le trimestre n'est pas joué. Le composant ne
	 * décide rien : `signed`, `addable` et `reason` viennent de la projection, les
	 * deux actions passent par le contrôleur.
	 */
	import { Stamp as StampIcon } from '@lucide/svelte';
	import type { Component } from 'svelte';

	interface Props {
		/** Libellé du bouton, par exemple « Adhérer ». */
		label: string;
		signed: boolean;
		addable: boolean;
		/** Motif d'indisponibilité, en infobulle ⓘ à côté du bouton grisé. */
		reason?: string | null;
		/** Nom accessible du bouton quand le libellé seul est ambigu. */
		ariaLabel?: string | undefined;
		/** Objet de la démarche, pour le nom accessible d'« Annuler ». */
		subject?: string | undefined;
		icon?: Component<{ class?: string; 'aria-hidden'?: 'true' }> | undefined;
		/** Ligne discrète sous une démarche signée (« Effet à la fin du trimestre »). */
		note?: string | undefined;
		onsign: () => void;
		oncancel: () => void;
	}

	let {
		label,
		signed,
		addable,
		reason = null,
		ariaLabel,
		subject,
		icon: Icon,
		note,
		onsign,
		oncancel
	}: Props = $props();
	const reasonId = $props.id();
</script>

{#if signed}
	<span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1" data-procedure="signed">
		<span class="inline-flex items-center gap-1 text-xs font-semibold text-positive">
			<StampIcon class="size-3.5" aria-hidden="true" /> Signé
		</span>
		<span class="text-xs text-muted" aria-hidden="true">·</span>
		<button
			type="button"
			class="text-xs font-medium text-primary underline underline-offset-2 hover:no-underline"
			aria-label={subject ? `Annuler : ${subject}` : `Annuler : ${label}`}
			onclick={oncancel}
		>
			Annuler
		</button>
		{#if note}<span class="text-xs text-muted">{note}</span>{/if}
	</span>
{:else}
	<span class="inline-flex flex-wrap items-center gap-2" data-procedure="open">
		{#if reason}
			<span class="sr-only" id={reasonId}>{reason}</span>
		{/if}
		<button
			type="button"
			class="rc-btn rc-btn--secondary rc-btn--sm"
			disabled={!addable}
			aria-label={ariaLabel}
			aria-describedby={reason ? reasonId : undefined}
			onclick={onsign}
		>
			{#if Icon}<Icon class="size-3.5" aria-hidden="true" />{/if}
			{label}
		</button>
		{#if reason}
			<Tip text={reason} mark="icon" class="-ml-1"><span class="sr-only">Pourquoi ?</span></Tip>
		{/if}
	</span>
{/if}
