<script lang="ts">
	import Tip from '#lib/components/common/Tip.svelte';
	import { Award, BookOpen, Download, MessageSquare, Repeat, Sparkles } from '@lucide/svelte';
	import { initialsOf } from '#lib/components/common/avatar-ring.ts';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import type { Snippet } from 'svelte';
	import type { SummaryView } from '#lib/game/app/view-model.ts';

	/**
	 * Bilan de fin de carrière (P3-08, DESIGN.md §6) : une de journal avec la
	 * nécrologie ou la chronique judiciaire, les distinctions, les moments
	 * marquants et le parcours. Aucune récompense pour la carrière suivante.
	 * Gabarit B-21 (`rc-une`) : bandeau, titre du journal, gros titre, médaillon
	 * et tampon, puis trois colonnes.
	 */
	interface Props {
		summary: SummaryView;
		onNewCareer: () => void;
		onExport: () => void;
		onJournal: () => void;
		/** Rejouer la même seed et le même profil (P3-42). */
		onReplay?: () => void;
		/** Exporter un retour : sauvegarde et note libre (P3-42). */
		onFeedback?: (note: string) => void;
		/** Record publiable et défi (B-27), sous les colonnes de la une. */
		record?: Snippet;
	}

	let { summary, onNewCareer, onExport, onJournal, onReplay, onFeedback, record }: Props = $props();
	let feedbackDialog: HTMLDialogElement | undefined = $state();
	let note = $state('');

	function sendFeedback(): void {
		onFeedback?.(note);
		feedbackDialog?.close();
	}
	/** « La Gazette · Portrait » : titre du journal et rubrique. */
	const paper = $derived(summary.masthead.split(' · ')[0] ?? summary.masthead);
	const rubric = $derived(summary.masthead.split(' · ').slice(1).join(' · '));
	const stamp = $derived(
		summary.cause.startsWith('Retraite')
			? { label: 'Retraite', tone: 'danger' as const }
			: summary.cause.startsWith('Condamnation')
				? { label: 'Condamné', tone: 'danger' as const }
				: { label: 'Hommage', tone: 'institution' as const }
	);
</script>

<div class="@container flex flex-col items-center gap-5">
	<article class="rc-une w-full max-w-[1040px]" aria-labelledby="end-title">
		<div class="rc-une__mast">
			<span>Édition spéciale</span><span>{rubric}</span><span>1,50 €</span>
		</div>
		<p class="rc-une__title uppercase">{paper}</p>
		<div class="grid items-end gap-7 md:grid-cols-[minmax(0,1fr)_220px]">
			<div>
				<p class="rc-label mt-4 text-danger">{summary.cause}</p>
				<h2 id="end-title" class="rc-une__head !text-[44px] md:!text-5xl">{summary.title}</h2>
				<p class="text-sm text-muted" data-testid="end-dates">{summary.dates}</p>
				{#if summary.text}
					<p class="mt-2 text-[15px] leading-relaxed text-muted italic">{summary.text}</p>
				{/if}
			</div>
			<div class="flex flex-col items-center gap-3">
				<span
					class="rc-medal !size-[120px] !text-[44px]"
					style:--theme="var(--color-ink)"
					aria-hidden="true"
				>
					{initialsOf(summary.logbook.name ?? summary.title)}
				</span>
				<Stamp label={stamp.label} tone={stamp.tone} large land />
			</div>
		</div>

		<div class="rc-une__cols !grid-cols-1 @2xl:!grid-cols-2 @5xl:!grid-cols-[1.2fr_0.8fr_1.3fr]">
			<section aria-labelledby="moments-title" class="@2xl:col-span-2 @5xl:col-span-1">
				<h3 id="moments-title">Moments marquants</h3>
				{#if summary.moments.length === 0}
					<p class="text-sm text-muted">Une carrière discrète, sans fait saillant.</p>
				{:else}
					<ol class="border-l-2 border-line pl-4">
						{#each summary.moments as moment (moment.key)}
							<li class="relative mb-2.5 text-sm">
								<span
									class="absolute top-1.5 -left-[1.4rem] size-2.5 rounded-full border-2 border-paper-note bg-ink"
									aria-hidden="true"
								></span>
								<span class="block text-xs text-muted tabular-nums">{moment.date}</span>
								{moment.text}
							</li>
						{/each}
					</ol>
				{/if}
			</section>
			<section aria-labelledby="distinctions-title">
				<h3 id="distinctions-title">Distinctions</h3>
				{#if summary.distinctions.length === 0}
					<p class="text-sm text-muted">Aucune distinction.</p>
				{:else}
					<ul class="flex flex-col items-start gap-2.5">
						{#each summary.distinctions as distinction (distinction.id)}
							<li class="rc-award" data-testid="distinction-{distinction.id}">
								<span class="rc-award__medal"><Award class="size-3.5" aria-hidden="true" /></span>
								<Tip text={distinction.description}>{distinction.label}</Tip>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
			<div class="flex flex-col gap-4">
				{#each summary.sections as section (section.title)}
					<section aria-label={section.title} class="flex flex-col gap-2">
						<h3>{section.title}</h3>
						<dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
							{#each section.lines as line (line.label)}
								<dt class="whitespace-nowrap">{line.label}</dt>
								<dd class="text-right font-bold tabular-nums">{line.value}</dd>
							{/each}
						</dl>
					</section>
				{/each}
			</div>
		</div>
		{@render record?.()}
		<p class="mt-5 text-xs text-muted">
			Chaque carrière est indépendante : la suivante repart de zéro, sans bonus ni héritage.
			<span class="font-mono" data-testid="career-seed">
				Graine de la partie : {summary.replay.seed}
			</span>
		</p>
	</article>

	<div class="flex flex-wrap justify-center gap-2.5">
		<button type="button" class="rc-btn rc-btn--secondary" onclick={onExport}>
			<Download class="size-4" aria-hidden="true" /> Exporter
		</button>
		<button type="button" class="rc-btn rc-btn--secondary" onclick={onJournal}>
			<BookOpen class="size-4" aria-hidden="true" /> Relire le journal
		</button>
		{#if onReplay}
			<button type="button" class="rc-btn rc-btn--secondary" onclick={onReplay}>
				<Repeat class="size-4" aria-hidden="true" /> Rejouer cette partie
			</button>
		{/if}
		{#if onFeedback}
			<button
				type="button"
				class="rc-btn rc-btn--ghost"
				onclick={() => feedbackDialog?.showModal()}
			>
				<MessageSquare class="size-4" aria-hidden="true" /> Exporter un retour
			</button>
		{/if}
		<button type="button" class="rc-btn rc-btn--primary rc-btn--lg" onclick={onNewCareer}>
			<Sparkles class="size-4" aria-hidden="true" /> Nouvelle carrière
		</button>
	</div>
</div>

<dialog
	bind:this={feedbackDialog}
	aria-labelledby="feedback-title"
	data-testid="feedback-dialog"
	class="m-auto w-[min(32rem,92vw)] rounded-xl border border-line bg-paper-note p-5 text-ink shadow-[var(--shadow-window)] backdrop:bg-[rgba(23,30,40,0.55)]"
>
	<h2 id="feedback-title" class="font-display text-xl font-bold">Exporter un retour</h2>
	<p class="mt-2 text-sm text-muted">
		Un fichier avec la sauvegarde complète et votre note, à envoyer à qui vous voulez. Rien ne part
		sur Internet.
	</p>
	<label class="mt-3 flex flex-col gap-1 text-sm">
		<span class="font-semibold">Votre note (facultative)</span>
		<textarea class="min-h-28 rounded border border-line bg-canvas p-2" bind:value={note}
		></textarea>
	</label>
	<div class="mt-4 flex justify-end gap-2">
		<button type="button" class="rc-btn rc-btn--secondary" onclick={() => feedbackDialog?.close()}>
			Annuler
		</button>
		<button type="button" class="rc-btn rc-btn--primary" onclick={sendFeedback}>
			Télécharger le retour
		</button>
	</div>
</dialog>
