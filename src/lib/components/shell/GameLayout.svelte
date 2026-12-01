<script lang="ts">
	import {
		BookOpen,
		CalendarDays,
		ClipboardList,
		Flag,
		HeartPulse,
		MapPin,
		Network,
		OctagonExclamationPoint,
		TriangleExclamationPoint,
		Vote
	} from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { ChipSense } from '#lib/game/app/view-model.ts';
	import SaveBanner from './SaveBanner.svelte';
	import HeaderStat from './HeaderStat.svelte';
	import PlanNotebook from './PlanNotebook.svelte';
	import PlanSheet from './PlanSheet.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import PressTicker from './PressTicker.svelte';
	import { quarterHeadlines } from './press-rotation.ts';
	import { TAB_LABELS, type GameTab } from './tabs.ts';
	import { screenTodos } from './screen-todo.ts';
	import TurnControls from './TurnControls.svelte';
	import { setOpen } from '#lib/components/tabs/sections.svelte.ts';

	/**
	 * Coque de partie (DESIGN.md §3 et §11) : en-tête avec date, âge, ressources et
	 * jauges ; six onglets à gauche (D-02) ; en-tête d'écran puis contenu central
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

	/** Initiales du médaillon d'identité. */
	function initials(name: string): string {
		return name
			.split(/[\s-]+/u)
			.filter((part) => part.length > 0)
			.slice(0, 2)
			.map((part) => part[0]!.toUpperCase())
			.join('');
	}

	const tabs: { id: GameTab; icon: typeof CalendarDays }[] = [
		{ id: 'quarter', icon: CalendarDays },
		{ id: 'politics', icon: Vote },
		{ id: 'private', icon: HeartPulse },
		{ id: 'network', icon: Network },
		{ id: 'france', icon: Flag },
		{ id: 'journal', icon: BookOpen }
	];
	const current = $derived(tabs.find((item) => item.id === tab) ?? tabs[0]!);

	/** « À faire ici » (audit B-21) : deux ou trois actions de l'onglet, chacune vers sa section. */
	const todos = $derived(view ? screenTodos(view, tab) : []);

	function goTo(section: string): void {
		document
			.getElementById(`section-${section}`)
			?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
</script>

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
			<!-- Bande d'identité : marque alignée sur la navigation, puis le personnage. -->
			<div class="flex h-9 items-center gap-4 px-4 text-[13px] text-muted">
				<p
					class="w-[168px] shrink-0 font-display text-xs tracking-[0.03em] whitespace-nowrap text-ink uppercase"
				>
					La République, c’est moi !
				</p>
				<span class="rc-medal rc-medal--sm" style:--theme="var(--color-ink)" aria-hidden="true">
					{initials(view.profile.name)}
				</span>
				<b class="shrink-0 whitespace-nowrap text-ink" data-testid="header-name">
					{view.profile.name}
				</b>
				<span class="shrink-0 whitespace-nowrap">
					<span data-testid="header-function">
						<span class="sr-only">Fonction : </span>{view.career.mainFunction}
					</span>
					·
					<span data-testid="header-party">
						{view.world.partyAcronym ? `étiquette ${view.world.partyAcronym}` : 'sans étiquette'}
					</span>
				</span>
				<Tip
					text="{view.territory.town} ({view.territory.department}, {view.territory.region}) · {view
						.territory.description}"
					class="shrink-0 gap-1 whitespace-nowrap"
					testid="header-territory"
				>
					<MapPin class="size-3.5" aria-hidden="true" />
					<span class="sr-only">Origine</span>
					{`${view.territory.town} (${view.territory.department})`}
					<span class="sr-only">{view.territory.region}</span>
				</Tip>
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
				{#each tabs as item (item.id)}
					{@const badge =
						item.id !== 'quarter' && item.id !== 'journal' ? view.tabBadges[item.id] : null}
					<button
						type="button"
						class="rc-nav__item"
						aria-current={tab === item.id ? 'page' : undefined}
						aria-describedby={badge ? `tab-badge-${item.id}` : undefined}
						onclick={() => onTab(item.id)}
					>
						<span class="rc-ico"><item.icon class="size-[18px]" aria-hidden="true" /></span>
						<span class="shrink-0 whitespace-nowrap">{TAB_LABELS[item.id]}</span>
						{#if badge}
							<span
								class="rc-nav__badge"
								style:background={badge.level === 'danger'
									? 'var(--color-danger)'
									: 'var(--color-warning)'}
								id="tab-badge-{item.id}"
								data-testid="tab-badge-{item.id}"
								aria-hidden="true"
							>
								{badge.label}
							</span>
						{/if}
					</button>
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
		<PlanSheet
			{session}
			open={planOpen}
			focusSearch={planSearch}
			onClose={() => (planOpen = false)}
		/>
	</div>
{/if}
