<script lang="ts">
	import { ClipboardCheck, Flag, Landmark, Newspaper, ScrollText, Vote } from '@lucide/svelte';
	import CareerPanel from '#lib/components/career/CareerPanel.svelte';
	import MandatesBoard from '#lib/components/career/MandatesBoard.svelte';
	import PartyBoard from '#lib/components/career/PartyBoard.svelte';
	import MediaBoard from '#lib/components/career/MediaBoard.svelte';
	import ElectionsBoard from '#lib/components/career/ElectionsBoard.svelte';
	import PledgesBoard from '#lib/components/career/PledgesBoard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import Tile from './Tile.svelte';

	/**
	 * Onglet Politique en tableau de bord (D-02, B-19, refonte B-21) : campagnes et
	 * scrutins, promesses en cours, mandats, parti et médias en cartes ; chaque carte
	 * ouvre sa fiche (gabarit Sheet). Aucun dépliant hormis l’historique.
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
				wide
				bare
			>
				<MandatesBoard {session} />
			</Tile>

			<Tile
				id="party"
				title={career.partyCareer?.party ?? 'Parti'}
				icon={Flag}
				summary={view.sections.party}
				wide
				bare
			>
				<PartyBoard {session} />
			</Tile>

			<Tile id="media" title="Médias" icon={Newspaper} summary={view.sections.media} wide bare>
				<MediaBoard {session} />
			</Tile>
		</div>
	</div>
{/if}
