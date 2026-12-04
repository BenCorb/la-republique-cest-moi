<script lang="ts">
	import {
		BookOpen,
		BriefcaseBusiness,
		CalendarDays,
		ClipboardList,
		Flag,
		HeartPulse,
		IdCard,
		Landmark,
		Map as MapIcon,
		MapPin,
		Network,
		OctagonExclamationPoint,
		TriangleExclamationPoint
	} from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { ArenaId, ChipSense } from '#lib/game/app/view-model.ts';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import BallotSheet from '#lib/components/career/BallotSheet.svelte';
	import SaveBanner from './SaveBanner.svelte';
	import HeaderStat from './HeaderStat.svelte';
	import PlanNotebook from './PlanNotebook.svelte';
	import PlanSheet from './PlanSheet.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import PressTicker from './PressTicker.svelte';
	import { quarterHeadlines } from './press-rotation.ts';
	import { TAB_LABELS, isArenaTab, type FixedTab, type GameTab } from './tabs.ts';
	import { screenTodos } from './screen-todo.ts';
	import TurnControls from './TurnControls.svelte';
	import { setOpen } from '#lib/components/tabs/sections.svelte.ts';

	/**
	 * Coque de partie (DESIGN.md §3 et §11) : en-tête avec date, âge, ressources et
	 * jauges ; onglets à gauche (D-02), dont les arènes ouvertes avec la carrière
	 * (B-30) ; en-tête d'écran puis contenu central
	 * défilant ; carnet du plan à droite (replié en bouton sous 1 100 px) ; barre du
	 * bas toujours visible, avec les alertes.
	 */
	interface Props {
		session: GameSession;
		tab: GameTab;
		onTab: (tab: GameTab) => void;
		children: Snippet;
	}

	let { session, tab, onTab, children }: Props = $props();
	const view = $derived(session.snapshot.view);
	/** Panneau « Modifier le plan » (P3-13) : superposé, sans changer d'onglet ni de défilement. */
	let planOpen = $state(false);
	let planSearch = $state(false);
	function openPlan(focusSearch: boolean): void {
		planSearch = focusSearch;
		planOpen = true;
	}
	/**
	 * Variations animées après le tour (piste UI 8) : tant que la note de cabinet est
	 * ouverte, les jauges de l'en-tête gardent leur valeur d'avant le tour ; à sa
	 * fermeture, elles glissent vers la nouvelle et chaque cellule affiche brièvement
	 * sa variation (`DeltaFlash`, sans animation sous prefers-reduced-motion).
	 */
	type Held = { popularity: number; health: number; stress: number };
	let flashes = $state<Readonly<Record<string, { text: string; sense: ChipSense }>>>({});
	let held = $state<Held | null>(null);
	let lastSeen: Held | null = null;
	let noteWasOpen = false;
	let flashTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const open = session.snapshot.note !== null;
		const current = view
			? {
					popularity: view.supports.popularity.value,
					health: view.health.value,
					stress: view.stress.value
				}
			: null;
		if (open && !noteWasOpen) held = lastSeen;
		if (!open) {
			if (noteWasOpen && view?.quarterNote) {
				const next: Record<string, { text: string; sense: ChipSense }> = {};
				for (const variation of view.quarterNote.variations)
					if (variation.change && variation.change !== '0')
						next[variation.identity] = { text: variation.change, sense: variation.sense };
				flashes = next;
				clearTimeout(flashTimer);
				flashTimer = setTimeout(() => (flashes = {}), 2600);
			}
			held = null;
			lastSeen = current;
		}
		noteWasOpen = open;
	});
	const heldGauge = <T extends { value: number }>(gauge: T, value: number | undefined): T =>
		value === undefined ? gauge : { ...gauge, value };

	/** Fil tournant de l'en-tête : titres du dernier trimestre publié (P3-13). */
	const headlines = $derived(quarterHeadlines(view?.press ?? []));

	/** Coque compacte sous 1 300 px (maquette `EcranTrimestre1100`). */
	let width = $state(1440);
	const compact = $derived(width < 1300);

	const ICONS: Readonly<Record<GameTab, typeof CalendarDays>> = {
		quarter: CalendarDays,
		commune: MapPin,
		party: IdCard,
		region: MapIcon,
		parliament: Landmark,
		government: BriefcaseBusiness,
		private: HeartPulse,
		network: Network,
		france: Flag,
		journal: BookOpen
	};
	const FIXED = ['private', 'network', 'france', 'journal'] as const satisfies readonly FixedTab[];
	/** Arènes ouvertes (B-30), dans l'ordre de la projection. */
	const arenas = $derived(view?.arenas ?? []);
	const current = $derived({ id: tab, icon: ICONS[tab] });

	/**
	 * Moment d'ouverture d'une arène (B-30) : un onglet d'arène apparu en cours de
	 * partie porte « Nouveau » jusqu'à sa première visite, qui affiche une fois le
	 * tampon « Nouvelle arène » et la raison de l'ouverture. État d'interface : les
	 * arènes déjà ouvertes au chargement ne sont pas nouvelles.
	 */
	let known: Set<ArenaId> | null = null;
	let fresh = $state<readonly ArenaId[]>([]);
	let welcome = $state<ArenaId | null>(null);
	$effect(() => {
		const ids = arenas.map((arena) => arena.id);
		if (known === null) {
			known = new Set(ids);
			return;
		}
		const added = ids.filter((id) => !known!.has(id));
		known = new Set(ids);
		const kept = fresh.filter((id) => ids.includes(id));
		if (added.length > 0 || kept.length !== fresh.length) fresh = [...kept, ...added];
	});
	$effect(() => {
		if (isArenaTab(tab) && fresh.includes(tab)) {
			welcome = tab;
			fresh = fresh.filter((id) => id !== tab);
		} else if (welcome !== null && welcome !== tab) welcome = null;
	});
	const welcomeReason = $derived(
		welcome ? (arenas.find((arena) => arena.id === welcome)?.reason ?? null) : null
	);

	/** « À faire ici » (audit B-21) : deux ou trois actions de l'onglet, chacune vers sa section. */
	const todos = $derived(view ? screenTodos(view, tab) : []);

	function goTo(section: string): void {
		document
			.getElementById(`section-${section}`)
			?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
</script>

{#snippet navItem(
	id: GameTab,
	badge: { label: string; level: 'danger' | 'warning' } | null,
	isNew: boolean
)}
	{@const Icon = ICONS[id]}
	{@const shown = badge ?? (isNew ? { label: 'Nouveau', level: 'new' as const } : null)}
	<button
		type="button"
		class="rc-nav__item {isNew ? 'rc-nav__item--fresh' : ''}"
		aria-current={tab === id ? 'page' : undefined}
		aria-describedby={shown ? `tab-badge-${id}` : undefined}
		data-testid="tab-{id}"
		onclick={() => onTab(id)}
	>
		<span class="rc-ico"><Icon class="size-[18px]" aria-hidden="true" /></span>
		{#if isArenaTab(id)}
			<!-- Arènes (B-30) : libellés longs, l'état passe sur une seconde ligne. -->
			<span class="flex min-w-0 flex-col">
				<span class="truncate">{TAB_LABELS[id]}</span>
				{#if shown}
					<span
						class="rc-nav__sub {shown.level === 'new' ? 'rc-nav__sub--new' : ''}"
						id="tab-badge-{id}"
						data-testid="tab-badge-{id}"
						aria-hidden="true"
					>
						{shown.level === 'new' ? 'Nouvelle arène' : `${shown.label} en cours`}
					</span>
				{/if}
			</span>
		{:else}
			<span class="min-w-0 truncate">{TAB_LABELS[id]}</span>
			{#if shown}
				<span
					class="rc-nav__badge"
					style:background={shown.level === 'danger'
						? 'var(--color-danger)'
						: 'var(--color-warning)'}
					id="tab-badge-{id}"
					data-testid="tab-badge-{id}"
					aria-hidden="true"
				>
					{shown.label}
				</span>
			{/if}
		{/if}
	</button>
{/snippet}

<a
	href="#contenu"
	class="sr-only z-20 rounded bg-primary px-4 py-2 text-surface focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
>
	Aller au contenu principal
</a>

<svelte:window bind:innerWidth={width} />

{#if view}
	<!--
		Coque à la hauteur exacte de la fenêtre (redesign B-21) : seules les colonnes
		défilent. Les zones défilantes sont « relative » pour contenir les éléments
		absolus (textes « sr-only » des pastilles), qui sinon allongent le document.
	-->
	<div
		class="relative grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] overflow-hidden {compact
			? 'rc-compact'
			: ''}"
	>
		<header class="border-b border-line bg-surface">
			<div class="rc-tricolor" aria-hidden="true"></div>
			<!--
				Bande d'identité (playtest 0.3.0) : marque alignée sur la navigation, puis le
				personnage sur deux lignes (nom ; fonction, commune une seule fois, étiquette
				à la couleur du parti), et le fil de presse qui prend la place rendue.
			-->
			<div class="flex h-12 items-center gap-4 px-4 text-[13px] text-muted">
				<p
					class="w-[168px] shrink-0 font-display text-xs tracking-[0.03em] whitespace-nowrap text-ink uppercase"
				>
					La République, c’est moi !
				</p>
				<div class="flex min-w-0 shrink flex-col leading-tight" data-testid="header-identity">
					<b class="truncate text-sm text-ink" data-testid="header-name">{view.profile.name}</b>
					<span class="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
						<span class="truncate" data-testid="header-function">
							<span class="sr-only">Fonction : </span>{view.career.headline.label}
						</span>
						{#if view.career.headline.more > 0}
							<Tip
								text={view.career.mandates.map((mandate) => mandate.label).join(' · ')}
								mark="none"
								class="shrink-0 rounded-sm bg-sidebar px-1 text-[11px] font-bold text-ink tabular-nums"
								testid="header-more-mandates"
							>
								+{view.career.headline.more}
								<span class="sr-only">autres mandats</span>
							</Tip>
						{/if}
						<span aria-hidden="true">·</span>
						{#if arenas.some((arena) => arena.id === 'commune')}
							<button
								type="button"
								class="shrink-0 underline decoration-line underline-offset-2 hover:text-ink"
								data-testid="header-territory"
								onclick={() => onTab('commune')}
							>
								{`${view.territory.town} (${view.territory.departmentCode})`}
								<span class="sr-only">
									, {view.territory.department}, {view.territory.region} — ouvrir Ma commune
								</span>
							</button>
						{:else}
							<span class="shrink-0" data-testid="header-territory">
								{`${view.territory.town} (${view.territory.departmentCode})`}
								<span class="sr-only">, {view.territory.department}, {view.territory.region}</span>
							</span>
						{/if}
						<span
							class="inline-flex shrink-0 items-center gap-1 font-bold text-ink"
							data-testid="header-party"
						>
							<span
								class="size-2.5 rounded-[2px]"
								style:background={view.world.partyColor ?? 'var(--color-muted)'}
								aria-hidden="true"
							></span>
							{view.world.partyAcronym ?? 'Sans étiquette'}
						</span>
					</span>
				</div>
				<PressTicker
					items={headlines}
					onOpen={() => {
						setOpen('press', true);
						onTab('france');
					}}
				/>
			</div>
			<!-- Bande des indicateurs : date dans la colonne de la navigation, puis six cellules égales. -->
			<div class="grid grid-cols-[var(--size-nav-w)_minmax(0,1fr)] border-t border-line">
				<div class="flex flex-col justify-center gap-0.5 bg-sidebar px-4 py-3">
					<p data-testid="game-date">
						<span class="rc-label block text-muted">{view.dateLabel}</span><span class="sr-only">
							&nbsp;·&nbsp;
						</span><span class="block font-display text-2xl leading-7 font-bold">
							{view.age} ans
						</span>
					</p>
					{#if view.quarterNote && view.phase !== 'ended'}
						<button
							type="button"
							class="self-start text-xs text-primary underline"
							data-testid="reopen-note"
							onclick={() => session.controller.openQuarterNote()}
						>
							Note du {view.quarterNote.endedLabel}
						</button>
					{/if}
				</div>
				<dl
					class="grid grid-cols-6 bg-surface max-[1100px]:grid-cols-3"
					aria-label="Ressources et jauges"
				>
					{#each view.resources as resource (resource.id)}
						<HeaderStat
							identity={resource.id}
							label={resource.name}
							value={resource.shortValue}
							fullValue={resource.value}
							forecast={{
								text: resource.shortForecast,
								fullText: resource.forecast,
								trend: resource.trend,
								unread: resource.forecastUnread
							}}
							flash={flashes[resource.id] ?? null}
							testId="resource-{resource.id}"
						/>
					{/each}
					<HeaderStat
						identity="popularity"
						label="Popularité"
						value={String(held?.popularity ?? view.supports.popularity.value)}
						gauge={heldGauge(view.supports.popularity, held?.popularity)}
						flash={flashes['popularity'] ?? null}
					/>
					<HeaderStat
						identity="player.health"
						label="Santé"
						value={String(held?.health ?? view.health.value)}
						gauge={heldGauge(view.health, held?.health)}
						flash={flashes['player.health'] ?? null}
					/>
					<HeaderStat
						identity="player.stress"
						label="Stress"
						value={String(held?.stress ?? view.stress.value)}
						gauge={heldGauge(view.stress, held?.stress)}
						flash={flashes['player.stress'] ?? null}
						gaugeForecast={view.phase === 'planning' ? view.plan.stressAfter.value : null}
					/>
				</dl>
			</div>
		</header>

		<div
			class="grid min-h-0 grid-cols-[var(--size-nav-w)_minmax(0,1fr)] {view.phase === 'ended'
				? ''
				: 'min-[1100px]:grid-cols-[var(--size-nav-w)_minmax(0,1fr)_var(--size-notebook-w)]'}"
		>
			<nav
				aria-label="Écrans de la partie"
				class="rc-nav relative min-h-0 !w-auto content-start overflow-y-auto"
			>
				{@render navItem('quarter', null, false)}
				{#if arenas.length > 0}
					<p class="rc-nav__group" id="nav-arenas">Vos arènes</p>
					<div class="contents" role="group" aria-labelledby="nav-arenas">
						{#each arenas as arena (arena.id)}
							{@render navItem(arena.id, arena.badge, fresh.includes(arena.id))}
						{/each}
					</div>
				{/if}
				<p class="rc-nav__group" aria-hidden="true"></p>
				{#each FIXED as id (id)}
					{@render navItem(id, id === 'journal' ? null : view.tabBadges[id], false)}
				{/each}
			</nav>

			<main
				id="contenu"
				tabindex="-1"
				class="relative min-h-0 overflow-y-auto px-6 py-6 focus:outline-none max-[1300px]:px-5"
			>
				<div class="mx-auto flex w-full max-w-[var(--size-content-max)] flex-col gap-5">
					<!-- En-tête d'écran (B-21) : titre de l'onglet et « À faire ici ». -->
					<header class="rc-screenhead">
						<h1 class="rc-screenhead__title" data-testid="screen-title">
							<current.icon class="size-[26px]" aria-hidden="true" />
							{TAB_LABELS[tab]}
						</h1>
						{#if welcome === tab && welcomeReason}
							<p class="rc-arena-welcome" data-testid="arena-welcome">
								<Stamp label="Nouvelle arène" tone="institution" land />
								<span>{welcomeReason}</span>
							</p>
						{/if}
						{#if todos.length > 0}
							<div
								class="rc-todo h-auto min-h-9 min-w-0 flex-wrap py-1 !pr-1.5"
								role="group"
								aria-label="À faire ici"
								data-testid="screen-todo"
							>
								<TriangleExclamationPoint class="size-4 shrink-0 text-warning" aria-hidden="true" />
								<span>À faire ici :</span>
								{#each todos as item (item.label)}
									{#if item.section}
										{@const section = item.section}
										<button
											type="button"
											class="rc-todo__go {item.level === 'danger' ? '!bg-danger' : ''}"
											onclick={() => goTo(section)}
										>
											{item.label}
										</button>
									{:else}
										<b class="pr-1.5 {item.level === 'danger' ? 'text-danger' : ''}">
											{item.label}
										</b>
									{/if}
								{/each}
							</div>
						{/if}
					</header>
					<SaveBanner {session} />
					{@render children()}
				</div>
			</main>

			<!-- Carrière terminée : plus de plan à préparer, le bilan prend la place du carnet. -->
			{#if view.phase !== 'ended'}
				<aside
					class="relative hidden min-h-0 overflow-y-auto border-l border-line bg-sidebar p-4 min-[1100px]:block"
					aria-label="Plan du trimestre"
				>
					<PlanNotebook {session} onEdit={openPlan} />
				</aside>
			{/if}
		</div>

		<div>
			<!-- Sous 1 100 px, la colonne du carnet disparaît : le plan reste à un clic (P3-13). -->
			<div
				class="border-t border-line bg-surface px-4 py-2 min-[1100px]:hidden"
				class:hidden={view.phase === 'ended'}
			>
				<button
					type="button"
					class="btn-secondary w-full justify-between"
					data-testid="plan-compact"
					onclick={() => openPlan(false)}
				>
					<span class="flex items-center gap-2">
						<ClipboardList class="size-4" aria-hidden="true" />
						Plan · {view.plan.steps.length} activité{view.plan.steps.length > 1 ? 's' : ''} · {view
							.plan.timeUsed}/{view.plan.timeAvailable}
					</span>
					{#if !view.plan.valid}
						<span class="flex items-center gap-1 text-danger">
							<OctagonExclamationPoint class="size-4" aria-hidden="true" /> À corriger
						</span>
					{:else if view.plan.adjustments.length > 0}
						<span class="text-xs text-warning">Plan ajusté</span>
					{/if}
				</button>
			</div>
			<TurnControls {session} {onTab} alerts={view.alerts} />
		</div>
		<BallotSheet {session} />
		<PlanSheet
			{session}
			open={planOpen}
			focusSearch={planSearch}
			onClose={() => (planOpen = false)}
		/>
	</div>
{/if}
