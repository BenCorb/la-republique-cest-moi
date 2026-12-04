<script lang="ts">
	import { countOf, keepQuotes } from '#lib/game/app/format.ts';
	import { tip } from '#lib/components/common/tip.ts';
	import BallotReport from '#lib/components/career/BallotReport.svelte';
	import ListTicket from '#lib/components/career/ListTicket.svelte';
	import {
		BookOpen,
		Flag,
		Gavel,
		Landmark,
		Newspaper,
		SquarePen,
		Scale,
		Sparkles,
		TrendingUp,
		Trophy,
		Users,
		Vote,
		WandSparkles,
		X
	} from '@lucide/svelte';
	import Donut from '#lib/components/common/Donut.svelte';
	import ScoreBars from '#lib/components/common/ScoreBars.svelte';
	import CalendarDate from '#lib/components/common/CalendarDate.svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import ElectionNight from './ElectionNight.svelte';
	import QuarterDeal from './QuarterDeal.svelte';
	import { DEAL, dealEnd, firstShowing, reducedMotion } from '#lib/components/common/motion.ts';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import ResourceIcon from '#lib/components/common/ResourceIcon.svelte';
	import { identityOf } from '#lib/components/common/identity.ts';
	import type { NoteHighlightView, QuarterNoteView } from '#lib/game/app/view-model.ts';

	/**
	 * Note de cabinet (P3-14, PT-P3-09-015, redesign B-21) : présentée d'office après un trimestre
	 * manuel — nouvelle date, le coup du trimestre en carte, la coupure de presse,
	 * statistiques en pastilles (variation et valeur atteinte), faits
	 * marquants (résultats d'élection avec graphique et bilan électoral, alternance,
	 * mandats, partis, justice, entourage, événements). Le reste est au journal.
	 * Rouvrable depuis la date de l'en-tête. Échap ou « Préparer ce trimestre »
	 * la ferment ; une décision en attente s'affiche ensuite.
	 */
	interface Props {
		note: QuarterNoteView | null;
		decisionPending: boolean;
		onPrepare: () => void;
		onJournal: () => void;
		/** Poursuivre sur un écran depuis un fait (piste UI 11). */
		onOpenTab?: (tab: 'france' | 'quarter') => void;
	}

	let { note, decisionPending, onPrepare, onJournal, onOpenTab }: Props = $props();
	let dialog: HTMLDialogElement | undefined = $state();
	let primary: HTMLButtonElement | undefined = $state();

	$effect(() => {
		if (dialog && !dialog.open) {
			dialog.showModal();
			primary?.focus();
		}
	});

	const SENSE_TITLE = {
		gain: 'text-positive',
		cost: 'text-danger',
		risk: 'text-warning',
		neutral: 'text-ink'
	} as const;

	/** Icône et couleur de chaque type de fait marquant. */
	const KINDS: Record<NoteHighlightView['kind'], { icon: typeof Trophy; color: string }> = {
		victory: { icon: Trophy, color: 'var(--color-positive)' },
		defeat: { icon: X, color: 'var(--color-danger)' },
		ballot: { icon: Vote, color: 'var(--color-primary)' },
		mandate: { icon: Landmark, color: 'var(--color-primary)' },
		party: { icon: Flag, color: 'var(--color-cat-party)' },
		justice: { icon: Gavel, color: 'var(--color-res-justice)' },
		people: { icon: Users, color: 'var(--color-cat-personal)' },
		event: { icon: Sparkles, color: 'var(--color-cat-media)' },
		institution: { icon: Scale, color: 'var(--color-cat-institution)' },
		activity: { icon: TrendingUp, color: 'var(--color-positive)' },
		press: { icon: Newspaper, color: 'var(--color-cat-media)' }
	};

	/** Pastilles d'un fait visibles d'emblée ; le reste sous « Détail » (PT-B1-003). */
	const VISIBLE_CHIPS = 4;

	/** Le coup du trimestre et l'article : mis en scène à part (maquette de la note). */
	const activity = $derived(note?.highlights.find((fact) => fact.kind === 'activity') ?? null);
	const press = $derived(note?.highlights.find((fact) => fact.kind === 'press') ?? null);
	const others = $derived(
		note?.highlights.filter((fact) => fact.kind !== 'activity' && fact.kind !== 'press') ?? []
	);

	/**
	 * Juice (B-26) : la note s'ouvre sur le dépouillement du trimestre (cartes
	 * retournées, dés, compteurs, tampon de palier) la première fois seulement ;
	 * rouverte depuis l'en-tête ou sous mouvement réduit, elle s'affiche d'emblée.
	 * Un clic ou une touche pendant la séquence la termine (`rc-juice-skip`).
	 */
	// La note est montée à chaque ouverture : sa clé ne change pas pendant sa vie.
	const staging = (() => {
		const key = note?.key;
		return key !== undefined && firstShowing(key) && !reducedMotion();
	})();
	let skipped = $state(false);
	const skip = (): void => {
		skipped = true;
	};
	const dealt = $derived(dealEnd(note?.played.length ?? 0));

	const prepareLabel = $derived(decisionPending ? 'Voir la décision' : 'Préparer ce trimestre');
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="note-title"
	data-testid="quarter-note"
	class="m-auto max-h-none max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-[rgba(23,30,40,0.55)]"
	onpointerdown={skip}
	onkeydown={skip}
	oncancel={(event) => {
		event.preventDefault();
		onPrepare();
	}}
>
	<!-- Pièce de dossier (B-21, `rc-window--note`) : date en calendrier, tampon, deux colonnes. -->
	<div
		class="rc-window rc-window--note rc-juice w-[min(900px,94vw)] {staging && !skipped
			? ''
			: 'rc-juice-skip'} {note?.milestone ? 'rc-window--thud' : ''}"
		style:--thud-delay="{dealt + 250}ms"
		style:--tv-offset="{dealt}ms"
	>
		<div class="rc-tricolor rc-window__rule" aria-hidden="true"></div>
		{#if note}
			<header class="rc-window__head items-center">
				<CalendarDate label={note.dateLabel} />
				<div class="rc-window__titles">
					<p class="rc-label text-muted">Cabinet · Bilan du {note.endedLabel}</p>
					<h2 id="note-title" class="rc-window__title">Note de cabinet</h2>
				</div>
				{#if note.milestone}
					<Stamp label={note.milestone.stamp} tone="positive" land />
					<p class="sr-only">{note.milestone.caption}</p>
				{:else}
					<Stamp label="Confidentiel" land />
				{/if}
			</header>
			{#if note.milestone}
				<!-- Palier franchi (B-26) : grand tampon en travers de la note, qui se retire. -->
				<div class="rc-milestone" aria-hidden="true" style:--thud-delay="{dealt + 250}ms">
					<span class="rc-stamp rc-stamp--positive rc-milestone__stamp">
						{note.milestone.stamp}
					</span>
				</div>
			{/if}
			<div class="rc-window__body note-enter">
				<div class="grid gap-x-8 {press ? 'md:grid-cols-[minmax(0,1fr)_260px]' : ''}">
					<div class="min-w-0">
						{#if note.candidacies.length > 0}
							<section aria-labelledby="note-candidacies-title" data-testid="note-candidacies">
								<h3 id="note-candidacies-title" class="rc-rubric !mt-1">
									{note.candidacies.length > 1 ? 'Vos candidatures' : 'Votre candidature'}
								</h3>
								<div class="flex flex-col gap-2">
									{#each note.candidacies as ticket (ticket.key)}
										<ListTicket {ticket} land={staging && !skipped} />
									{/each}
								</div>
							</section>
						{/if}

						{#if note.played.length > 0}
							<section aria-labelledby="note-deal-title">
								<h3
									id="note-deal-title"
									class="rc-rubric {note.candidacies.length > 0 ? '' : '!mt-1'}"
								>
									Vos activités
								</h3>
								<QuarterDeal cards={note.played} />
							</section>
						{/if}
						{#if activity}
							<section aria-labelledby="note-best-title">
								<h3
									id="note-best-title"
									class="rc-rubric {note.played.length > 0 || note.candidacies.length > 0
										? ''
										: '!mt-1'}"
								>
									{activity.title}
								</h3>
								<div class="flex items-start gap-4" data-testid="note-best">
									<div class="flex min-w-0 flex-col gap-2">
										<p class="text-[15px] leading-[22px]">{activity.text}</p>
										{#if activity.chips.length > 0}
											<div class="flex flex-wrap gap-1" aria-label="Effets de l’activité">
												{#each activity.chips.slice(0, VISIBLE_CHIPS) as chip, index (index)}
													<EffectChip {chip} />
												{/each}
											</div>
										{/if}
									</div>
								</div>
							</section>
						{/if}

						<section aria-labelledby="note-facts-title">
							<h3
								id="note-facts-title"
								class="rc-rubric {activity || note.candidacies.length > 0 || note.played.length > 0
									? ''
									: '!mt-1'}"
							>
								Ce qui s’est passé
							</h3>
							{#if others.length === 0}
								<p class="text-sm text-muted">
									{activity || press
										? 'Rien d’autre à signaler.'
										: 'Trimestre sans relief : la République a tourné sans vous.'}
								</p>
							{:else}
								<ul class="flex flex-col gap-2">
									{#each others as fact (fact.key)}
										{@const look = KINDS[fact.kind]}
										<li
											class="rounded-md border px-3 py-2.5 {fact.kind === 'victory'
												? 'border-gain-line bg-gain-soft'
												: fact.kind === 'defeat'
													? 'border-cost-line bg-cost-soft'
													: 'border-line bg-surface'}"
											data-testid="note-fact"
											data-kind={fact.kind}
										>
											<div class="flex items-start gap-3">
												<span
													class="inline-grid size-8 shrink-0 place-items-center rounded-full text-surface"
													style:background={look.color}
													aria-hidden="true"
												>
													<look.icon class="size-4" />
												</span>
												<div class="min-w-0 flex-1">
													<p class="text-sm font-bold {SENSE_TITLE[fact.tone]}">{fact.title}</p>
													<p class="mt-0.5 text-sm">{fact.text}</p>
													{#if fact.chips.length > 0}
														<div
															class="mt-1.5 flex flex-wrap gap-1"
															aria-label="Effets de l’événement"
															data-testid="note-fact-chips"
														>
															{#each fact.chips.slice(0, VISIBLE_CHIPS) as chip, index (index)}
																<EffectChip {chip} />
															{/each}
														</div>
													{/if}
													{#if fact.chips.length > VISIBLE_CHIPS || fact.details.length > 0}
														<details class="mt-1 text-sm">
															<summary class="cursor-pointer text-primary underline">
																Détail ({Math.max(0, fact.chips.length - VISIBLE_CHIPS) +
																	fact.details.length})
															</summary>
															{#if fact.chips.length > VISIBLE_CHIPS}
																<div class="mt-1 flex flex-wrap gap-1">
																	{#each fact.chips.slice(VISIBLE_CHIPS) as chip, index (index)}
																		<EffectChip {chip} />
																	{/each}
																</div>
															{/if}
															{#if fact.details.length > 0}
																<ul class="mt-1 flex list-disc flex-col gap-0.5 pl-5 text-muted">
																	{#each fact.details as detail, index (index)}
																		<li>{detail}</li>
																	{/each}
																</ul>
															{/if}
														</details>
													{/if}
													{#if fact.link && onOpenTab}
														{@const link = fact.link}
														<button
															type="button"
															class="mt-1 text-sm text-primary underline underline-offset-2 hover:no-underline"
															onclick={() => onOpenTab(link.tab)}
														>
															{link.label} ›
														</button>
													{/if}
													{#if fact.chart?.kind === 'report'}
														{#if fact.kind === 'victory' || fact.kind === 'defeat'}
															<ElectionNight
																report={fact.chart.report}
																won={fact.kind === 'victory'}
															/>
														{/if}
														<div class="mt-2">
															<BallotReport report={fact.chart.report} compact />
														</div>
													{/if}
													{#if fact.chart?.kind === 'shares'}
														<div class="mt-2">
															<ScoreBars
																label="Résultats du scrutin"
																rows={fact.chart.rows.map((row) => ({
																	key: row.label,
																	label: row.mine ? `${row.label} (vous)` : row.label,
																	value: row.percent,
																	color: row.mine ? 'var(--color-primary)' : 'var(--color-muted)',
																	highlight: row.mine
																}))}
															/>
														</div>
													{/if}
												</div>
											</div>
											{#if fact.record && fact.record.won + fact.record.lost > 0}
												{@const total = fact.record.won + fact.record.lost}
												<div
													class="mt-2 flex items-center gap-3 border-t border-line pt-2"
													data-testid="note-record"
												>
													<Donut
														size={44}
														segments={[
															{
																value: fact.record.won,
																color: 'var(--color-positive)',
																label: 'Victoires'
															},
															{
																value: fact.record.lost,
																color: 'var(--color-danger)',
																label: 'Défaites'
															}
														]}
														center="{fact.record.won}/{total}"
														label="{countOf(fact.record.won, 'victoire')}, {countOf(
															fact.record.lost,
															'défaite'
														)}"
													/>
													<p class="text-xs text-muted">
														Bilan électoral de votre carrière :
														<span class="font-semibold text-positive">
															{fact.record.won} victoire{fact.record.won > 1 ? 's' : ''}
														</span>
														·
														<span class="font-semibold text-danger">
															{fact.record.lost} défaite{fact.record.lost > 1 ? 's' : ''}
														</span>
													</p>
												</div>
											{/if}
										</li>
									{/each}
								</ul>
							{/if}
						</section>
					</div>

					{#if press}
						<aside class="pt-1" aria-label="La presse du trimestre" data-testid="note-press">
							<article
								class="rc-press mt-4 {press.tone === 'cost' ? 'rc-press--crumpled' : ''}"
								style:--odo-delay="{dealt}ms"
							>
								<p class="rc-press__paper">
									<span>{press.source ?? 'La presse'}</span><span>{note.endedLabel}</span>
								</p>
								<h3 class="rc-press__head">{keepQuotes(press.text)}</h3>
								{#if press.link && onOpenTab}
									{@const link = press.link}
									<button
										type="button"
										class="mt-2 text-sm text-primary underline underline-offset-2 hover:no-underline"
										onclick={() => onOpenTab(link.tab)}
									>
										{link.label} ›
									</button>
								{/if}
							</article>
						</aside>
					{/if}
				</div>

				<section aria-labelledby="note-stats-title">
					<h3 id="note-stats-title" class="rc-rubric">
						{note.first ? 'Votre point de départ' : 'Variations'}
					</h3>
					<dl class="flex flex-wrap gap-1.5">
						{#each note.variations as tile, index (tile.identity)}
							{@const identity = identityOf(tile.identity)}
							<div
								class="rc-chip {tile.change !== null && tile.change !== '0'
									? `rc-chip--${tile.sense === 'neutral' ? 'risk' : tile.sense}`
									: ''}"
								use:tip={`${tile.label} : ${tile.value}`}
								data-testid="note-stat"
							>
								<dt class="flex">
									<ResourceIcon {identity} size="md" /><span class="sr-only">{tile.label}</span>
								</dt>
								<dd class="tabular-nums">
									<span
										class="rc-odo rc-odo--{tile.sense}"
										style:--odo-delay="{dealt + index * DEAL.counter}ms"
									>
										{tile.change ?? tile.value}
									</span><span class="sr-only">
										{tile.change !== null ? `, ${tile.value} atteint` : ''}
									</span>
								</dd>
							</div>
						{/each}
					</dl>
					{#if note.supports.length > 0}
						<!-- Soutiens des groupes qui ont bougé (playtest 0.3.0) : la popularité les résume. -->
						<h4 class="rc-rubric mt-3" id="note-supports-title">Soutiens</h4>
						<dl
							class="flex flex-wrap gap-1.5"
							aria-labelledby="note-supports-title"
							data-testid="note-supports"
						>
							{#each note.supports as tile (tile.identity)}
								{@const identity = identityOf(tile.identity)}
								<div
									class="rc-chip rc-chip--{tile.sense === 'neutral' ? 'risk' : tile.sense}"
									use:tip={`${tile.label} : ${tile.value}`}
								>
									<dt class="flex items-center gap-1">
										<ResourceIcon {identity} size="md" /><span class="text-xs">{tile.label}</span>
									</dt>
									<dd class="tabular-nums">
										{tile.change}<span class="sr-only">, {tile.value} atteint</span>
									</dd>
								</div>
							{/each}
						</dl>
					{/if}
				</section>

				{#if note.adjustments.length > 0}
					<p class="mt-4 flex items-start gap-2 text-sm text-warning">
						<WandSparkles class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
						<span>Plan ajusté : {note.adjustments.join(' ; ')}</span>
					</p>
				{/if}
			</div>
		{/if}
		<!-- Bouton principal en premier dans l'ordre de tabulation, affiché à droite. -->
		<footer class="rc-window__foot flex-row-reverse flex-wrap">
			<button
				bind:this={primary}
				type="button"
				class="rc-btn rc-btn--primary rc-btn--lg"
				onclick={onPrepare}
			>
				<SquarePen class="size-[18px]" aria-hidden="true" />
				{prepareLabel}
			</button>
			<button type="button" class="rc-btn rc-btn--secondary" onclick={onJournal}>
				<BookOpen class="size-[18px]" aria-hidden="true" /> Ouvrir le journal
			</button>
			<span class="rc-spacer"></span>
			{#if note && note.journalLines > 0}
				<button
					type="button"
					class="text-xs text-primary underline underline-offset-2 hover:no-underline"
					onclick={onJournal}
				>
					+ {note.journalLines} ligne{note.journalLines > 1 ? 's' : ''} au journal (revenus, charges…)
				</button>
			{/if}
		</footer>
	</div>
</dialog>

<style>
	/* Seule transition de la note : la feuille se pose (coupée sous prefers-reduced-motion). */
	@media (prefers-reduced-motion: no-preference) {
		.note-enter {
			animation: note-in 0.35s ease-out both;
		}
	}

	@keyframes note-in {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
</style>
