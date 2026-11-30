<script lang="ts">
	import { ChevronRight, FileText, Landmark, ScrollText, Vote } from '@lucide/svelte';
	import BallotReport from '#lib/components/career/BallotReport.svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Historique électoral, filtre « Élections » du journal (refonte B-21) : résultats
	 * des scrutins (procès-verbal en fiche), vos campagnes, mandats passés et
	 * promesses closes. L'onglet Politique ne garde que l'actualité.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const career = $derived(session.snapshot.view?.career ?? null);
	const closed = $derived(
		career?.promises.pledges.filter(
			(pledge) => !pledge.inProgress && pledge.status !== 'Annoncée'
		) ?? []
	);
	let chosen = $state<string | null>(null);
	const result = $derived(career?.results.find((entry) => entry.ballotId === chosen) ?? null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function open(id: string): void {
		chosen = id;
		sheet?.show();
	}
</script>

{#if career}
	<section
		class="grid gap-4 xl:grid-cols-2"
		aria-label="Historique électoral"
		data-testid="elections-history"
	>
		<div class="rc-panel flex flex-col gap-3">
			<h3 class="rc-rubric !my-0 flex items-center gap-2">
				<Vote class="size-4" aria-hidden="true" /> Résultats des scrutins
			</h3>
			{#if career.results.length === 0}
				<p class="text-sm text-muted">Aucun scrutin depuis le début de votre carrière.</p>
			{:else}
				<ul class="flex flex-col gap-3 text-sm">
					{#each career.results as entry (entry.ballotId)}
						<li class="flex items-start justify-between gap-3">
							<span class="min-w-0">
								<b>{entry.label}{entry.early ? ' (anticipées)' : ''}, {entry.dateLabel}</b>
								<span class="block">En tête : {entry.winner}</span>
								<span class="block text-xs text-muted">{entry.shares}</span>
							</span>
							{#if entry.report}
								<button
									type="button"
									class="rc-btn rc-btn--secondary rc-btn--sm shrink-0"
									aria-label="Procès-verbal : {entry.report.title}"
									data-testid="open-report-{entry.ballotId}"
									onclick={() => open(entry.ballotId)}
								>
									<FileText class="size-3.5" aria-hidden="true" />Procès-verbal<ChevronRight
										class="size-3.5"
										aria-hidden="true"
									/>
								</button>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<div class="flex flex-col gap-4">
			{#if career.pastCampaigns.length > 0}
				<div class="rc-panel flex flex-col gap-2">
					<h3 class="rc-rubric !my-0">Vos campagnes</h3>
					<ul class="flex flex-col gap-1.5 text-sm">
						{#each career.pastCampaigns as campaign (campaign.campaignId)}
							<li>
								<b>{campaign.label}, {campaign.dateLabel}</b> · {campaign.outcome}
								{#if campaign.advance}
									<span class="text-xs text-muted"> · {campaign.advance}</span>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			{#if career.pastMandates.length > 0}
				<div class="rc-panel flex flex-col gap-2">
					<h3 class="rc-rubric !my-0 flex items-center gap-2">
						<Landmark class="size-4" aria-hidden="true" /> Mandats passés
					</h3>
					<ul class="flex flex-col gap-1.5 text-sm" data-testid="past-mandates">
						{#each career.pastMandates as past, index (index)}
							<li><b>{past.label}</b> · {past.period}</li>
						{/each}
					</ul>
				</div>
			{/if}
			<div class="rc-panel flex flex-col gap-2">
				<h3 class="rc-rubric !my-0 flex items-center gap-2">
					<ScrollText class="size-4" aria-hidden="true" /> Promesses closes
				</h3>
				{#if closed.length === 0}
					<p class="text-sm text-muted">Aucune promesse close pour l’instant.</p>
				{:else}
					<ul class="flex flex-col gap-2 text-sm">
						{#each closed as pledge (pledge.pledgeId)}
							<li data-testid="pledge-{pledge.pledgeId}">
								<span class="flex items-baseline justify-between gap-3">
									<b>{pledge.label}</b>
									<span class="rc-label shrink-0 !text-[10px]">{pledge.status}</span>
								</span>
								<span class="block text-xs text-muted">{pledge.origin} · {pledge.detail}</span>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
	</section>

	<Sheet
		bind:this={sheet}
		theme="var(--color-cat-institution)"
		icon={FileText}
		kicker={result ? `${result.label} · ${result.dateLabel}` : null}
		title={result?.report?.title ?? 'Procès-verbal'}
		sub={result ? `En tête : ${result.winner}` : null}
		testid="report-sheet"
		onclose={() => (chosen = null)}
	>
		{#if result?.report}<BallotReport report={result.report} />{/if}
		{#snippet foot()}
			<button type="button" class="rc-btn rc-btn--secondary ml-auto" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}
