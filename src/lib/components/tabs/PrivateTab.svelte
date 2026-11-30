<script lang="ts">
	import { BriefcaseBusiness, Coins, HeartPulse, Scale } from '@lucide/svelte';
	import Avatar from '#lib/components/common/Avatar.svelte';
	import TierBadge from '#lib/components/common/TierBadge.svelte';
	import Dashboard from '#lib/components/dashboard/Dashboard.svelte';
	import Employment from '#lib/components/wealth/Employment.svelte';
	import Wealth from '#lib/components/wealth/Wealth.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import Tile from './Tile.svelte';

	/**
	 * Onglet Vie privée en tableau de bord (D-02, B-19) : l'emploi en tête, offres
	 * en cartes ; puis santé et famille, exposition et justice, patrimoine.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
	const family = $derived(
		view?.people.filter((person) => person.active && person.role.startsWith('Famille')) ?? []
	);
	const TONE = {
		good: 'text-positive',
		neutral: 'text-muted',
		warning: 'text-warning',
		danger: 'text-danger'
	} as const;
</script>

{#if view}
	<div class="@container">
		<div class="tiles">
			<Tile
				id="employment"
				title="Emploi"
				icon={BriefcaseBusiness}
				summary={view.sections.employment}
				wide
				bare
			>
				<Employment {session} />
			</Tile>

			<Tile id="health" title="Santé et famille" icon={HeartPulse} summary={view.sections.health}>
				<Dashboard {session} part="health" bare />
				{#if family.length > 0}
					<ul class="flex flex-col gap-2 border-t border-line pt-3">
						{#each family as person (person.id)}
							<li class="flex items-center gap-2.5 text-sm">
								<Avatar id={person.id} name={person.name} role="family" size="sm" />
								<span class="min-w-0 flex-1">
									<b class="block truncate">{person.name}</b>
									<span class="block text-xs text-muted">{person.role}</span>
								</span>
								<span class="shrink-0 text-xs {TONE[person.attitudeTone]}">{person.attitude}</span>
							</li>
						{/each}
					</ul>
				{/if}
			</Tile>

			<Tile
				id="wealth"
				title="Patrimoine"
				icon={Coins}
				summary={view.sections.wealth}
				detailLabel="Train de vie, emprunts, biens et investissements"
			>
				<Wealth {session} part="summary" />
				<div class="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
					<span class="text-sm">
						<TierBadge label={view.wealth.lifestyle.label} color="var(--color-res-cash)" />
					</span>
					<span class="text-xs text-muted">{view.wealth.lifestyle.cost} par trimestre</span>
				</div>
				{#snippet detail()}
					<Wealth {session} part="detail" />
				{/snippet}
			</Tile>

			<Tile id="justice" title="Exposition et justice" icon={Scale} summary={view.sections.justice}>
				<Dashboard {session} part="justice" bare />
			</Tile>
		</div>
	</div>
{/if}
