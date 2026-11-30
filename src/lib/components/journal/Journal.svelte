<script lang="ts">
	import { tip } from '#lib/components/common/tip.ts';
	import {
		Calendar,
		Flag,
		Gavel,
		HeartPulse,
		Landmark,
		Newspaper,
		Briefcase,
		Users,
		CircleStop,
		Megaphone,
		ChevronLeft,
		ChevronRight
	} from '@lucide/svelte';
	import CalendarDate from '#lib/components/common/CalendarDate.svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { JournalLine } from '#lib/game/app/view-model.ts';
	import ElectionsHistory from './ElectionsHistory.svelte';
	import { journalFilter, journalYear, type JournalFilter } from './journal-filter.svelte.ts';

	/**
	 * Journal (DESIGN.md §4, §5 ; gabarit B-21) : une entrée par trimestre, du plus
	 * récent au plus ancien, titrée par « Le coup du trimestre » ; filtres Tout,
	 * Décisions, Argent, Presse, et Élections qui montre l'historique électoral
	 * (résultats, campagnes, mandats passés, promesses closes ; B-21).
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);

	/** Rubrique de chaque ligne (P3-27) : icône et couleur d'identité, libellé lu. */
	const kinds: Record<
		JournalLine['kind'],
		{ label: string; icon: typeof Calendar; color: string }
	> = {
		step: { label: 'Agenda', icon: Calendar, color: 'var(--color-res-time)' },
		economy: { label: 'Argent', icon: Briefcase, color: 'var(--color-res-budget)' },
		wellbeing: { label: 'Santé', icon: HeartPulse, color: 'var(--color-res-health)' },
		world: { label: 'Politique', icon: Flag, color: 'var(--color-res-influence)' },
		people: { label: 'Relations', icon: Users, color: 'var(--color-res-popularity)' },
		career: { label: 'Carrière', icon: Landmark, color: 'var(--color-primary)' },
		event: { label: 'Nouvelle', icon: Megaphone, color: 'var(--color-res-exposure)' },
		decision: { label: 'Décision', icon: Gavel, color: 'var(--color-res-justice)' },
		press: { label: 'Presse', icon: Newspaper, color: 'var(--color-cat-media)' },
		end: { label: 'Fin', icon: CircleStop, color: 'var(--color-danger)' }
	};

	const FILTERS = [
		{ id: 'all', label: 'Tout', kinds: null },
		{ id: 'decision', label: 'Décisions', kinds: ['decision'] },
		{ id: 'money', label: 'Argent', kinds: ['economy'] },
		{ id: 'press', label: 'Presse', kinds: ['press'] },
		{ id: 'elections', label: 'Élections', kinds: null }
	] as const satisfies readonly {
		id: JournalFilter;
		label: string;
		kinds: readonly JournalLine['kind'][] | null;
	}[];
	const filter = $derived(journalFilter.value);
	const active = $derived(FILTERS.find((entry) => entry.id === filter)!);
	/** Années du journal, de la plus récente à la plus ancienne (libellés « T1 2008 »). */
	const yearOf = (label: string): number | null => {
		const match = /(\d{4})$/u.exec(label);
		return match ? Number(match[1]) : null;
	};
	const years = $derived([
		...new Set(
			(view?.journal ?? []).map((quarter) => yearOf(quarter.label)).filter((year) => year !== null)
		)
	]);
	const year = $derived(
		journalYear.value === 'all'
			? 'all'
			: journalYear.value !== null && years.includes(journalYear.value)
				? journalYear.value
				: (years[0] ?? 'all')
	);
	const yearIndex = $derived(year === 'all' ? -1 : years.indexOf(year));
	const quarters = $derived(
		(view?.journal ?? [])
			.filter((quarter) => year === 'all' || yearOf(quarter.label) === year)
			.map((quarter) => ({
				...quarter,
				shown: active.kinds
					? quarter.lines.filter((line) =>
							(active.kinds as readonly JournalLine['kind'][]).includes(line.kind)
						)
					: quarter.lines
			}))
			.filter((quarter) => quarter.shown.length > 0)
	);
</script>

{#if view}
	<section aria-labelledby="journal-title" class="flex flex-col gap-4">
		<h2 id="journal-title" class="sr-only">Journal de carrière</h2>
		{#if view.journal.length === 0}
			<p class="text-sm text-muted">Le journal se remplira au fil des trimestres.</p>
		{:else}
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="flex flex-wrap gap-2" role="group" aria-label="Filtrer le journal">
					{#each FILTERS as entry (entry.id)}
						<button
							type="button"
							class="rc-pickchip"
							aria-pressed={filter === entry.id}
							onclick={() => (journalFilter.value = entry.id)}
						>
							{entry.label}
						</button>
					{/each}
				</div>
				{#if filter !== 'elections' && years.length > 1}
					<div class="flex items-center gap-1" data-testid="journal-years">
						<button
							type="button"
							class="rc-btn rc-btn--ghost rc-btn--sm"
							aria-label="Année précédente"
							disabled={year === 'all' || yearIndex >= years.length - 1}
							onclick={() => (journalYear.value = years[yearIndex + 1] ?? null)}
						>
							<ChevronLeft class="size-4" aria-hidden="true" />
						</button>
						<label class="flex items-center gap-2 text-sm">
							<span class="sr-only">Année</span>
							<select
								class="rounded border border-line bg-surface px-2 py-1 font-display text-base font-bold"
								data-testid="journal-year"
								value={String(year)}
								onchange={(event) => {
									const value = event.currentTarget.value;
									journalYear.value = value === 'all' ? 'all' : Number(value);
								}}
							>
								{#each years as entry (entry)}
									<option value={String(entry)}>{entry}</option>
								{/each}
								<option value="all">Toutes les années</option>
							</select>
						</label>
						<button
							type="button"
							class="rc-btn rc-btn--ghost rc-btn--sm"
							aria-label="Année suivante"
							disabled={year === 'all' || yearIndex <= 0}
							onclick={() => (journalYear.value = years[yearIndex - 1] ?? null)}
						>
							<ChevronRight class="size-4" aria-hidden="true" />
						</button>
					</div>
				{/if}
			</div>
			{#if filter === 'elections'}
				<ElectionsHistory {session} />
			{:else if quarters.length === 0}
				<p class="text-sm text-muted">Rien de ce genre au journal pour l’instant.</p>
			{/if}
			{#if filter !== 'elections'}
				<ol class="grid gap-3">
					{#each quarters as quarter (quarter.key)}
						<li class="rc-entry" data-testid="journal-{quarter.key}">
							{#if /^T\d \d{4}$/u.test(quarter.label)}
								<span aria-hidden="true"><CalendarDate label={quarter.label} /></span>
							{:else}
								<span></span>
							{/if}
							<div class="min-w-0">
								<div class="flex items-start justify-between gap-3">
									<h3 class="font-display text-lg leading-6 font-bold text-primary">
										<span class="sr-only">{quarter.label} · </span>
										{quarter.headline
											? `Le coup du trimestre : ${quarter.headline.label}`
											: 'Le trimestre en bref'}
									</h3>
									<span class="shrink-0 text-[11px]"><Stamp label="Classé" tone="positive" /></span>
								</div>
								{#if quarter.headline && quarter.headline.chips.length > 0 && filter === 'all'}
									<div class="mt-2 flex flex-wrap gap-1.5">
										{#each quarter.headline.chips as chip, index (index)}
											<EffectChip {chip} />
										{/each}
									</div>
								{/if}
								<ul class="rc-entry__lines">
									{#each quarter.shown as line, index (index)}
										{@const kind = kinds[line.kind]}
										{@const Icon = kind.icon}
										<li class="!justify-start">
											<span class="mt-0.5 shrink-0" style:color={kind.color} use:tip={kind.label}>
												<Icon class="size-3.5" aria-hidden="true" />
												<span class="sr-only">{kind.label} :</span>
											</span>
											<span class="text-ink">{line.text}</span>
										</li>
									{/each}
								</ul>
							</div>
						</li>
					{/each}
				</ol>
			{/if}
		{/if}
	</section>
{/if}
