<script lang="ts">
	import {
		ClipboardCheck,
		Flag,
		Landmark,
		Lock,
		Newspaper,
		ScrollText,
		Vote
	} from '@lucide/svelte';
	import CareerPanel from '#lib/components/career/CareerPanel.svelte';
	import ElectionsBoard from '#lib/components/career/ElectionsBoard.svelte';
	import PledgesBoard from '#lib/components/career/PledgesBoard.svelte';
	import WorldPanel from '#lib/components/world/WorldPanel.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import InfoCard from './InfoCard.svelte';
	import Tile from './Tile.svelte';

	/**
	 * Onglet Politique en tableau de bord (D-02, B-19, refonte B-21) : campagnes et
	 * scrutins en cartes (fiche du scrutin au clic), puis mandats, parti et médias.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
	const campaigns = $derived(
		view?.career.calendar.filter((ballot) => ballot.campaign !== null) ?? []
	);
	const openPledges = $derived(
		view?.career.promises.pledges.filter((pledge) => pledge.inProgress).length ?? 0
	);
</script>

{#if view}
	{@const career = view.career}
	<div class="@container">
		<div class="tiles">
			<Tile
				id="elections"
				title={campaigns.length > 0 ? 'Campagnes et scrutins' : 'Prochains scrutins'}
				icon={campaigns.length > 0 ? ClipboardCheck : Vote}
				summary={view.sections.elections}
				detailLabel="Historique, résultats et promesses"
				wide
				bare
			>
				<ElectionsBoard {session} />
				{#snippet detail()}
					<CareerPanel {session} part="elections" />
				{/snippet}
			</Tile>

			{#if openPledges > 0}
				<Tile
					id="promises"
					title={openPledges > 1 ? 'Promesses en cours' : 'Promesse en cours'}
					icon={ScrollText}
					summary={view.sections.promises}
					wide
					bare
				>
					<PledgesBoard {session} />
				</Tile>
			{/if}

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
