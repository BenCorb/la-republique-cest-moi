<script lang="ts">
	import { ChevronRight, ClipboardCheck, Vote } from '@lucide/svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import type { BallotView } from '#lib/game/app/view-model.ts';
	import { openBallot } from './ballot-sheet.svelte.ts';

	/**
	 * Scrutins et campagnes d'une arène en cartes (refonte B-21, onglets par arène
	 * B-30) : les campagnes déclarées d'abord, puis les scrutins à venir. Un clic
	 * ouvre la fiche du scrutin (`BallotSheet`, une seule pour toute la coque).
	 */
	interface Props {
		ballots: readonly BallotView[];
		/** Phrase quand l'arène n'a aucun scrutin annoncé. */
		empty?: string;
	}

	let { ballots: list, empty = 'Aucun scrutin annoncé.' }: Props = $props();
	const ballots = $derived([
		...list.filter((ballot) => ballot.campaign !== null),
		...list.filter((ballot) => ballot.campaign === null)
	]);

	const when = (turns: number): string => (turns === 0 ? 'Ce trimestre' : `Dans ${turns} trim.`);
	const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
	const short = (label: string): string => label.replace(/^Élections /u, '');
</script>

{#if ballots.length === 0}
	<p class="rc-panel text-sm text-muted">{empty}</p>
{:else}
	<ul class="rc-hand" aria-label="Scrutins et campagnes">
		{#each ballots as entry (entry.ballotId)}
			{@const campaign = entry.campaign}
			<li>
				<InfoCard
					theme={campaign ? 'var(--color-cat-field)' : 'var(--color-cat-institution)'}
					icon={campaign ? ClipboardCheck : Vote}
					mark={when(entry.turnsLeft)}
					price={campaign?.poll ? `${campaign.poll.min}–${campaign.poll.max} %` : null}
					kicker="{short(entry.label)}{entry.early ? ' anticipées' : ''} · {entry.dateLabel}"
					title={capital(entry.stake)}
					testid={campaign
						? `campaign-summary-${campaign.campaignId}`
						: `ballot-card-${entry.ballotId}`}
				>
					{#if !campaign}
						{entry.filing.replace(/^Candidatures closes au /u, 'Dépôt avant le ')}
					{/if}
					{#snippet foot()}
						{#if campaign}
							<span class="text-xs text-muted tabular-nums">Prép. {campaign.preparation}</span>
						{/if}
						{#if !campaign && entry.candidacyPlanned}
							<Stamp label="Signé" tone="institution" />
						{/if}
						<button
							type="button"
							class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
							aria-label="{campaign
								? 'Gérer la campagne'
								: 'Voir la candidature'} : {entry.label} du {entry.dateLabel}"
							data-testid="open-ballot-{entry.ballotId}"
							onclick={() => openBallot(entry.ballotId)}
						>
							{campaign ? 'Gérer' : entry.candidacyPlanned ? '' : 'Se présenter'}<ChevronRight
								class="size-3.5"
								aria-hidden="true"
							/>
						</button>
					{/snippet}
				</InfoCard>
			</li>
		{/each}
	</ul>
{/if}
