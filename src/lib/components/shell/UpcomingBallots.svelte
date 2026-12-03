<script lang="ts">
	import { ChevronRight, Vote } from '@lucide/svelte';
	import { ballotStatus, shortBallot } from '#lib/components/career/ballot-status.ts';
	import { openBallot } from '#lib/components/career/ballot-sheet.svelte.ts';
	import type { BallotView } from '#lib/game/app/view-model.ts';

	/**
	 * Scrutins à venir au carnet (onglets par arène, B-30) : les élections n'ont plus
	 * d'onglet unique, le carnet les rappelle toutes. Une ligne par scrutin (date,
	 * état de la candidature) ; un clic ouvre la fiche du scrutin, où l'on se présente.
	 */
	interface Props {
		calendar: readonly BallotView[];
	}

	let { calendar }: Props = $props();
	const TONE = {
		urgent: 'text-danger font-semibold',
		active: 'text-positive font-semibold',
		open: 'text-ink',
		closed: 'text-muted'
	} as const;
</script>

<section aria-labelledby="ballots-title" data-testid="upcoming-ballots">
	<h3 id="ballots-title" class="rc-rubric !mt-0">Scrutins à venir</h3>
	{#if calendar.length === 0}
		<p class="text-xs text-muted">Aucun scrutin annoncé.</p>
	{:else}
		<ul class="flex flex-col gap-1">
			{#each calendar as ballot (ballot.ballotId)}
				{@const status = ballotStatus(ballot)}
				<li>
					<button
						type="button"
						class="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left hover:bg-surface"
						aria-label="Voir le scrutin : {ballot.label} du {ballot.dateLabel} ({status.text})"
						data-testid="upcoming-{ballot.ballotId}"
						onclick={() => openBallot(ballot.ballotId)}
					>
						<span
							class="grid size-7 shrink-0 place-items-center rounded-md text-on-primary {status.tone ===
							'closed'
								? 'opacity-50'
								: ''}"
							style:background={ballot.campaign
								? 'var(--color-cat-field)'
								: 'var(--color-cat-institution)'}
						>
							<Vote class="size-3.5" aria-hidden="true" />
						</span>
						<span class="flex min-w-0 flex-1 flex-col text-[13px] leading-[17px]">
							<span class="flex items-baseline justify-between gap-2">
								<b class="truncate text-ink">{shortBallot(ballot)}</b>
								<span class="shrink-0 text-xs text-muted tabular-nums">{ballot.dateLabel}</span>
							</span>
							<span class="truncate text-xs {TONE[status.tone]}">{status.text}</span>
						</span>
						<ChevronRight class="size-3.5 shrink-0 text-muted" aria-hidden="true" />
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</section>
