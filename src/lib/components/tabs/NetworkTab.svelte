<script lang="ts">
	import {
		Building,
		CalendarClock,
		ChevronRight,
		Compass,
		Gavel,
		Handshake,
		Lock,
		Megaphone,
		PiggyBank,
		UserRound,
		UsersRound
	} from '@lucide/svelte';
	import { RING_THEME, initialsOf, ringOf } from '#lib/components/common/avatar-ring.ts';
	import TierBadge from '#lib/components/common/TierBadge.svelte';
	import EntouragePanel from '#lib/components/entourage/EntouragePanel.svelte';
	import Organisation from '#lib/components/organisation/Organisation.svelte';
	import RelationsPanel from '#lib/components/people/RelationsPanel.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import Meter from './Meter.svelte';
	import InfoCard from './InfoCard.svelte';
	import { setOpen } from './sections.svelte.ts';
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
	const openPosts = $derived(view?.entourage.posts.filter((post) => !post.lockedReason) ?? []);
	const closedPosts = $derived(view?.entourage.posts.filter((post) => post.lockedReason) ?? []);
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
				bare
			>
				{#snippet aside()}
					<TierBadge label={entourage.attractiveness.label} color="var(--color-res-electoral)" />
				{/snippet}
				<ul class="rc-hand">
					{#each openPosts as post (post.id)}
						{@const Icon = POST_ICONS[post.id] ?? UserRound}
						{@const occupant = post.occupant}
						<li data-testid="post-summary-{post.id}">
							{#if occupant}
								<InfoCard
									theme="var(--color-cat-field)"
									initials={initialsOf(occupant.name)}
									price={occupant.salary}
									kicker={post.label}
									title={occupant.name}
									hint="{post.label} : {occupant.name} · compétence {occupant.competence.label.toLocaleLowerCase(
										'fr'
									)} · {occupant.salary}"
								>
									{#snippet foot()}
										<TierBadge
											label={occupant.competence.label}
											color={TONE_COLOR[occupant.competence.tone]}
										/>
									{/snippet}
								</InfoCard>
							{:else}
								<InfoCard theme="var(--color-cat-field)" icon={Icon} title={post.label} slot>
									{#if post.search?.inProgress}
										Recherche en cours · {post.search.inProgress.due}
									{:else if post.candidates.length > 0}
										<b class="text-warning">
											{post.candidates.length} candidat{post.candidates.length > 1 ? 's' : ''} à examiner
										</b>
									{:else}
										Poste vacant · référence {post.salary}
									{/if}
									{#snippet foot()}
										<button
											type="button"
											class="rc-btn rc-btn--secondary rc-btn--sm"
											aria-label="Recruter : {post.label}"
											onclick={() => setOpen('team', true)}
										>
											Recruter<ChevronRight class="size-3.5" aria-hidden="true" />
										</button>
									{/snippet}
								</InfoCard>
							{/if}
						</li>
					{/each}
					{#if closedPosts.length > 0}
						<!-- Postes fermés en pile (maquette) : intitulés et conditions en infobulle. -->
						<li data-testid="posts-closed" class={closedPosts.length > 1 ? 'rc-stack' : ''}>
							<InfoCard
								theme="var(--color-muted)"
								icon={Lock}
								title={closedPosts.length > 1
									? `${closedPosts.length} postes fermés`
									: closedPosts[0]!.label}
								hint={closedPosts.map((post) => `${post.label} : ${post.lockedReason}`).join('\n')}
								slot
							>
								<span class="line-clamp-4">
									{closedPosts.length > 1
										? `${closedPosts.map((post) => post.label).join(', ')} : s’ouvrent avec l’influence et les mandats.`
										: `Poste fermé : ${closedPosts[0]!.lockedReason}`}
								</span>
							</InfoCard>
						</li>
					{/if}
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
				bare
				detailLabel={view.people.length > RELATIONS_SHOWN
					? `Les ${view.people.length} contacts · traits connus et souvenirs`
					: 'Traits connus et souvenirs'}
			>
				{#if active.length === 0}
					<p class="rc-panel text-sm text-muted">Personne de marquant pour l’instant.</p>
				{:else}
					<ul class="rc-hand">
						{#each active.slice(0, RELATIONS_SHOWN) as person (person.id)}
							<li>
								<InfoCard
									theme={RING_THEME[ringOf(person.role)]}
									initials={initialsOf(person.name)}
									kicker={person.role}
									title={person.name}
									hint="{person.name} · {person.role} · {person.attitude}"
								>
									{#snippet foot()}
										<span class="text-xs font-semibold {TONE_TEXT[person.attitudeTone]}">
											{person.attitude}
										</span>
									{/snippet}
								</InfoCard>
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
