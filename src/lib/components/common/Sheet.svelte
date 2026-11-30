<script lang="ts">
	import { Hourglass, X } from '@lucide/svelte';
	import type { Snippet } from 'svelte';

	/**
	 * Fenêtre au gabarit de la fiche de carte (B-21, refonte des onglets) : la carte en
	 * grand à gauche (couleur du thème, grande icône ou médaillon, sablier, prix,
	 * marque), le détail à droite (surtitre, titre, sous-titre, corps défilant) et
	 * les actions en pied. Dialogue natif : Échap et un clic hors de la fenêtre la
	 * ferment, le focus revient à l'élément qui l'a ouverte.
	 */
	interface Props {
		/** Couleur du thème (variable CSS). */
		theme: string;
		icon?: typeof X | null;
		/** Initiales : médaillon à la place de l'icône (personne, parti). */
		initials?: string | null;
		time?: number | null;
		price?: string | null;
		mark?: string | null;
		kicker?: string | null;
		title: string;
		sub?: string | null;
		testid?: string;
		onclose?: () => void;
		children: Snippet;
		foot?: Snippet;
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
		sub = null,
		testid,
		onclose,
		children,
		foot
	}: Props = $props();

	const id = $props.id();
	let dialog: HTMLDialogElement | undefined = $state();
	let open = $state(false);

	export function show(): void {
		open = true;
		if (dialog && !dialog.open) dialog.showModal();
	}

	export function close(): void {
		dialog?.close();
	}
</script>

<dialog
	bind:this={dialog}
	class="m-auto max-h-none max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-[rgba(23,30,40,0.55)]"
	aria-labelledby="sheet-title-{id}"
	data-testid={testid}
	onclose={() => {
		open = false;
		onclose?.();
	}}
	onclick={(event) => {
		if (event.target === dialog) dialog?.close();
	}}
>
	{#if open}
		<div
			class="rc-window rc-sheet max-h-[min(90dvh,680px)] w-[min(880px,94vw)]"
			style:--theme={theme}
		>
			<div class="rc-sheet__art max-[700px]:!hidden" aria-hidden="true">
				{#if initials}
					<span class="rc-medal rc-medal--xl">{initials}</span>
				{:else if Icon}
					<span class="rc-ico"><Icon class="size-24" strokeWidth={1.4} /></span>
				{/if}
				{#if time !== null}
					<span class="rc-time">
						<Hourglass class="size-[22px]" strokeWidth={2.25} />
						<b class="tabular-nums">{time}</b>
					</span>
				{/if}
				{#if price}<span class="rc-price tabular-nums">{price}</span>{/if}
				{#if mark}<span class="rc-card__mark">{mark}</span>{/if}
			</div>
			<div class="rc-sheet__main">
				<div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pt-5 pb-5">
					<header class="flex items-start justify-between gap-2">
						<div class="min-w-0">
							{#if kicker}<p class="rc-label" style:color={theme}>{kicker}</p>{/if}
							<h3 id="sheet-title-{id}" class="rc-window__title">{title}</h3>
							{#if sub}<p class="rc-window__sub">{sub}</p>{/if}
						</div>
						<button
							type="button"
							class="rc-window__close shrink-0"
							aria-label="Fermer"
							onclick={() => dialog?.close()}
						>
							<X class="size-5" aria-hidden="true" />
						</button>
					</header>
					{@render children()}
				</div>
				{#if foot}
					<div class="rc-window__foot">{@render foot()}</div>
				{/if}
			</div>
		</div>
	{/if}
</dialog>
