<script lang="ts">
	import { UserRound } from '@lucide/svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import type { CandidacyTicketView } from '#lib/game/app/view-model.ts';

	/**
	 * Bulletin de candidature : la place sur la liste en gros chiffre, sur le
	 * bandeau à la couleur du parti, et la situation tamponnée (investi,
	 * dissident, sans étiquette, à trancher). Un dissident a un bandeau hachuré :
	 * il garde la couleur du parti, sans en porter l'étiquette.
	 */
	interface Props {
		ticket: CandidacyTicketView;
		/** Tampon posé avec un rebond (première ouverture de la note). */
		land?: boolean;
	}

	let { ticket, land = false }: Props = $props();

	const STAMP_TONE = {
		gain: 'positive',
		cost: 'danger',
		risk: 'warning',
		neutral: 'primary'
	} as const;
</script>

<article
	class="ticket"
	class:ticket--hatched={ticket.status === 'dissident'}
	class:ticket--void={ticket.status === 'refused' || ticket.status === 'renounced'}
	style:--party={ticket.partyColor}
	data-testid="list-ticket"
	data-status={ticket.status}
>
	<div class="ticket__band">
		{#if ticket.rankLabel}
			<span class="ticket__rank">{ticket.rankLabel}</span>
		{:else}
			<UserRound class="size-7" aria-hidden="true" />
		{/if}
		<span class="ticket__caption">{ticket.rankCaption}</span>
	</div>
	<div class="ticket__body">
		<div class="ticket__head">
			<p class="ticket__party">
				{ticket.partyName ?? 'Sans étiquette'}
				{#if ticket.partyLabel}<span class="ticket__acronym">{ticket.partyLabel}</span>{/if}
			</p>
			<Stamp label={ticket.statusLabel} tone={STAMP_TONE[ticket.tone]} {land} />
		</div>
		<p class="ticket__election">{ticket.election}, scrutin du {ticket.dateLabel}</p>
		<p class="ticket__text">{ticket.text}</p>
	</div>
</article>

<style>
	.ticket {
		display: grid;
		grid-template-columns: 92px minmax(0, 1fr);
		border: 1px solid var(--color-line);
		border-radius: 6px;
		background: var(--color-surface);
		overflow: hidden;
		cursor: default;
	}

	/* Bandeau du bulletin : la couleur du parti, le rang en chiffre de façade. */
	.ticket__band {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		padding: 10px 6px;
		background: var(--party);
		color: var(--color-surface);
		text-align: center;
	}

	.ticket--hatched .ticket__band {
		background: repeating-linear-gradient(
			135deg,
			var(--party) 0 9px,
			color-mix(in srgb, var(--party) 55%, var(--color-surface)) 9px 14px
		);
	}

	.ticket--void .ticket__band {
		background: var(--color-surface);
		color: var(--color-muted);
		border-right: 2px dashed var(--party);
	}

	.ticket__rank {
		font-family: var(--font-display);
		font-weight: 700;
		font-size: 34px;
		line-height: 1;
		font-variant-numeric: lining-nums;
		text-shadow: 0 1px 0 rgb(0 0 0 / 0.18);
	}

	.ticket--void .ticket__rank {
		text-shadow: none;
	}

	.ticket__caption {
		font-size: 11px;
		line-height: 14px;
		font-weight: 600;
	}

	.ticket__body {
		min-width: 0;
		padding: 10px 14px 12px;
	}

	.ticket__head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 6px;
	}

	.ticket__head :global(.rc-stamp) {
		flex-shrink: 0;
	}

	.ticket__party {
		font-family: var(--font-display);
		font-size: 17px;
		font-weight: 700;
		line-height: 22px;
	}

	.ticket__acronym {
		margin-left: 4px;
		font-family: var(--font-sans);
		font-size: 12px;
		font-weight: 600;
		color: var(--color-muted);
	}

	.ticket__election {
		margin-top: 1px;
		font-size: 12px;
		line-height: 16px;
		color: var(--color-muted);
	}

	.ticket__text {
		margin-top: 6px;
		font-size: 14px;
		line-height: 20px;
	}
</style>
