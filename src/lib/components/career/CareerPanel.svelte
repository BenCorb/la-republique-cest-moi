<script lang="ts">
	import BallotReport from './BallotReport.svelte';
	import { Vote } from '@lucide/svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import PromisesCard from './PromisesCard.svelte';
	import MediaCard from './MediaCard.svelte';
	import ProcedureList from '../common/ProcedureList.svelte';

	/**
	 * Carrière politique (P2-02), découpée en parties pour l'onglet Politique (D-02) :
	 * historique électoral (campagnes, mandats passés, résultats, promesses),
	 * parti, médias. Démissions, candidatures et motions sont des démarches (B-05).
	 */
	interface Props {
		session: GameSession;
		part: 'elections' | 'party' | 'media';
	}

	let { session, part }: Props = $props();
	const career = $derived(session.snapshot.view?.career ?? null);
</script>

{#if career}
	<div class="grid gap-5 xl:grid-cols-2">
		{#if part === 'party' && career.partyCareer}
			{@const party = career.partyCareer}
			<section
				class="card flex flex-col gap-2"
				aria-labelledby="parti-title"
				data-testid="party-career"
			>
				<h2 id="parti-title" class="section-title">Votre parti</h2>
				<p class="text-sm">
					<span class="font-semibold">{party.rank}</span> du {party.party}, {party.since}
				</p>
				<p class="text-xs text-muted">{party.congress}</p>
				{#if party.bid}
					<p class="text-sm">{party.bid}</p>
				{/if}
				{#if party.appraisal}
					<p class="text-xs">
						<span class="font-semibold">{party.appraisal}</span>
						<span class="text-muted">
							— {party.factors
								.map((factor) => `${factor.favorable ? '+' : '−'} ${factor.label}`)
								.join(' · ')}
						</span>
					</p>
				{/if}
				{#if party.retry}
					<p class="text-xs text-warning">{party.retry}</p>
				{/if}
				<ProcedureList {session} groupId="party" title="Démarches au parti" />
				<p class="text-xs text-muted">
					Candidature à la direction et ralliements s’ajoutent depuis l’agenda (thème Parti).
				</p>
			</section>
		{/if}
		{#if part === 'media'}
			<div class="xl:col-span-2"><MediaCard {session} media={career.media} /></div>
		{/if}

		{#if part === 'elections'}
			<!-- Historique (la fiche du scrutin porte candidatures et campagnes, B-21). -->
			<section class="card flex flex-col gap-3" aria-labelledby="historique-title">
				<h2 id="historique-title" class="sr-only">Historique électoral</h2>
				{#if career.pastCampaigns.length > 0}
					<h3 class="section-title">Vos campagnes</h3>
					<ul class="flex flex-col gap-1 text-sm">
						{#each career.pastCampaigns as campaign (campaign.campaignId)}
							<li>
								<span class="font-medium">{campaign.label}, {campaign.dateLabel}</span> — {campaign.outcome}
								{#if campaign.advance}
									<span class="text-xs text-muted"> · {campaign.advance}</span>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
				{#if career.pastMandates.length > 0}
					<h3 class="section-title">Mandats passés</h3>
					<ul class="flex flex-col gap-1 text-sm" data-testid="past-mandates">
						{#each career.pastMandates as past, index (index)}
							<li>{past.label} — {past.period}</li>
						{/each}
					</ul>
				{/if}
				<h3 class="section-title mt-2 flex items-center gap-2">
					<Vote class="size-4" aria-hidden="true" /> Derniers résultats
				</h3>
				{#if career.results.length === 0}
					<p class="text-sm text-muted">Aucun scrutin depuis le début de votre carrière.</p>
				{:else}
					<ul class="flex flex-col gap-2 text-sm">
						{#each career.results as result (result.ballotId)}
							<li>
								<span class="font-medium">
									{result.label}{result.early ? ' (anticipées)' : ''}, {result.dateLabel}
								</span>
								— en tête : {result.winner}
								<span class="block text-xs text-muted">{result.shares}</span>
								{#if result.report}
									<details class="mt-1">
										<summary class="cursor-pointer text-xs text-primary">
											Procès-verbal — {result.report.title}
										</summary>
										<div class="mt-1"><BallotReport report={result.report} /></div>
									</details>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<PromisesCard {session} promises={career.promises} mode="pledges" />
		{/if}
	</div>
{/if}
