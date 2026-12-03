<script lang="ts">
	import {
		ChevronRight,
		ClipboardCheck,
		History,
		Landmark,
		MapPin,
		Scale,
		ScrollText,
		Vote
	} from '@lucide/svelte';
	import { journalFilter } from '#lib/components/journal/journal-filter.svelte.ts';
	import ElectionsBoard from '#lib/components/career/ElectionsBoard.svelte';
	import MandatesBoard from '#lib/components/career/MandatesBoard.svelte';
	import ParliamentBoard from '#lib/components/career/ParliamentBoard.svelte';
	import PledgesBoard from '#lib/components/career/PledgesBoard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { ArenaView } from '#lib/game/app/view-model.ts';
	import CommunePanel from './CommunePanel.svelte';
	import RelocationPanel from './RelocationPanel.svelte';
	import Tile from './Tile.svelte';

	/**
	 * Onglet d'une arène électorale (chantier B-30) : la commune, la région, le
	 * Parlement ou le Gouvernement. Ses scrutins et campagnes, ses promesses en cours,
	 * puis ses mandats, en cartes ; chaque carte ouvre sa fiche. La commune s'ouvre sur
	 * son panneau d'entrée de ville, sa couleur politique, son maire sortant et son
	 * rapport de forces (B-32).
	 */
	interface Props {
		session: GameSession;
		arena: ArenaView;
		/** Ouvre le journal (filtre déjà posé sur l'historique électoral). */
		onJournal?: () => void;
	}

	let { session, arena, onJournal }: Props = $props();
	const view = $derived(session.snapshot.view);
	const municipal = $derived(arena.id === 'commune' ? (arena.ballots[0] ?? null) : null);
	const campaigns = $derived(arena.ballots.filter((ballot) => ballot.campaign !== null).length);
</script>

{#if view}
	<div class="@container">
		<div class="tiles">
			{#if arena.id === 'commune'}
				<Tile
					id="commune"
					title="Votre commune"
					icon={MapPin}
					summary="{view.territory.department}, {view.territory.region}."
					wide
					bare
				>
					<div class="rc-panel" data-testid="commune">
						<div class="flex flex-wrap items-center gap-x-6 gap-y-3">
							<!-- Panneau d'entrée d'agglomération : la commune est l'arène de départ. -->
							<p class="town-sign" aria-label="Commune : {view.territory.town}">
								<span>{view.territory.town}</span>
							</p>
							<div class="flex min-w-0 flex-1 flex-col gap-1 text-sm">
								{#if view.commune}
									<p
										class="rc-display text-lg leading-tight text-ink"
										data-testid="commune-colour-label"
									>
										{view.commune.colour}
									</p>
									<p class="text-ink">{view.commune.story}</p>
								{/if}
								<p class={view.commune ? 'text-muted' : 'font-semibold text-ink'}>
									{view.territory.description
										.charAt(0)
										.toUpperCase()}{view.territory.description.slice(1)}.
								</p>
								{#if municipal}
									<p class="text-muted" data-testid="commune-next">
										Prochaines municipales au {municipal.dateLabel}{municipal.campaign
											? ' : vous êtes en campagne'
											: ''}.
									</p>
								{/if}
							</div>
						</div>
						{#if view.commune}
							<CommunePanel commune={view.commune} />
						{/if}
						{#if view.relocation}
							<RelocationPanel {session} relocation={view.relocation} />
						{/if}
					</div>
				</Tile>
			{/if}

			{#if arena.id !== 'government'}
				<Tile
					id="elections"
					title={campaigns > 0
						? 'Campagnes et scrutins'
						: arena.ballots.length > 1
							? 'Prochains scrutins'
							: 'Prochain scrutin'}
					icon={campaigns > 0 ? ClipboardCheck : Vote}
					summary={arena.summaries.elections}
					wide
					bare
				>
					{#snippet aside()}
						{#if onJournal}
							<button
								type="button"
								class="rc-btn rc-btn--ghost rc-btn--sm"
								data-testid="open-elections-history"
								onclick={() => {
									journalFilter.value = 'elections';
									onJournal?.();
								}}
							>
								<History class="size-3.5" aria-hidden="true" />Historique<ChevronRight
									class="size-3.5"
									aria-hidden="true"
								/>
							</button>
						{/if}
					{/snippet}
					<ElectionsBoard ballots={arena.ballots} />
				</Tile>
			{/if}

			{#if view.parliament && (arena.id === 'parliament' || arena.id === 'government')}
				<Tile
					id="assembly"
					title="L’Assemblée"
					icon={Scale}
					summary={view.parliament.summary}
					wide
					bare
				>
					<ParliamentBoard {session} />
				</Tile>
			{/if}

			{#if arena.pledges.length > 0}
				<Tile
					id="promises"
					title={arena.pledges.length > 1 ? 'Promesses en cours' : 'Promesse en cours'}
					icon={ScrollText}
					summary={arena.summaries.promises}
					wide
					bare
				>
					<PledgesBoard {session} pledges={arena.pledges} />
				</Tile>
			{/if}

			<Tile
				id="mandates"
				title={arena.mandates.length > 1 ? 'Mandats' : 'Mandat'}
				icon={Landmark}
				summary={arena.summaries.mandates}
				wide
				bare
			>
				<MandatesBoard {session} mandates={arena.mandates} procedures={arena.id === 'government'} />
			</Tile>
		</div>
	</div>
{/if}

<style>
	/*
	 * Panneau d'entrée d'agglomération : fond blanc, double liseré rouge, nom en
	 * capitales grasses, comme au bord de la route. Seul ornement de l'onglet.
	 */
	.town-sign {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 220px;
		max-width: 100%;
		padding: 14px 22px;
		border: 5px solid var(--color-tricolor-red);
		border-radius: 10px;
		background: #fff;
		box-shadow:
			inset 0 0 0 2px #fff,
			inset 0 0 0 3px var(--color-tricolor-red),
			0 1px 0 var(--color-line);
	}
	.town-sign span {
		color: #111;
		font-family: var(--font-sans, inherit);
		font-size: 20px;
		font-weight: 800;
		letter-spacing: 0.04em;
		line-height: 1.15;
		text-align: center;
		text-transform: uppercase;
		overflow-wrap: anywhere;
	}
</style>
