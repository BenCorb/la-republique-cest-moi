<script lang="ts">
	import {
		CalendarDays,
		ChevronDown,
		ChevronRight,
		CircleCheck,
		Hourglass,
		Lock,
		Minus,
		Plus,
		X
	} from '@lucide/svelte';
	import AgendaCard from './AgendaCard.svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import TimeChip from '#lib/components/common/TimeChip.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import { themeIdentity, type Identity } from '#lib/components/common/identity.ts';
	import { SvelteMap } from 'svelte/reactivity';
	import type {
		ActionFormatView,
		AgendaCardView,
		CatalogItemView
	} from '#lib/game/app/view-model.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Agenda en cartes (B-11, D-02 ; DESIGN.md §4.3) : sept thèmes au plus, cinq
	 * cartes par thème au gabarit unique (bandeau de famille, type, icône, nombre
	 * de formats, titre, Temps / Coût / Effet), emplacements libres visibles, puis
	 * le panneau de détail de la carte choisie (description, format, pastilles,
	 * ajout). Les cartes « toujours là » et de contexte hors de portée restent
	 * listées à la demande, avec leur motif. Tout passe par le contrôleur.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
	const plan = $derived(session.snapshot.plan);
	const themes = $derived(view?.agenda.themes ?? []);

	let chosenTheme = $state<string | null>(null);
	let chosenCard = $state<string | null>(null);
	let showOutOfReach = $state(false);
	/** Format choisi par carte (famille à l'échelle) ; modeste par défaut. */
	const formatChoice = new SvelteMap<string, number>();

	const theme = $derived(themes.find((entry) => entry.id === chosenTheme) ?? themes[0] ?? null);
	/** Carte de la vue agrandie, cherchée dans tous les thèmes (la liste les montre tous). */
	const cardTheme = $derived(
		themes.find((entry) => entry.cards.some((item) => item.id === chosenCard)) ?? null
	);
	const card = $derived(cardTheme?.cards.find((entry) => entry.id === chosenCard) ?? null);
	const sheetIdentity = $derived(themeIdentity(cardTheme?.id));

	const hiddenCount = $derived(
		view?.agenda.outOfReach.reduce((total, group) => total + group.outOfReach.length, 0) ?? 0
	);

	let sheet: HTMLDialogElement | undefined = $state();
	/** Format survolé dans la fiche : la grande carte en reflète le temps et le coût. */
	let hoverFormat = $state<string | null>(null);

	/** Ouvre la vue agrandie d'une carte (dialogue natif : Échap ferme, focus géré). */
	function openCard(id: string): void {
		chosenCard = id;
		if (sheet && !sheet.open) sheet.showModal();
	}

	/** Main du trimestre : cartes tirées (rotation, opportunités). */
	function isHand(entry: AgendaCardView): boolean {
		return entry.kind === 'rotation' || entry.kind === 'opportunity';
	}

	/**
	 * Classiques par groupe : au thème Mandat, un groupe par mandat ou portefeuille
	 * détenu (dans l'ordre d'apparition) ; ailleurs, un seul groupe sans titre.
	 */
	function classicGroups(
		themeId: string,
		entries: readonly AgendaCardView[]
	): { label: string | null; entries: AgendaCardView[] }[] {
		if (themeId !== 'mandate') return [{ label: null, entries: [...entries] }];
		const groups: { label: string | null; entries: AgendaCardView[] }[] = [];
		for (const entry of entries) {
			const label = entry.group ?? 'Autres actions';
			const found = groups.find((group) => group.label === label);
			if (found) found.entries.push(entry);
			else groups.push({ label, entries: [entry] });
		}
		return groups;
	}

	function selectTheme(id: string): void {
		chosenTheme = id;
		chosenCard = null;
	}

	function formatOf(entry: AgendaCardView): ActionFormatView | null {
		const formats = entry.item.formats;
		if (!formats || formats.length === 0) return null;
		return formats[formatChoice.get(entry.id) ?? 0] ?? formats[0]!;
	}

	/** Temps, coûts et effets du format choisi, sinon de l'action. */
	function face(entry: AgendaCardView) {
		const format = formatOf(entry);
		return format
			? { timeCost: format.timeCost, costs: format.costChips, effects: format.effectChips }
			: {
					timeCost: entry.item.timeCost,
					costs: entry.item.costChips,
					effects: entry.item.effectChips
				};
	}

	/**
	 * Retire la dernière occurrence de l'action dans le plan ; pour une famille à
	 * l'échelle (P3-23), celle de l'un quelconque de ses formats.
	 */
	function removeOne(action: CatalogItemView): void {
		const ids = new Set(action.formats?.map((format) => format.id) ?? [action.id]);
		const index = plan.findLastIndex((step) => step.kind === 'action' && ids.has(step.id));
		if (index >= 0) session.controller.removeStep(index);
	}
</script>

{#snippet outRow(action: CatalogItemView)}
	<li
		class="flex flex-col gap-0.5 border-t border-line px-3 py-2 first:border-t-0"
		data-testid="action-{action.id}"
	>
		<span class="flex flex-wrap items-center gap-x-2 gap-y-1">
			<span class="text-sm font-semibold text-muted">{action.label}</span>
			<TimeChip points={action.timeCost} />
			{#each action.costChips as chip, index (index)}
				<EffectChip {chip} />
			{/each}
		</span>
		{#if action.reason}
			<span class="flex items-center gap-1 text-xs text-warning">
				<Lock class="size-3 shrink-0" aria-hidden="true" />
				{action.reason}
			</span>
		{/if}
	</li>
{/snippet}

{#if view}
	<section aria-labelledby="agenda-title" class="@container flex min-w-0 flex-col gap-3">
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<h2 id="agenda-title" class="section-title flex items-center gap-2">
				<CalendarDays class="size-5" aria-hidden="true" /> Agenda
			</h2>
			<span class="text-xs text-muted">
				Habituelles toujours là · 3 cartes tirées chaque trimestre
			</span>
		</div>

		{#if themes.length === 0}
			<p class="rounded-md border border-line bg-surface px-3 py-2 text-sm text-muted">
				Aucune action à l’agenda ce trimestre.
			</p>
		{:else}
			<div
				class="grid grid-cols-4 gap-2 @2xl:grid-cols-7"
				role="group"
				aria-label="Thèmes de l’agenda"
			>
				{#each themes as entry (entry.id)}
					{@const identity = themeIdentity(entry.id)}
					{@const pressed = theme?.id === entry.id}
					<button
						type="button"
						class="flex flex-col items-center gap-1.5 rounded-lg bg-surface px-1 py-2 text-center text-xs leading-tight text-ink {pressed
							? 'border-2 border-primary bg-sidebar'
							: 'border border-line hover:border-muted'}"
						aria-pressed={pressed}
						data-testid="theme-{entry.id}"
						onclick={() => selectTheme(entry.id)}
					>
						<span
							class="grid size-8 place-items-center rounded-md text-surface"
							style:background={identity.color}
							aria-hidden="true"
						>
							<identity.icon class="size-4.5" />
						</span>
						{entry.label}
						<!-- Ligne réservée même vide : ajouter au plan ne décale pas la page (ancrage du défilement). -->
						<span class="min-h-[1lh] text-[11px] text-muted">
							{entry.planned > 0 ? `${entry.planned} au plan` : ''}
						</span>
					</button>
				{/each}
			</div>
		{/if}

		{#snippet agendaItem(entry: AgendaCardView, identity: Identity, layout: 'card' | 'row')}
			{@const shown = face(entry)}
			{@const format = formatOf(entry)}
			<li>
				<AgendaCard
					{layout}
					{entry}
					theme={identity}
					timeCost={shown.timeCost}
					costs={shown.costs}
					effects={shown.effects}
					direct={!entry.item.targets && (entry.item.formats?.length ?? 0) <= 1}
					addable={format ? format.addable : entry.item.addable}
					addLabel={format ? format.label : entry.item.label}
					reason={format ? format.reason : entry.item.reason}
					onOpen={() => openCard(entry.id)}
					onAdd={() => session.controller.addStep({ kind: 'action', id: format?.id ?? entry.id })}
				/>
			</li>
		{/snippet}

		{#if theme}
			{@const identity = themeIdentity(theme.id)}
			{@const hand = theme.cards.filter((entry) => isHand(entry))}
			{@const classics = theme.cards.filter((entry) => !isHand(entry))}
			{@const groups = classicGroups(theme.id, classics)}
			<div class="flex flex-col gap-4" data-testid="cards-{theme.id}">
				{#if hand.length > 0}
					<section aria-labelledby="agenda-hand-title" class="flex flex-col gap-2">
						<h3 id="agenda-hand-title" class="agenda-subtitle">
							Ce trimestre
							<span class="font-normal tracking-normal normal-case">
								· cartes tirées, renouvelées au prochain trimestre
							</span>
						</h3>
						<ul
							class="grid grid-cols-[repeat(auto-fill,11rem)] gap-3 pt-1"
							aria-label="Cartes du trimestre, thème {theme.label}"
						>
							{#each hand as entry (entry.id)}
								{@render agendaItem(entry, identity, 'card')}
							{/each}
						</ul>
					</section>
				{/if}
				{#if classics.length > 0}
					<section aria-labelledby="agenda-classics-title" class="flex flex-col gap-2">
						<h3 id="agenda-classics-title" class="agenda-subtitle">Habituelles</h3>
						{#each groups as group, index (group.label ?? '')}
							{#if group.label}
								<details
									class="group/details flex flex-col"
									open={groups.length === 1 || index === 0}
								>
									<summary
										class="flex cursor-pointer list-none items-center gap-1.5 py-1 text-sm font-semibold text-primary"
									>
										<ChevronRight
											class="size-4 transition-transform group-open/details:rotate-90"
											aria-hidden="true"
										/>
										{group.label}
										<span class="text-xs font-normal text-muted">· {group.entries.length}</span>
									</summary>
									<ul
										class="mt-1 grid grid-cols-[repeat(auto-fill,minmax(24rem,1fr))] gap-1.5"
										aria-label={group.label}
									>
										{#each group.entries as entry (entry.id)}
											{@render agendaItem(entry, identity, 'row')}
										{/each}
									</ul>
								</details>
							{:else}
								<ul
									class="grid grid-cols-[repeat(auto-fill,minmax(24rem,1fr))] gap-1.5"
									aria-label="Actions habituelles, thème {theme.label}"
								>
									{#each group.entries as entry (entry.id)}
										{@render agendaItem(entry, identity, 'row')}
									{/each}
								</ul>
							{/if}
						{/each}
					</section>
				{/if}
			</div>
		{/if}

		{#if themes.length > 0}
			<!-- Vue agrandie (pistes UI 5 et 6) : la carte retournée, en surimpression. -->
			<dialog
				bind:this={sheet}
				class="card-sheet m-auto max-h-[90dvh] w-[min(46rem,94vw)] overflow-hidden rounded-2xl border-0 bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/55"
				aria-labelledby="card-sheet-title"
				onclose={() => (chosenCard = null)}
				onclick={(event) => {
					if (event.target === sheet) sheet?.close();
				}}
			>
				{#if card}
					{@const Icon = actionIcon(card.icon)}
					{@const format = formatOf(card)}
					{@const formats =
						card.item.formats && card.item.formats.length > 1 ? card.item.formats : null}
					{@const lit = formats?.find((option) => option.id === hoverFormat) ?? format}
					{@const shown = lit
						? { timeCost: lit.timeCost, costs: lit.costChips, effects: lit.effectChips }
						: face(card)}
					{@const reason = format ? format.reason : card.item.reason}
					{@const money = shown.costs[0] ?? null}
					{@const reading = [
						card.item.fieldBonus,
						card.item.originBonus,
						card.item.familyNote,
						card.item.forecastNote
					].filter((line) => !!line)}
					<div
						class="grid max-h-[90dvh] grid-cols-1 sm:grid-cols-[14rem_1fr]"
						data-testid="card-detail"
					>
						<!-- La carte en grand : même gabarit que la carte repliée, suit le format survolé. -->
						<div class="flex flex-col sm:min-h-[22rem]" aria-hidden="true">
							<div
								class="relative grid flex-1 place-items-center p-5 text-surface"
								style:background={sheetIdentity.color}
							>
								<Icon class="size-20" strokeWidth={1.4} />
								<span
									class="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-surface py-1 pr-3 pl-2 text-res-time shadow"
								>
									<Hourglass class="size-5" strokeWidth={2.25} />
									<span class="font-display text-xl leading-none font-bold tabular-nums">
										{shown.timeCost}
									</span>
								</span>
								{#if money}
									<span
										class="absolute top-3.5 right-3 flex items-center gap-0.5 rounded-full bg-surface px-2 py-0.5 text-xs font-bold whitespace-nowrap text-danger tabular-nums shadow"
									>
										{money.value.replace(/^[−-]\s?/u, '')}
									</span>
								{/if}
								<span
									class="absolute bottom-3 left-0 w-full text-center text-[11px] tracking-wider uppercase opacity-90"
								>
									{card.kindLabel}{lit && formats ? ` · ${lit.format}` : ''}
								</span>
							</div>
						</div>

						<div class="flex min-h-0 min-w-0 flex-col">
							<div class="flex min-h-0 flex-col gap-4 overflow-y-auto p-5">
								<header class="flex items-start justify-between gap-2">
									<div>
										<h3
											id="card-sheet-title"
											class="font-display text-2xl leading-tight font-bold text-primary"
										>
											{card.item.label}
										</h3>
										<p class="mt-0.5 text-xs text-muted">
											{card.contextNote ? `${card.contextNote}. ` : ''}{card.lifespan}
										</p>
									</div>
									<button
										type="button"
										class="rounded p-1 text-muted hover:text-ink"
										aria-label="Fermer"
										onclick={() => sheet?.close()}
									>
										<X class="size-5" aria-hidden="true" />
									</button>
								</header>

								<p class="text-sm leading-relaxed text-ink italic">{card.item.description}</p>

								<section aria-labelledby="sheet-effects-title" class="flex flex-col gap-2">
									<h4 id="sheet-effects-title" class="sheet-title">
										{formats ? 'Formats' : 'Ce que ça fait'}
									</h4>
									{#if formats}
										<!-- Une ligne par format : nom, temps, coût, effets, ajout. -->
										<ul class="flex flex-col divide-y divide-line" aria-label="Formats">
											{#each formats as option, index (option.id)}
												<li
													class="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2 {option.addable
														? ''
														: 'opacity-70'}"
													data-testid="format-{option.id}"
													onmouseenter={() => (hoverFormat = option.id)}
													onmouseleave={() => (hoverFormat = null)}
													onfocusin={() => {
														hoverFormat = option.id;
														formatChoice.set(card.id, index);
													}}
												>
													<span class="w-20 shrink-0 font-semibold">{option.format}</span>
													<span
														class="flex items-center gap-0.5 text-sm font-semibold text-res-time tabular-nums"
													>
														<Hourglass class="size-3.5" aria-hidden="true" />{option.timeCost}
														<span class="sr-only">points de temps</span>
													</span>
													<span class="flex min-w-0 flex-1 flex-wrap gap-1">
														{#each option.costChips as chip, i (i)}
															<EffectChip {chip} />
														{/each}
														{#each option.effectChips as chip, i (i)}
															<EffectChip {chip} />
														{/each}
													</span>
													<span class="ml-auto flex items-center gap-2">
														{#if option.planned > 0}
															<span class="text-xs font-bold text-positive">×{option.planned}</span>
														{/if}
														<button
															type="button"
															class="btn-primary btn-small"
															disabled={!option.addable}
															title={option.reason ?? undefined}
															aria-label="Ajouter « {option.label} » au plan"
															onclick={() =>
																session.controller.addStep({ kind: 'action', id: option.id })}
														>
															<Plus class="size-3.5" aria-hidden="true" /> Ajouter
														</button>
													</span>
													{#if !option.addable && option.reason}
														<span class="flex w-full items-center gap-1 text-xs text-warning">
															<Lock class="size-3 shrink-0" aria-hidden="true" />
															{option.reason}
															{#if option.pocket}
																{@const pocket = option.pocket}
																<button
																	type="button"
																	class="btn-secondary btn-small ml-2"
																	title={pocket.warning}
																	onclick={() => session.controller.addStep(pocket.step)}
																>
																	{pocket.label}
																</button>
															{/if}
														</span>
													{/if}
												</li>
											{/each}
										</ul>
									{:else}
										<dl class="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1.5 text-sm">
											{#if shown.costs.length > 0}
												<dt class="pt-0.5 text-xs text-muted">Coûte</dt>
												<dd class="flex flex-wrap gap-1">
													{#each shown.costs as chip, index (index)}
														<EffectChip {chip} />
													{/each}
												</dd>
											{/if}
											<dt class="pt-0.5 text-xs text-muted">Rapporte</dt>
											<dd class="flex flex-wrap gap-1">
												{#each shown.effects as chip, index (index)}
													<EffectChip {chip} />
												{:else}
													<span class="text-xs text-muted">rien de mesurable</span>
												{/each}
											</dd>
										</dl>
									{/if}
									{#if card.item.targets}
										<ul
											class="flex flex-col divide-y divide-line"
											aria-label="Cibles de « {card.item.label} »"
										>
											{#each card.item.targets as target (target.target)}
												<li class="flex flex-wrap items-center gap-2 py-2">
													<span class="min-w-0 flex-1">
														<span
															class="text-sm font-semibold {target.addable ? '' : 'text-muted'}"
														>
															{target.label}
														</span>
														{#if target.detail}
															<span class="text-xs text-muted"> · {target.detail}</span>
														{/if}
														{#if target.reason && !target.planned}
															<span class="block text-xs text-warning">{target.reason}</span>
														{/if}
													</span>
													{#if target.planned}
														<span
															class="flex items-center gap-1 text-xs font-semibold text-positive"
														>
															<CircleCheck class="size-3.5" aria-hidden="true" /> Au programme
														</span>
													{:else}
														<button
															type="button"
															class="btn-primary btn-small"
															disabled={!target.addable}
															aria-label="Ajouter « {card.item.label} » : {target.label}"
															onclick={() =>
																session.controller.addStep({
																	kind: 'action',
																	id: card.id,
																	target: target.target
																})}
														>
															<Plus class="size-3.5" aria-hidden="true" /> Ajouter
														</button>
													{/if}
												</li>
											{/each}
										</ul>
									{/if}
								</section>

								{#if reading.length > 0}
									<section aria-labelledby="sheet-reading-title" class="flex flex-col gap-1">
										<h4 id="sheet-reading-title" class="sheet-title">Lecture de l’entourage</h4>
										{#if card.item.fieldBonus}
											<p class="text-xs text-primary" data-testid="field-bonus-{card.id}">
												{card.item.fieldBonus}
											</p>
										{/if}
										{#if card.item.originBonus}
											<p class="text-xs text-primary" data-testid="origin-bonus-{card.id}">
												{card.item.originBonus}
											</p>
										{/if}
										{#if card.item.familyNote}
											<p class="text-xs text-muted">{card.item.familyNote}</p>
										{/if}
										{#if card.item.forecastNote}
											<p class="text-xs text-muted" data-testid="forecast-note-{card.id}">
												{card.item.forecastNote}
											</p>
										{/if}
									</section>
								{/if}

								{#if card.item.lastTime}
									{@const last = card.item.lastTime}
									<section
										aria-labelledby="sheet-last-title"
										class="flex flex-col gap-1"
										data-testid="last-time-{card.id}"
									>
										<h4 id="sheet-last-title" class="sheet-title">
											La dernière fois · {last.turn}{last.label !== card.item.label
												? ` · ${last.label}`
												: ''}
										</h4>
										<div class="flex flex-wrap gap-1">
											{#each last.chips as chip, index (index)}
												<EffectChip {chip} />
											{:else}
												<span class="text-xs text-muted">Sans effet notable.</span>
											{/each}
										</div>
									</section>
								{/if}
							</div>

							<!-- Pied : ajout principal (action simple) et retrait, toujours visibles. -->
							{#if (!formats && !card.item.targets) || card.item.planned > 0}
								<footer
									class="flex flex-wrap items-center gap-2 border-t border-line bg-canvas px-5 py-3"
								>
									{#if card.item.planned > 0}
										<span class="flex items-center gap-1.5 text-sm font-semibold text-positive">
											<CircleCheck class="size-4" aria-hidden="true" />
											Au programme ×{card.item.planned}
										</span>
										<button
											type="button"
											class="btn-secondary btn-small"
											aria-label="Retirer une occurrence de « {card.item.label} » du plan"
											onclick={() => removeOne(card.item)}
										>
											<Minus class="size-3.5" aria-hidden="true" /> Retirer
										</button>
									{/if}
									{#if !formats && !card.item.targets}
										{@const addable = format ? format.addable : card.item.addable}
										{@const label = format ? format.label : card.item.label}
										{@const pocket = format ? format.pocket : card.item.pocket}
										<div class="ml-auto flex flex-col items-end gap-1">
											<button
												type="button"
												class="{addable ? 'btn-primary' : 'btn-secondary'} px-5 py-2.5 text-base"
												disabled={!addable}
												aria-label="Ajouter « {label} » au plan"
												aria-describedby={reason ? `reason-${card.id}` : undefined}
												onclick={() =>
													session.controller.addStep({ kind: 'action', id: format?.id ?? card.id })}
											>
												<Plus class="size-4" aria-hidden="true" /> Ajouter au trimestre
											</button>
											{#if reason}
												<p
													class="flex items-center gap-1 text-xs text-warning"
													id="reason-{card.id}"
												>
													<Lock class="size-3 shrink-0" aria-hidden="true" />
													{reason}
												</p>
											{/if}
											{#if !addable && pocket}
												<!-- Payer de sa poche (B-09, D-04) : seul le budget politique manque. -->
												<button
													type="button"
													class="btn-secondary btn-small"
													data-testid="pocket-{card.id}"
													aria-describedby="pocket-warning-{card.id}"
													onclick={() => session.controller.addStep(pocket.step)}
												>
													{pocket.label}
												</button>
												<span class="text-xs text-muted" id="pocket-warning-{card.id}">
													{pocket.warning}
												</span>
											{/if}
										</div>
									{/if}
								</footer>
							{/if}
						</div>
					</div>
				{/if}
			</dialog>
		{/if}

		{#if hiddenCount > 0}
			<button
				type="button"
				class="flex items-center gap-1 self-start text-sm text-primary underline"
				aria-expanded={showOutOfReach}
				onclick={() => (showOutOfReach = !showOutOfReach)}
			>
				{#if showOutOfReach}
					<ChevronDown class="size-4" aria-hidden="true" />
				{:else}
					<ChevronRight class="size-4" aria-hidden="true" />
				{/if}
				{showOutOfReach ? 'Masquer' : 'Afficher'} les actions hors de portée ({hiddenCount})
			</button>
			{#if showOutOfReach}
				<section
					class="rounded-md border border-line bg-surface py-2"
					aria-label="Actions hors de portée"
					data-testid="out-of-reach"
				>
					{#each view.agenda.outOfReach as group (group.id)}
						<h3 class="mt-2 px-3 text-xs font-semibold text-muted uppercase">{group.label}</h3>
						<ul>
							{#each group.outOfReach as action (action.id)}
								{@render outRow(action)}
							{/each}
						</ul>
					{/each}
				</section>
			{/if}
		{/if}
	</section>
{/if}

<style>
	@media (prefers-reduced-motion: no-preference) {
		.card-sheet[open] {
			animation: card-flip-in 180ms ease-out;
		}
	}

	.agenda-subtitle {
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-muted);
	}

	.sheet-title {
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-muted);
	}

	@keyframes card-flip-in {
		from {
			opacity: 0;
			transform: translateY(12px) scale(0.96);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
</style>
