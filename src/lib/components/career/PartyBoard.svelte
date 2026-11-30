<script lang="ts">
	import { ChevronRight, Flag } from '@lucide/svelte';
	import ProcedureCards from '#lib/components/common/ProcedureCards.svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Parti en cartes (refonte de l'onglet Politique, B-21) : la carte du parti
	 * (rang ; fiche avec congrès, candidature et appréciation du congrès),
	 * puis les démarches au parti (dont le départ) dans la même rangée. Sans étiquette : une carte
	 * qui renvoie à la carte des partis (La France).
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
	const party = $derived(view?.career.partyCareer ?? null);
	const world = $derived(view?.world ?? null);
	const detail = $derived(world?.parties.find((entry) => entry.member) ?? null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();
	const THEME = 'var(--color-cat-party)';
</script>

{#if world}
	<ProcedureCards {session} groupId="party" label="Parti et démarches au parti">
		{#snippet lead()}
			<li>
				{#if party}
					<InfoCard
						theme={THEME}
						initials={world.partyAcronym ?? null}
						icon={Flag}
						mark={party.bid ? 'Candidat' : null}
						kicker="Votre parti"
						title={party.party}
						hint={party.party}
						testid="party-career"
					>
						<b class="text-ink">{party.rank}</b>, {party.since}
						{#snippet foot()}
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
								aria-label="Voir le parti : {party.party}"
								data-testid="open-party"
								onclick={() => sheet?.show()}
							>
								Voir<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
						{/snippet}
					</InfoCard>
				{:else}
					<InfoCard theme={THEME} icon={Flag} title="Sans étiquette" slot>
						Adhérer se signe depuis La France, carte des partis{world.joinCosts.length > 0
							? ` (${world.joinCosts.join(', ')})`
							: ''}.
					</InfoCard>
				{/if}
			</li>
		{/snippet}
	</ProcedureCards>

	{#if party}
		<Sheet
			bind:this={sheet}
			theme={THEME}
			initials={world.partyAcronym ?? null}
			icon={Flag}
			mark={party.bid ? 'Candidat' : null}
			kicker="Votre parti · {party.since}"
			title={party.party}
			sub="{party.rank} · {party.congress}"
			testid="party-sheet"
		>
			<div class="flex flex-col gap-3 text-sm">
				{#if detail}
					<p>{detail.description}</p>
					<p>
						<span class="text-muted">Direction :</span>
						{detail.leader} · <span class="text-muted">intentions de vote</span> ≈ {detail.share} %
					</p>
				{/if}
				{#if party.bid}
					<h4 class="rc-rubric !my-0">Votre candidature</h4>
					<p>{party.bid}</p>
				{/if}
				{#if party.appraisal}
					<p class="font-semibold">{party.appraisal}</p>
					{#if party.factors.length > 0}
						<ul class="flex flex-wrap gap-1.5">
							{#each party.factors as factor (factor.label)}
								<li
									class="rounded-sm px-1.5 py-0.5 text-xs {factor.favorable
										? 'bg-gain-soft text-positive'
										: 'bg-risk-soft text-warning'}"
								>
									{factor.favorable ? '+' : '−'}
									{factor.label}
								</li>
							{/each}
						</ul>
					{/if}
				{/if}
				{#if party.retry}<p class="text-warning">{party.retry}</p>{/if}
				<p class="text-xs text-muted">
					Candidature à la direction et ralliements s’ajoutent depuis l’agenda (thème Parti).
				</p>
			</div>
			{#snippet foot()}
				<button type="button" class="rc-btn rc-btn--secondary" onclick={() => sheet?.close()}>
					Fermer
				</button>
			{/snippet}
		</Sheet>
	{/if}
{/if}
