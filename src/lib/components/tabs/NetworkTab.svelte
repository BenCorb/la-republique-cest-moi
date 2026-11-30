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
	import ProcedureCards from '#lib/components/common/ProcedureCards.svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import InfoCard from './InfoCard.svelte';
	import Tile from './Tile.svelte';

	/**
	 * Onglet Mon réseau en tableau de bord (D-02, B-19) : l'équipe en cinq postes
	 * (titulaire ou vacance), organisation et financement, et tous les contacts, en
	 * cartes (refonte B-21) ; chaque carte ouvre sa fiche (recruter, négocier,
	 * acheter, traits et souvenirs). Aucun dépliant.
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
	const openPosts = $derived(view?.entourage.posts.filter((post) => !post.lockedReason) ?? []);
	const closedPosts = $derived(view?.entourage.posts.filter((post) => post.lockedReason) ?? []);
	/** Contacts : les personnes actives d'abord, puis les anciennes (grisées). */
	const people = $derived([
		...(view?.people.filter((person) => person.active) ?? []),
		...(view?.people.filter((person) => !person.active) ?? [])
	]);
	type Chosen =
		| { kind: 'team' }
		| { kind: 'activists' }
		| { kind: 'budget' }
		| { kind: 'post' | 'group' | 'upgrade' | 'person'; id: string }
		| null;
	let chosen = $state<Chosen>(null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function open(next: NonNullable<Chosen>): void {
		chosen = next;
		sheet?.show();
	}

	/** Salaire court pour la pastille (« 17 500 € par trimestre » → « 17 500 € »). */
	const short = (salary: string): string => salary.replace(/ par trimestre$/u, '');

	const sheetLook = $derived.by(() => {
		const base = {
			theme: 'var(--color-cat-field)',
			icon: UsersRound as typeof UserRound | null,
			initials: null as string | null,
			kicker: null as string | null,
			title: '',
			sub: null as string | null
		};
		if (!view || !chosen) return base;
		if (chosen.kind === 'team')
			return { ...base, kicker: 'Votre équipe', title: 'Recrutement et anciens collaborateurs' };
		if (chosen.kind === 'budget')
			return {
				...base,
				theme: 'var(--color-res-budget)',
				icon: PiggyBank,
				kicker: 'Budget politique',
				title: budget?.value ?? '',
				sub: `${budget?.forecast ?? ''} prévu ce trimestre`
			};
		if (chosen.kind === 'activists')
			return {
				...base,
				theme: 'var(--color-res-influence)',
				icon: Megaphone,
				kicker: 'Base militante',
				title: `${view.activists.count} militants`,
				sub: view.activists.tierLabel
			};
		const id = chosen.id;
		if (chosen.kind === 'post') {
			const post = view.entourage.posts.find((entry) => entry.id === id);
			return {
				...base,
				icon: POST_ICONS[id] ?? UserRound,
				initials: post?.occupant ? initialsOf(post.occupant.name) : null,
				kicker: post?.salary ? `Poste · ${post.salary}` : 'Poste',
				title: post?.label ?? '',
				sub: post?.description ?? null
			};
		}
		if (chosen.kind === 'group' || chosen.kind === 'upgrade') {
			const upgrade =
				chosen.kind === 'upgrade' ? view.upgrades.find((entry) => entry.id === id) : null;
			const group = view.organisation.find((entry) => entry.upgradeId === id);
			return {
				...base,
				theme: 'var(--color-cat-party)',
				icon: Building,
				kicker: upgrade ? upgrade.family : 'Votre organisation',
				title: upgrade?.label ?? group?.label ?? '',
				sub: upgrade?.description ?? null
			};
		}
		const person = view.people.find((entry) => entry.id === id);
		return {
			...base,
			theme: person ? RING_THEME[ringOf(person.role)] : base.theme,
			icon: null,
			initials: person ? initialsOf(person.name) : null,
			kicker: person?.role ?? null,
			title: person?.name ?? '',
			sub: person
				? `${person.age} ans · ${person.status} · attitude ${person.attitude.toLocaleLowerCase('fr')}`
				: null
		};
	});
	const budget = $derived(
		view?.resources.find((resource) => resource.id === 'politicalBudgetCents') ?? null
	);
</script>

{#if view}
	{@const entourage = view.entourage}
	<div class="@container">
		<div class="tiles">
			<Tile id="team" title="Votre équipe" icon={UsersRound} summary={view.sections.team} wide bare>
				{#snippet aside()}
					<span class="flex items-center gap-2">
						<TierBadge label={entourage.attractiveness.label} color="var(--color-res-electoral)" />
						<button
							type="button"
							class="rc-btn rc-btn--ghost rc-btn--sm"
							data-testid="open-team-overview"
							onclick={() => open({ kind: 'team' })}
						>
							Recrutement et anciens<ChevronRight class="size-3.5" aria-hidden="true" />
						</button>
					</span>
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
									price={short(occupant.salary)}
									kicker={post.label}
									title={occupant.name}
								>
									{#snippet foot()}
										<TierBadge
											label={occupant.competence.label}
											color={TONE_COLOR[occupant.competence.tone]}
										/>
										<button
											type="button"
											class="rc-btn rc-btn--secondary rc-btn--sm ml-auto shrink-0"
											aria-label="Voir le poste : {post.label}"
											data-testid="open-post-{post.id}"
											onclick={() => open({ kind: 'post', id: post.id })}
										>
											Voir<ChevronRight class="size-3.5" aria-hidden="true" />
										</button>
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
										Poste vacant · {post.salary}
									{/if}
									{#snippet foot()}
										<button
											type="button"
											class="rc-btn rc-btn--secondary rc-btn--sm"
											aria-label="Recruter : {post.label}"
											data-testid="open-post-{post.id}"
											onclick={() => open({ kind: 'post', id: post.id })}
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
								slot
							>
								<span class="line-clamp-4">
									{closedPosts.length > 1
										? `${closedPosts.map((post) => post.label).join(', ')} : s’ouvrent avec l’influence et les mandats.`
										: `Poste fermé : ${closedPosts[0]!.lockedReason}`}
								</span>
								{#snippet foot()}
									<button
										type="button"
										class="rc-btn rc-btn--secondary rc-btn--sm"
										data-testid="open-closed-posts"
										onclick={() => open({ kind: 'team' })}
									>
										Conditions<ChevronRight class="size-3.5" aria-hidden="true" />
									</button>
								{/snippet}
							</InfoCard>
						</li>
					{/if}
				</ul>
			</Tile>

			<Tile
				id="organisation"
				title="Organisation et financement"
				icon={Building}
				summary={view.sections.organisation}
				wide
				bare
			>
				<ProcedureCards
					{session}
					groupId="political_finance"
					label="Organisation et financement"
					theme="var(--color-res-budget)"
					icon={PiggyBank}
				>
					{#snippet lead()}
						<li data-testid="activists-card">
							<InfoCard
								theme="var(--color-res-influence)"
								icon={Megaphone}
								price="{view.activists.count} / {view.activists.capacity}"
								mark={view.activists.tierLabel}
								kicker="Base militante"
								title="{view.activists.count} militant{view.activists.count > 1 ? 's' : ''}"
							>
								{view.activists.next
									? `Encore ${view.activists.next.missing} pour « ${view.activists.next.label} »`
									: 'Palier le plus haut'}
								{#snippet foot()}
									<button
										type="button"
										class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
										aria-label="Voir la base militante"
										data-testid="open-activists"
										onclick={() => open({ kind: 'activists' })}
									>
										Voir<ChevronRight class="size-3.5" aria-hidden="true" />
									</button>
								{/snippet}
							</InfoCard>
						</li>
						{#if budget}
							<li>
								<InfoCard
									theme="var(--color-res-budget)"
									icon={PiggyBank}
									kicker="Budget politique"
									title={budget.value}
								>
									{budget.forecast} prévu
									{#snippet foot()}
										<button
											type="button"
											class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
											aria-label="Voir le budget politique"
											data-testid="open-budget"
											onclick={() => open({ kind: 'budget' })}
										>
											Voir<ChevronRight class="size-3.5" aria-hidden="true" />
										</button>
									{/snippet}
								</InfoCard>
							</li>
						{/if}
						{#each view.organisation as group (group.upgradeId)}
							{@const count = group.owned + group.pending - group.releasesPlanned}
							<li data-testid="group-card-{group.upgradeId}">
								<InfoCard
									theme="var(--color-cat-party)"
									icon={Building}
									mark={group.suspended > 0
										? 'Suspendu'
										: group.pending > 0 && group.active === 0
											? 'Au prochain trimestre'
											: null}
									price={count > 1 ? `× ${count}` : null}
									kicker="Votre organisation"
									title={group.label}
								>
									{#snippet foot()}
										<button
											type="button"
											class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
											aria-label="Voir : {group.label}"
											data-testid="open-group-{group.upgradeId}"
											onclick={() => open({ kind: 'group', id: group.upgradeId })}
										>
											Voir<ChevronRight class="size-3.5" aria-hidden="true" />
										</button>
									{/snippet}
								</InfoCard>
							</li>
						{/each}
					{/snippet}
				</ProcedureCards>
				<h3 class="rc-rubric !mb-0">Développer l’organisation</h3>
				<ul class="rc-hand" aria-label="Développer l’organisation">
					{#each view.upgrades as upgrade (upgrade.id)}
						{@const planned = upgrade.planned > 0}
						<li data-testid="upgrade-card-{upgrade.id}">
							<InfoCard
								theme="var(--color-cat-party)"
								icon={Building}
								time={upgrade.timeCost > 0 ? upgrade.timeCost : null}
								price={upgrade.costs[0]?.replace(/^[^−-]*[−-]\s*/u, '') ?? null}
								mark={planned ? 'Achat prévu' : `${upgrade.owned} / ${upgrade.maxOwned}`}
								kicker={upgrade.family}
								title={upgrade.label}
								dim={!upgrade.addable && !planned && !upgrade.pocket}
							>
								{#snippet foot()}
									<button
										type="button"
										class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
										aria-label="Voir l’amélioration : {upgrade.label}"
										data-testid="open-upgrade-{upgrade.id}"
										onclick={() => open({ kind: 'upgrade', id: upgrade.id })}
									>
										Voir<ChevronRight class="size-3.5" aria-hidden="true" />
									</button>
								{/snippet}
							</InfoCard>
						</li>
					{/each}
				</ul>
			</Tile>

			<Tile
				id="relations"
				title="Relations"
				icon={Handshake}
				summary={view.sections.relations}
				wide
				bare
			>
				{#if view.people.length === 0}
					<p class="rc-panel text-sm text-muted">Personne de marquant pour l’instant.</p>
				{:else}
					<ul class="rc-hand">
						{#each people as person (person.id)}
							<li data-testid="person-card-{person.id}">
								<InfoCard
									theme={RING_THEME[ringOf(person.role)]}
									initials={initialsOf(person.name)}
									kicker={person.role}
									title={person.name}
									dim={!person.active}
								>
									{#snippet foot()}
										<span class="text-xs font-semibold {TONE_TEXT[person.attitudeTone]}">
											{person.attitude}
										</span>
										<button
											type="button"
											class="rc-btn rc-btn--secondary rc-btn--sm ml-auto shrink-0"
											aria-label="Voir : {person.name}"
											data-testid="open-person-{person.id}"
											onclick={() => open({ kind: 'person', id: person.id })}
										>
											Voir<ChevronRight class="size-3.5" aria-hidden="true" />
										</button>
									{/snippet}
								</InfoCard>
							</li>
						{/each}
					</ul>
				{/if}
			</Tile>
		</div>
	</div>

	<Sheet
		bind:this={sheet}
		theme={sheetLook.theme}
		icon={sheetLook.icon}
		initials={sheetLook.initials}
		kicker={sheetLook.kicker}
		title={sheetLook.title}
		sub={sheetLook.sub}
		testid="network-sheet"
		onclose={() => (chosen = null)}
	>
		{#if chosen?.kind === 'budget'}
			<div class="flex flex-col gap-2 text-sm" data-testid="budget-sheet">
				<p>
					Caisse de votre organisation, distincte de votre argent personnel : elle reçoit les
					cotisations des militants et ce que produit l’organisation, et paie ses charges, vos
					achats d’amélioration et les salaires que le crédit collaborateurs ne couvre pas.
				</p>
				<p class="text-xs text-muted">
					Les démarches de financement (dons, rallonges) sont dans la même rangée.
				</p>
			</div>
		{:else if chosen?.kind === 'team'}
			<EntouragePanel {session} overview />
		{:else if chosen?.kind === 'post'}
			<EntouragePanel {session} postId={chosen.id} />
		{:else if chosen?.kind === 'activists'}
			<Organisation {session} part="activists" />
		{:else if chosen?.kind === 'group'}
			<Organisation {session} part="group" id={chosen.id} />
		{:else if chosen?.kind === 'upgrade'}
			<Organisation {session} part="upgrade" id={chosen.id} />
		{:else if chosen?.kind === 'person'}
			<RelationsPanel {session} personId={chosen.id} />
		{/if}
		{#snippet foot()}
			<button type="button" class="rc-btn rc-btn--secondary ml-auto" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}
