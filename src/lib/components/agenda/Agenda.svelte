<script lang="ts">
	import {
		CalendarDays,
		ChevronDown,
		ChevronRight,
		CircleCheck,
		Clock,
		Lock,
		Minus,
		Plus,
		RefreshCw,
		TriangleExclamationPoint
	} from '@lucide/svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import TimeChip from '#lib/components/common/TimeChip.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import { themeIdentity } from '#lib/components/common/identity.ts';
	import { SvelteMap } from 'svelte/reactivity';
	import type {
		ActionFormatView,
		AgendaCardView,
		CatalogItemView
	} from '#lib/game/app/view-model.ts';
	import type { AgendaCardKind } from '#lib/game/content/types.ts';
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
	const card = $derived(theme?.cards.find((entry) => entry.id === chosenCard) ?? null);
	const hiddenCount = $derived(
		view?.agenda.outOfReach.reduce((total, group) => total + group.outOfReach.length, 0) ?? 0
	);

	const KIND_STYLE: Readonly<Record<AgendaCardKind, string>> = {
		always: 'bg-sidebar text-muted',
		context: 'bg-risk-soft text-warning',
		rotation: 'bg-[#e6ebf1] text-primary',
		opportunity: 'bg-cost-soft text-danger'
	};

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

	/** Effets montrés sur la carte ; les autres apparaissent dans le détail. */
	const CARD_EFFECTS = 2;
</script>

{#snippet kindBadge(entry: AgendaCardView)}
	<span
		class="inline-flex items-center gap-0.5 rounded-sm px-1.5 text-[10px] leading-4 font-bold tracking-wider whitespace-nowrap uppercase {KIND_STYLE[
			entry.kind
		]}"
	>
		{#if entry.kind === 'context'}
			<TriangleExclamationPoint class="size-3" aria-hidden="true" />
		{:else if entry.kind === 'rotation'}
			<RefreshCw class="size-3" aria-hidden="true" />
		{:else if entry.kind === 'opportunity'}
			<Clock class="size-3" aria-hidden="true" />
		{/if}
		{entry.kindLabel}
	</span>
{/snippet}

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
				5 cartes par thème · la rotation change chaque trimestre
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

		{#if theme}
			{@const identity = themeIdentity(theme.id)}
			<ul
				class="grid grid-cols-2 gap-2 @lg:grid-cols-3 @2xl:grid-cols-5"
				aria-label="Cartes du thème {theme.label}"
				data-testid="cards-{theme.id}"
			>
				{#each theme.cards as entry (entry.id)}
					{@const Icon = actionIcon(entry.icon)}
					{@const shown = face(entry)}
					<li>
						<button
							type="button"
							class="grid h-[196px] w-full grid-rows-[4px_26px_40px_40px_22px_26px_26px] overflow-hidden rounded-lg border p-0 text-left text-ink {entry
								.item.planned > 0
								? 'bg-[#f6f3ec]'
								: 'bg-surface'} {card?.id === entry.id
								? 'border-line outline-2 outline-offset-1 outline-primary'
								: 'border-line hover:border-muted'}"
							aria-pressed={card?.id === entry.id}
							aria-label="{entry.item.label} — {entry.kindLabel}{entry.item.planned > 0
								? ', au plan'
								: ''}"
							data-testid="card-{entry.id}"
							onclick={() => (chosenCard = entry.id)}
						>
							<span style:background={identity.color} aria-hidden="true"></span>
							<span class="flex items-center justify-between gap-1 px-2">
								{@render kindBadge(entry)}
								{#if entry.item.planned > 0}
									<CircleCheck class="size-4 text-positive" aria-hidden="true" />
								{/if}
							</span>
							<span class="flex items-center gap-2 px-2">
								<span
									class="grid size-8 shrink-0 place-items-center rounded-md text-surface"
									style:background={identity.color}
									aria-hidden="true"
								>
									<Icon class="size-4.5" />
								</span>
								<span class="text-[11px] text-muted">
									{entry.formatCount > 1 ? `${entry.formatCount} formats` : '1 format'}
								</span>
							</span>
							<span
								class="line-clamp-2 self-start px-2 font-display text-sm leading-tight font-bold text-primary"
							>
								{entry.item.label}
							</span>
							<span class="flex items-center gap-1 overflow-hidden px-2">
								<span class="w-9 shrink-0 text-[11px] text-muted">Temps</span>
								<TimeChip points={shown.timeCost} />
							</span>
							<span class="flex items-center gap-1 overflow-hidden px-2">
								<span class="w-9 shrink-0 text-[11px] text-muted">Coût</span>
								{#each shown.costs as chip, index (index)}
									<EffectChip {chip} />
								{:else}
									<span class="text-xs text-muted">aucun</span>
								{/each}
							</span>
							<span class="flex items-center gap-1 overflow-hidden px-2">
								<span class="w-9 shrink-0 text-[11px] text-muted">Effet</span>
								{#each shown.effects.slice(0, CARD_EFFECTS) as chip, index (index)}
									<EffectChip {chip} />
								{:else}
									<span class="text-xs text-muted">voir le détail</span>
								{/each}
								{#if shown.effects.length > CARD_EFFECTS}
									<span class="text-[11px] text-muted">+{shown.effects.length - CARD_EFFECTS}</span>
								{/if}
							</span>
						</button>
					</li>
				{/each}
				{#each Array.from({ length: theme.emptySlots }, (_value, index) => index) as slot (slot)}
					<li
						class="grid h-[196px] place-items-center rounded-lg border-[1.5px] border-dashed border-line p-2 text-center text-xs text-muted"
						data-testid="empty-slot"
					>
						<span>Emplacement libre<br />aucune autre action ce trimestre</span>
					</li>
				{/each}
			</ul>

			{#if card}
				{@const Icon = actionIcon(card.icon)}
				{@const format = formatOf(card)}
				{@const shown = face(card)}
				{@const reason = format ? format.reason : card.item.reason}
				<div
					class="flex flex-wrap items-start gap-4 rounded-r-lg border border-l-4 border-line bg-surface px-4 py-3.5"
					style:border-left-color={identity.color}
					data-testid="card-detail"
					aria-label="Détail de « {card.item.label} »"
					role="region"
				>
					<span
						class="grid size-11 shrink-0 place-items-center rounded-lg text-surface"
						style:background={identity.color}
						aria-hidden="true"
					>
						<Icon class="size-6" />
					</span>
					<div class="flex min-w-0 flex-1 flex-col gap-2">
						<div class="flex flex-wrap items-center gap-2">
							<h3 class="font-display text-lg font-bold text-primary">{card.item.label}</h3>
							{@render kindBadge(card)}
							<span class="text-xs text-muted">
								{card.contextNote ? `${card.contextNote}. ` : ''}{card.lifespan}
							</span>
						</div>
						<p class="max-w-[65ch] text-sm leading-normal text-muted">{card.item.description}</p>
						{#if card.item.formats && card.item.formats.length > 1}
							<div class="flex flex-wrap gap-1" role="group" aria-label="Formats">
								{#each card.item.formats as option, index (option.id)}
									<button
										type="button"
										class="rounded border px-2.5 py-0.5 text-xs {format?.id === option.id
											? 'border-primary bg-primary text-surface'
											: 'border-line bg-surface text-ink'}"
										aria-pressed={format?.id === option.id}
										data-testid="format-{option.id}"
										onclick={() => formatChoice.set(card.id, index)}
									>
										{option.format} · {option.timeCost}
									</button>
								{/each}
							</div>
						{/if}
						<div class="flex flex-wrap items-center gap-1">
							<TimeChip points={shown.timeCost} />
							{#each shown.costs as chip, index (index)}
								<EffectChip {chip} />
							{/each}
							{#each shown.effects as chip, index (index)}
								<EffectChip {chip} />
							{/each}
						</div>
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
							<p class="max-w-[65ch] text-xs text-muted" data-testid="forecast-note-{card.id}">
								{card.item.forecastNote}
							</p>
						{/if}
						{#if card.item.lastTime}
							{@const last = card.item.lastTime}
							<p
								class="flex flex-wrap items-center gap-1 text-xs text-muted"
								data-testid="last-time-{card.id}"
							>
								<span>
									La dernière fois ({last.turn}{last.label !== card.item.label
										? `, ${last.label}`
										: ''}) :
								</span>
								{#each last.chips as chip, index (index)}
									<EffectChip {chip} />
								{:else}
									<span>sans effet notable.</span>
								{/each}
							</p>
						{/if}
						{#if card.item.targets}
							<ul class="flex flex-col" aria-label="Cibles de « {card.item.label} »">
								{#each card.item.targets as target (target.target)}
									<li
										class="flex flex-wrap items-center gap-2 border-t border-line py-1.5 first:border-t-0"
									>
										<span class="min-w-0 flex-1">
											<span class="text-sm font-medium {target.addable ? '' : 'text-muted'}">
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
											<span class="flex items-center gap-1 text-xs text-positive">
												<CircleCheck class="size-3.5" aria-hidden="true" /> Au programme
											</span>
										{:else}
											<button
												type="button"
												class="btn-secondary btn-small"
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
						{#if reason && !card.item.targets}
							<p class="flex items-center gap-1 text-xs text-warning" id="reason-{card.id}">
								<Lock class="size-3 shrink-0" aria-hidden="true" />
								{reason}
							</p>
						{/if}
					</div>
					{#if !card.item.targets}
						{@const addable = format ? format.addable : card.item.addable}
						{@const label = format ? format.label : card.item.label}
						{@const pocket = format ? format.pocket : card.item.pocket}
						<div class="flex shrink-0 flex-col items-end gap-1 self-center">
							<button
								type="button"
								class={addable ? 'btn-primary' : 'btn-secondary'}
								disabled={!addable}
								aria-label="Ajouter « {label} » au plan"
								aria-describedby={reason ? `reason-${card.id}` : undefined}
								onclick={() =>
									session.controller.addStep({ kind: 'action', id: format?.id ?? card.id })}
							>
								<Plus class="size-4" aria-hidden="true" /> Ajouter au trimestre
							</button>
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
								<span class="max-w-56 text-right text-xs text-muted" id="pocket-warning-{card.id}">
									{pocket.warning}
								</span>
							{/if}
							{#if card.item.planned > 0}
								<span class="flex items-center gap-1 text-xs text-muted">
									<CircleCheck class="size-3.5 text-positive" aria-hidden="true" />
									Au programme ×{card.item.planned}
									<button
										type="button"
										class="btn-secondary btn-small"
										aria-label="Retirer une occurrence de « {card.item.label} » du plan"
										onclick={() => removeOne(card.item)}
									>
										<Minus class="size-3.5" aria-hidden="true" />
									</button>
								</span>
							{/if}
						</div>
					{/if}
				</div>
			{:else}
				<div class="rounded-r-lg border border-l-4 border-line bg-surface px-4 py-3.5">
					<p class="text-sm text-muted">
						Choisissez une carte pour voir le détail et l’ajouter au trimestre.
					</p>
				</div>
			{/if}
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
