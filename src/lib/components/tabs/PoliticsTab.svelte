<script lang="ts">
	import { tick } from 'svelte';
	import {
		ChevronRight,
		ClipboardCheck,
		Flag,
		Landmark,
		Lock,
		Newspaper,
		Vote
	} from '@lucide/svelte';
	import CareerPanel from '#lib/components/career/CareerPanel.svelte';
	import PromisesCard from '#lib/components/career/PromisesCard.svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import WorldPanel from '#lib/components/world/WorldPanel.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import Meter from './Meter.svelte';
	import InfoCard from './InfoCard.svelte';
	import { setOpen } from './sections.svelte.ts';
	import Tile from './Tile.svelte';

	/**
	 * Onglet Politique en tableau de bord (D-02, B-19) : la campagne en cours en
	 * tête (préparation, sondage, engagements), sinon les prochains scrutins ;
	 * puis mandats, parti et médias en cartes résumées. Le détail de chaque carte
	 * reprend le panneau complet (candidatures, résultats, démarches).
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
	const campaigns = $derived(
		view?.career.calendar.filter((ballot) => ballot.campaign !== null) ?? []
	);
	const upcoming = $derived(view?.career.calendar.slice(0, 3) ?? []);
	/** « Se présenter › » : déplie le calendrier et amène le scrutin à l'écran. */
	async function showBallot(ballotId: string): Promise<void> {
		setOpen('elections', true);
		await tick();
		document
			.querySelector(`[data-testid="ballot-${ballotId}"]`)
			?.scrollIntoView({ behavior: 'smooth', block: 'center' });
	}
	const inMonths = (turns: number): string =>
		turns === 0
			? 'scrutin à la fin de ce trimestre'
			: `dans ${turns} trimestre${turns > 1 ? 's' : ''}`;
</script>

{#if view}
	{@const career = view.career}
	<div class="@container">
		<div class="tiles">
			<Tile
				id="elections"
				title={campaigns.length === 1
					? `Campagne · ${campaigns[0]!.label}`
					: campaigns.length > 1
						? 'Campagnes en cours'
						: 'Prochains scrutins'}
				icon={campaigns.length > 0 ? ClipboardCheck : Vote}
				summary={view.sections.elections}
				detailLabel="Calendrier, candidatures, résultats et promesses"
				accent={campaigns.length > 0 ? 'var(--color-cat-field)' : null}
				wide
				bare={campaigns.length === 0 && upcoming.length > 0}
			>
				{#snippet aside()}
					{#if campaigns.length > 0}<Stamp label="Campagne" tone="danger" />{/if}
				{/snippet}
				{#if campaigns.length > 0}
					{#each campaigns as ballot (ballot.ballotId)}
						{@const campaign = ballot.campaign!}
						<div class="flex flex-col gap-3" data-testid="campaign-summary-{campaign.campaignId}">
							<p class="text-sm text-muted">
								{#if campaigns.length > 1}<span class="font-semibold text-ink">{ballot.label}</span>
									·
								{/if}Scrutin au {ballot.dateLabel}, {inMonths(ballot.turnsLeft)} · {campaign.investiture}
								· enjeu : {ballot.stake}
							</p>
							<div class="grid gap-4 @2xl:grid-cols-2">
								<div class="flex flex-col gap-1.5">
									<div class="flex items-baseline justify-between gap-2 text-sm">
										<span class="flex items-center gap-1.5">
											<ClipboardCheck class="size-4 text-res-preparation" aria-hidden="true" />
											Préparation
										</span>
										<b class="tabular-nums">{campaign.preparation}</b>
									</div>
									<Meter
										label="Préparation"
										value={campaign.preparation}
										color="var(--color-res-preparation)"
										ticks={[25, 50, 75]}
									/>
									<p class="text-xs text-muted">
										Porte-à-porte, réunions publiques et meetings la font monter (agenda).
									</p>
								</div>
								<div class="flex flex-col gap-1.5">
									<span class="text-[11px] font-bold tracking-wider text-muted uppercase">
										Sondage
									</span>
									{#if campaign.poll}
										<div class="flex items-baseline justify-between gap-2 text-sm">
											<span class="min-w-0 truncate">
												Vous, face à {campaign.opponent ?? 'l’adversaire principal'}
											</span>
											<b class="shrink-0 tabular-nums">
												{campaign.poll.min} à {campaign.poll.max} %
											</b>
										</div>
										<Meter
											label="Sondage"
											value={campaign.poll.min}
											upTo={campaign.poll.max}
											color="var(--color-cat-party)"
											ticks={[50]}
										/>
										<p class="text-xs text-muted">
											Fourchette face à l’adversaire principal : un sondage n’est pas un résultat.
										</p>
									{:else}
										<p class="text-sm text-muted">
											Adversaire : {campaign.opponent ?? 'connu au prochain trimestre'}. Le premier
											sondage paraît au trimestre suivant la déclaration.
										</p>
									{/if}
								</div>
							</div>
						</div>
					{/each}
					<div class="border-t border-line pt-3">
						<PromisesCard {session} promises={career.promises} mode="offers" />
					</div>
				{:else if upcoming.length === 0}
					<p class="rc-panel text-sm text-muted">Aucun scrutin annoncé.</p>
				{:else}
					<ul class="rc-hand">
						{#each upcoming as ballot (ballot.ballotId)}
							<li>
								<InfoCard
									theme="var(--color-cat-institution)"
									icon={Vote}
									mark={ballot.turnsLeft === 0 ? 'Ce trimestre' : `Dans ${ballot.turnsLeft} trim.`}
									kicker="{ballot.label.replace(/^Élections /u, '')} · {ballot.dateLabel}"
									title={ballot.stake.charAt(0).toUpperCase() + ballot.stake.slice(1)}
									hint="{ballot.label} du {ballot.dateLabel} · {ballot.filing}"
									testid="ballot-card-{ballot.ballotId}"
								>
									{ballot.filing.replace(/^Candidatures closes au /u, 'Dépôt avant le ')}
									{#snippet foot()}
										{#if ballot.candidacyPlanned}
											<Stamp label="Signé" tone="institution" />
										{:else}
											<button
												type="button"
												class="rc-btn rc-btn--secondary rc-btn--sm"
												aria-label="Voir la candidature : {ballot.label} du {ballot.dateLabel}"
												onclick={() => showBallot(ballot.ballotId)}
											>
												Se présenter<ChevronRight class="size-3.5" aria-hidden="true" />
											</button>
										{/if}
									{/snippet}
								</InfoCard>
							</li>
						{/each}
					</ul>
				{/if}
				{#snippet detail()}
					<CareerPanel {session} part="elections" />
				{/snippet}
			</Tile>

			<Tile
				id="mandates"
				title={career.mandates.length > 1 ? 'Mandats' : 'Mandat'}
				icon={Landmark}
				summary={view.sections.mandates}
				bare
				detailLabel={career.pastMandates.length > 0
					? `Mandats en détail, démissions, cumul · ${career.pastMandates.length} passé${career.pastMandates.length > 1 ? 's' : ''}`
					: 'Mandats en détail, démissions et cumul'}
			>
				<ul class="rc-hand">
					{#each career.mandates as mandate (mandate.instanceId)}
						<li>
							<InfoCard
								theme="var(--color-cat-institution)"
								icon={Landmark}
								time={mandate.timePerTurn}
								kicker="{mandate.within ? 'Fonction' : 'Mandat'} · depuis {mandate.since}"
								title={mandate.label}
								hint="{mandate.label} · {mandate.ends}"
								testid="mandate-card-{mandate.instanceId}"
							>
								{mandate.ends}
								{#snippet foot()}
									<span class="truncate text-xs font-semibold text-positive tabular-nums">
										{mandate.income.join(' · ')}
									</span>
								{/snippet}
							</InfoCard>
						</li>
					{:else}
						<li>
							<InfoCard theme="var(--color-cat-institution)" icon={Lock} title="Sans mandat" slot>
								Les candidatures se déposent depuis les scrutins.
							</InfoCard>
						</li>
					{/each}
				</ul>
				{#snippet detail()}
					<CareerPanel {session} part="mandates" />
				{/snippet}
			</Tile>

			<Tile
				id="party"
				title={career.partyCareer?.party ?? 'Parti'}
				icon={Flag}
				summary={view.sections.party}
				detailLabel={career.partyCareer
					? 'Congrès, démarches au parti, quitter le parti'
					: 'Votre étiquette et les partis'}
				accent="var(--color-cat-party)"
				accentSide="left"
			>
				{#if career.partyCareer}
					{@const party = career.partyCareer}
					<p class="text-sm">
						<b>{party.rank}</b>, {party.since}
						<span class="block text-xs text-muted">{party.congress}</span>
					</p>
					{#if party.bid}<p class="text-xs">{party.bid}</p>{/if}
				{:else}
					<p class="text-sm">{view.world.affiliation}</p>
					<p class="text-xs text-muted">
						Adhérer est une démarche sans temps, signée depuis La France, carte des partis.
					</p>
				{/if}
				{#snippet detail()}
					<WorldPanel {session} part="affiliation" />
					<CareerPanel {session} part="party" />
				{/snippet}
			</Tile>

			<Tile
				id="media"
				title="Médias"
				icon={Newspaper}
				summary={view.sections.media}
				detailLabel="Lignes éditoriales, interviews et déjeuners"
			>
				<ul class="flex flex-col gap-1.5">
					{#each [...career.media.outlets]
						.sort((a, b) => Number(b.follows) - Number(a.follows))
						.slice(0, 4) as outlet (outlet.mediaId)}
						<li class="flex items-center justify-between gap-2 text-sm">
							<span class="min-w-0 truncate">
								{outlet.name}
								<span class="text-xs text-muted">· {outlet.kindLabel}</span>
							</span>
							<span class="shrink-0 text-xs {outlet.follows ? '' : 'text-muted'}">
								{outlet.follows ? outlet.relationLabel : 'Ne vous suit pas'}
							</span>
						</li>
					{/each}
				</ul>
				{#snippet detail()}
					<CareerPanel {session} part="media" />
				{/snippet}
			</Tile>
		</div>
	</div>
{/if}
