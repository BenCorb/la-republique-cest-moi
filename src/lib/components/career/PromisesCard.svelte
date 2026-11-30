<script lang="ts">
	import { Dices, Hammer, ScrollText, TriangleExclamationPoint, Undo2 } from '@lucide/svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { PromisesView } from '#lib/game/app/view-model.ts';

	/**
	 * Promesses (P3-04, P3-22, B-14) : sous chaque candidature en cours, les
	 * engagements tirés à la déclaration, en cartes (thème, sujet du moment ou tiré
	 * au sort, contre-emploi, effets de l'annonce, levier), puis le registre des
	 * promesses avec leur état, leur avancement et leur échéance. Annoncer une
	 * promesse est une démarche (B-05, D-06) ; préparer une réforme reste une activité.
	 */
	interface Props {
		session: GameSession;
		promises: PromisesView;
		/**
		 * Partie affichée (B-19) : engagements des campagnes en cours (carte de la
		 * campagne, sans cadre), registre des promesses (détail), ou les deux.
		 */
		mode?: 'offers' | 'pledges' | 'all';
		/** Engagements d'une seule campagne (fiche du scrutin). */
		campaignId?: string | null;
	}

	let { session, promises, mode = 'all', campaignId = null }: Props = $props();
	const shownCampaigns = $derived(
		campaignId
			? promises.campaigns.filter((campaign) => campaign.campaignId === campaignId)
			: promises.campaigns
	);
</script>

{#if mode === 'offers'}
	{@render offers()}
{:else}
	<section class="card flex flex-col gap-3" aria-labelledby="promesses-title">
		<h2 id="promesses-title" class="section-title flex items-center gap-2">
			<ScrollText class="size-4" aria-hidden="true" /> Promesses
		</h2>
		{#if mode === 'all'}{@render offers()}{/if}
		{@render pledges()}
	</section>
{/if}

{#snippet offers()}
	{#each shownCampaigns as campaign (campaign.campaignId)}
		{@const topical = campaign.offers.filter((offer) => offer.origin === 'topical').length}
		<section
			class="flex flex-col gap-2"
			aria-labelledby="promesses-{campaign.campaignId}"
			data-testid="pledge-campaign-{campaign.campaignId}"
		>
			<div class="flex flex-wrap items-baseline justify-between gap-2">
				<h3 id="promesses-{campaign.campaignId}" class="text-sm font-semibold">
					{campaign.title} — engagements
					<span class="text-xs font-normal text-muted tabular-nums">
						{campaign.made}/{promises.maxPerCampaign}
					</span>
				</h3>
				<span class="text-xs text-muted">
					{campaign.offers.length} thèmes tirés pour cette campagne : {topical}
					{topical > 1 ? 'sujets' : 'sujet'} du moment, {campaign.offers.length - topical} au hasard
				</span>
			</div>
			<p class="text-xs text-muted">
				{campaign.detail}. Jusqu’à {promises.maxPerCampaign} annonces ; après la victoire, chaque promesse
				devra être réalisée avant son échéance.
			</p>
			{#if campaign.made >= promises.maxPerCampaign}
				<p class="text-xs text-muted">Engagements au complet pour cette campagne.</p>
			{:else if campaign.offers.length === 0}
				<p class="text-xs text-muted">Aucun engagement possible pour ce scrutin.</p>
			{:else}
				<ul class="grid gap-2 sm:grid-cols-2 2xl:grid-cols-4">
					{#each campaign.offers as offer (offer.target)}
						{@const Icon = offer.icon ? actionIcon(offer.icon) : null}
						<li
							class="flex flex-col gap-1.5 rounded-lg border border-line bg-surface p-2.5 text-sm"
							data-testid="offer-{offer.target}"
						>
							<div class="flex flex-wrap items-center justify-between gap-1">
								<span
									class="inline-flex items-center gap-1 rounded-sm bg-sidebar px-1.5 text-[11px] leading-4 font-bold tracking-wider text-muted uppercase"
								>
									{#if Icon}<Icon class="size-3" aria-hidden="true" />{/if}
									{offer.theme}
								</span>
								<span
									class="inline-flex items-center gap-0.5 rounded-sm px-1.5 text-[11px] leading-4 font-bold tracking-wider whitespace-nowrap uppercase {offer.origin ===
									'topical'
										? 'bg-risk-soft text-warning'
										: 'bg-[#e6ebf1] text-primary'}"
								>
									{#if offer.origin === 'topical'}
										<TriangleExclamationPoint class="size-3" aria-hidden="true" />
									{:else}
										<Dices class="size-3" aria-hidden="true" />
									{/if}
									{offer.originLabel}
								</span>
							</div>
							<h4 class="leading-tight font-semibold text-primary">{offer.label}</h4>
							{#if offer.offbeat}
								<span class="inline-flex items-center gap-1 text-xs text-warning">
									<Undo2 class="size-3" aria-hidden="true" /> À contre-emploi de votre parti
								</span>
							{/if}
							<p class="text-xs text-muted">{offer.description}</p>
							{#if offer.chips.length > 0}
								<div class="flex flex-wrap gap-1" aria-label="À l’annonce">
									{#each offer.chips as chip, index (index)}
										<EffectChip {chip} />
									{/each}
								</div>
							{/if}
							<p class="text-xs">{offer.lever}</p>
							{#if promises.pledgeActionId}
								{@const pledgeStep = {
									kind: 'action',
									id: promises.pledgeActionId,
									target: offer.target
								} as const}
								<div class="mt-auto flex justify-end pt-1">
									<ProcedureButton
										label="Annoncer"
										ariaLabel="Annoncer : {offer.label} ({campaign.title})"
										subject="promesse, {offer.label} ({campaign.title})"
										signed={offer.planned}
										addable={offer.addable}
										reason={offer.reason}
										onsign={() => session.controller.addStep(pledgeStep)}
										oncancel={() => session.controller.cancelStep(pledgeStep)}
									/>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}
{/snippet}

{#snippet pledges()}
	{#if promises.pledges.length === 0}
		<p class="text-sm text-muted">
			Aucune promesse pour l’instant. Les engagements se prennent pendant une campagne.
		</p>
	{:else}
		<ul class="flex flex-col gap-2">
			{#each promises.pledges as pledge (pledge.pledgeId)}
				<li class="rounded border border-line p-3 text-sm" data-testid="pledge-{pledge.pledgeId}">
					<div class="flex items-baseline justify-between gap-3">
						<span class="font-medium">{pledge.label}</span>
						<span class="shrink-0 rounded bg-sidebar px-2 py-0.5 text-xs">{pledge.status}</span>
					</div>
					<p class="text-xs text-muted">{pledge.origin}</p>
					<p class="text-xs text-muted">{pledge.lever}</p>
					{#if pledge.inProgress}
						<div class="mt-1 flex items-center gap-2">
							<progress
								class="h-2 flex-1"
								max="100"
								value={pledge.progress}
								aria-label="Avancement : {pledge.label}"
							></progress>
							<span class="text-xs tabular-nums">{pledge.progress} / 100</span>
						</div>
						{#if pledge.amended}
							<p class="text-xs text-warning">Compromis accepté : au mieux partiellement tenue.</p>
						{/if}
						{#if pledge.limited}
							<p class="text-xs text-warning">
								Élu sans ce levier : vous pourrez porter la promesse, au mieux partiellement tenue.
							</p>
						{/if}
					{/if}
					<p class="text-xs">{pledge.detail}</p>
					{#if pledge.inProgress && promises.prepareActionId}
						<div class="mt-1 flex flex-wrap items-center justify-end gap-2">
							{#if pledge.preparePlanned}
								<span class="text-xs text-muted">Réforme préparée ce trimestre.</span>
							{/if}
							{#if pledge.prepareReason}
								<span class="text-xs text-warning" id="prepare-reason-{pledge.pledgeId}">
									{pledge.prepareReason}
								</span>
							{/if}
							<button
								type="button"
								class="btn-secondary btn-small"
								disabled={!pledge.prepareAddable}
								aria-label="Préparer la réforme : {pledge.label}"
								aria-describedby={pledge.prepareReason
									? `prepare-reason-${pledge.pledgeId}`
									: undefined}
								onclick={() =>
									promises.prepareActionId &&
									session.controller.addStep({
										kind: 'action',
										id: promises.prepareActionId,
										target: pledge.pledgeId
									})}
							>
								<Hammer class="size-3.5" aria-hidden="true" /> Préparer la réforme
							</button>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}
