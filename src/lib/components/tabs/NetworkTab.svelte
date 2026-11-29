<script lang="ts">
	import {
		Building,
		CalendarClock,
		Compass,
		Gavel,
		Handshake,
		Megaphone,
		PiggyBank,
		UserRound,
		UsersRound
	} from '@lucide/svelte';
	import { ringOf } from '#lib/components/common/avatar-ring.ts';
	import Avatar from '#lib/components/common/Avatar.svelte';
	import TierBadge from '#lib/components/common/TierBadge.svelte';
	import EntouragePanel from '#lib/components/entourage/EntouragePanel.svelte';
	import Organisation from '#lib/components/organisation/Organisation.svelte';
	import RelationsPanel from '#lib/components/people/RelationsPanel.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import Meter from './Meter.svelte';
	import Tile from './Tile.svelte';

	/**
	 * Onglet Mon réseau en tableau de bord (D-02, B-19) : l'équipe en cinq postes
	 * (titulaire ou vacance), puis organisation et financement, et les relations
	 * les plus proches. Recruter, négocier et licencier restent dans le détail.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
	const POST_ICONS: Readonly<Record<string, typeof UserRound>> = {
		'post.chief_of_staff': CalendarClock,
		'post.communication': Megaphone,
		'post.treasurer': PiggyBank,
		'post.political_adviser': Compass,
		'post.legal': Gavel
	};
	const TONE_COLOR = {
		good: 'var(--color-positive)',
		neutral: 'var(--color-res-electoral)',
		warning: 'var(--color-warning)',
		danger: 'var(--color-danger)'
	} as const;
	const TONE_TEXT = {
		good: 'text-positive',
		neutral: 'text-muted',
		warning: 'text-warning',
		danger: 'text-danger'
	} as const;
	/** Relations du résumé : les personnes actives, dans l'ordre de la projection. */
	const RELATIONS_SHOWN = 4;
	const active = $derived(view?.people.filter((person) => person.active) ?? []);
	const budget = $derived(
		view?.resources.find((resource) => resource.id === 'politicalBudgetCents') ?? null
	);
</script>

{#if view}
	{@const entourage = view.entourage}
	<div class="@container">
		<div class="tiles">
			<Tile
				id="team"
				title="Votre équipe"
				icon={UsersRound}
				summary={view.sections.team}
				detailLabel="Recruter, négocier, missions et anciens collaborateurs"
				wide
			>
				{#snippet aside()}
					<TierBadge label={entourage.attractiveness.label} color="var(--color-res-electoral)" />
				{/snippet}
				<ul class="grid gap-2 @lg:grid-cols-3 @4xl:grid-cols-5">
					{#each entourage.posts as post (post.id)}
						{@const Icon = POST_ICONS[post.id] ?? UserRound}
						{@const occupant = post.occupant}
						<li
							class="flex min-w-0 flex-col gap-2 rounded-lg border p-2.5 text-sm {occupant
								? 'border-line bg-surface'
								: 'border-dashed border-line'}"
							data-testid="post-summary-{post.id}"
						>
							<span class="flex items-center gap-1.5 font-semibold">
								<Icon class="size-4 shrink-0 text-primary" aria-hidden="true" />
								<span class="leading-tight">{post.label}</span>
							</span>
							{#if occupant}
								<span class="flex items-center gap-2">
									<Avatar id={occupant.characterId} name={occupant.name} role="staff" size="sm" />
									<span class="min-w-0">
										<span class="block truncate font-medium">{occupant.name}</span>
										<TierBadge
											label={occupant.competence.label}
											color={TONE_COLOR[occupant.competence.tone]}
										/>
									</span>
								</span>
								<span class="text-xs text-muted">{occupant.salary}</span>
							{:else if post.lockedReason}
								<span class="line-clamp-3 text-xs text-muted" title={post.lockedReason}>
									Poste fermé : {post.lockedReason}
								</span>
							{:else if post.search?.inProgress}
								<span class="text-xs">Recherche en cours · {post.search.inProgress.due}</span>
							{:else if post.candidates.length > 0}
								<span class="text-xs font-semibold text-warning">
									{post.candidates.length} candidat{post.candidates.length > 1 ? 's' : ''} à examiner
								</span>
							{:else}
								<span class="text-xs text-muted">Poste vacant · référence {post.salary}</span>
							{/if}
						</li>
					{/each}
				</ul>
				{#snippet detail()}
					<EntouragePanel {session} />
				{/snippet}
			</Tile>

			<Tile
				id="organisation"
				title="Organisation et financement"
				icon={Building}
				summary={view.sections.organisation}
				detailLabel="Base militante, organisation, dons et améliorations"
			>
				<div class="flex flex-col gap-1.5">
					<div class="flex items-baseline justify-between gap-2 text-sm">
						<span class="flex items-center gap-1.5">
							<Megaphone class="size-4 text-res-influence" aria-hidden="true" /> Militants actifs
						</span>
						<span class="tabular-nums">
							<b>{view.activists.count}</b>
							<span class="text-xs text-muted">sur {view.activists.capacity} places</span>
						</span>
					</div>
					<Meter
						label="Remplissage de l’accueil militant"
						value={view.activists.fillPercent}
						color="var(--color-res-influence)"
						ticks={[25, 50, 75]}
					/>
					<span class="text-xs text-muted">
						{view.activists.tierLabel}{view.activists.next
							? ` · encore ${view.activists.next.missing} pour « ${view.activists.next.label} »`
							: ''}
					</span>
				</div>
				{#if budget}
					<div class="flex items-baseline justify-between gap-2 border-t border-line pt-3 text-sm">
						<span class="flex items-center gap-1.5">
							<PiggyBank class="size-4 text-res-budget" aria-hidden="true" /> Budget politique
						</span>
						<span class="text-right">
							<b class="tabular-nums">{budget.value}</b>
							<span class="block text-xs text-muted">{budget.forecast} prévu</span>
						</span>
					</div>
				{/if}
				<p class="text-xs text-muted">
					{view.producers.length === 0
						? 'Aucune amélioration : permanence, site, local se développent dans le détail.'
						: `${view.producers.length} amélioration${view.producers.length > 1 ? 's' : ''} en place.`}
				</p>
				{#snippet detail()}
					<Organisation {session} />
				{/snippet}
			</Tile>

			<Tile
				id="relations"
				title="Relations"
				icon={Handshake}
				summary={view.sections.relations}
				detailLabel={view.people.length > RELATIONS_SHOWN
					? `Les ${view.people.length} contacts · traits connus et souvenirs`
					: 'Traits connus et souvenirs'}
			>
				{#if active.length === 0}
					<p class="text-sm text-muted">Personne de marquant pour l’instant.</p>
				{:else}
					<ul class="flex flex-col">
						{#each active.slice(0, RELATIONS_SHOWN) as person (person.id)}
							<li class="flex items-center gap-2.5 border-b border-sidebar py-1.5 last:border-b-0">
								<Avatar id={person.id} name={person.name} role={ringOf(person.role)} size="sm" />
								<span class="min-w-0 flex-1 text-sm">
									<b class="block truncate">{person.name}</b>
									<span class="block truncate text-xs text-muted">{person.role}</span>
								</span>
								<span class="shrink-0 text-xs {TONE_TEXT[person.attitudeTone]}">
									{person.attitude}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
				{#snippet detail()}
					<RelationsPanel {session} />
				{/snippet}
			</Tile>
		</div>
	</div>
{/if}
