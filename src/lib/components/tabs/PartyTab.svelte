<script lang="ts">
	import { Flag, Stamp } from '@lucide/svelte';
	import ElectionsBoard from '#lib/components/career/ElectionsBoard.svelte';
	import PartyBoard from '#lib/components/career/PartyBoard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { ArenaView } from '#lib/game/app/view-model.ts';
	import Tile from './Tile.svelte';

	/**
	 * Onglet « Mon parti » (chantier B-30), ouvert à l'adhésion : la place dans le
	 * parti (rang, congrès, démarches), puis les scrutins où son investiture compte ;
	 * chaque carte de scrutin ouvre la fiche commune des scrutins. Le congrès joué et
	 * les courants viendront ici (chantier B-36).
	 */
	interface Props {
		session: GameSession;
		arena: ArenaView;
	}

	let { session, arena }: Props = $props();
	const view = $derived(session.snapshot.view);
</script>

{#if view}
	<div class="@container">
		<div class="tiles">
			<Tile
				id="party"
				title={view.career.partyCareer?.party ?? 'Parti'}
				icon={Flag}
				summary={view.sections.party}
				wide
				bare
			>
				<PartyBoard {session} />
			</Tile>
			<Tile
				id="investitures"
				title="Investitures"
				icon={Stamp}
				summary={arena.summaries.elections}
				wide
				bare
			>
				<ElectionsBoard
					ballots={arena.ballots}
					empty="Aucun scrutin à venir ne demande l’investiture du parti."
				/>
			</Tile>
		</div>
	</div>
{/if}
