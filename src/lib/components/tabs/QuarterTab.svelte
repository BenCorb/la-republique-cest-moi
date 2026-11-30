<script lang="ts">
	import { Gauge, Scale, Users } from '@lucide/svelte';
	import Agenda from '#lib/components/agenda/Agenda.svelte';
	import SupportsCard from '#lib/components/career/SupportsCard.svelte';
	import Dashboard from '#lib/components/dashboard/Dashboard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import FixedCard from './FixedCard.svelte';
	import Tile from './Tile.svelte';

	/**
	 * Onglet Trimestre (D-02) : agenda, puis fixe du trimestre, situation et soutiens,
	 * ouverts à plat comme les sections des autres onglets (audit B-21 : une seule
	 * grammaire d'écran, plus de section repliable).
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
</script>

{#if view}
	<div class="flex flex-col gap-6">
		<Agenda {session} />
		<div class="@container">
			<div class="tiles">
				<Tile
					id="fixed"
					title="Fixe ce trimestre"
					icon={Scale}
					summary={view.sections.fixed}
					wide
					bare
				>
					<FixedCard lines={view.fixed} balance={view.fixedBalance} />
				</Tile>
				<Tile
					id="situation"
					title="Situation"
					icon={Gauge}
					summary={view.sections.situation}
					wide
					bare
				>
					<Dashboard {session} part="situation" />
				</Tile>
				<Tile
					id="supports"
					title="Soutiens et tendances"
					icon={Users}
					summary={view.sections.supports}
					wide
					bare
				>
					<div class="flex flex-col gap-4">
						<SupportsCard supports={view.supports} />
						<Dashboard {session} part="trends" />
					</div>
				</Tile>
			</div>
		</div>
	</div>
{/if}
