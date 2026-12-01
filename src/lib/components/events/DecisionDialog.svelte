<script lang="ts">
	import { tip } from '#lib/components/common/tip.ts';
	import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, X } from '@lucide/svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import ResourceIcon from '#lib/components/common/ResourceIcon.svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import CalendarDate from '#lib/components/common/CalendarDate.svelte';
	import TierBadge from '#lib/components/common/TierBadge.svelte';
	import BallotReport from '#lib/components/career/BallotReport.svelte';
	import ListTicket from '#lib/components/career/ListTicket.svelte';
	import { quoteLabel } from '#lib/game/app/format.ts';
	import type { DecisionView, OutcomeView } from '#lib/game/app/view-model.ts';

	/**
	 * Décision bloquante (DESIGN.md §4.4) : fenêtre modale accessible qui interrompt
	 * la progression. Échap ne la ferme pas : il faut choisir. Chaque choix affiche
	 * ses tendances et ses coûts certains ; un choix indisponible explique pourquoi.
	 * Après le choix (P3-14), la même fenêtre présente le résultat : récit, puis
	 * cinq variations au plus avant « Détail » ; « Décision suivante » enchaîne.
	 * Une fusion d'entre-deux-tours (B-15) ouvre d'abord le choix de la liste
	 * sollicitée : proximité et chances en mots, facteurs, interdiction du parti.
	 */
	interface Props {
		decision: DecisionView | null;
		/** Trimestre en cours (« T1 2003 »), en feuillet de calendrier. */
		dateLabel: string;
		/** Résultat du choix qui vient d'être fait, à présenter avant toute suite. */
		outcome: OutcomeView | null;
		disabled: boolean;
		onChoose: (choiceId: string, target?: string) => void;
		onContinue: () => void;
	}

	let { decision, dateLabel, outcome, disabled, onChoose, onContinue }: Props = $props();
	let dialog: HTMLDialogElement | undefined = $state();
	let continueButton: HTMLButtonElement | undefined = $state();
	/** Fenêtre de la note : reçoit le focus à l'ouverture, pour qu'aucun choix ne semble présélectionné. */
	let note: HTMLDivElement | undefined = $state();
	let showDetail = $state(false);
	/** Choix de la liste partenaire ouvert (B-15). */
	let picking = $state(false);

	const TONE_COLORS = {
		good: 'var(--color-positive)',
		neutral: 'var(--color-res-time)',
		warning: 'var(--color-warning)',
		danger: 'var(--color-danger)'
	} as const;

	type StampTone = 'danger' | 'primary' | 'warning' | 'positive' | 'institution';
	/** Tampon de la catégorie d'événement (B-21) : un mot, une couleur. */
	const CATEGORY: Readonly<Record<string, { label: string; tone: StampTone }>> = {
		campaign: { label: 'Campagne', tone: 'danger' },
		career: { label: 'Carrière', tone: 'institution' },
		entourage: { label: 'Entourage', tone: 'primary' },
		family: { label: 'Famille', tone: 'warning' },
		finance: { label: 'Finances', tone: 'warning' },
		justice: { label: 'Justice', tone: 'danger' },
		national: { label: 'National', tone: 'institution' },
		opportunity: { label: 'Opportunité', tone: 'positive' },
		organization: { label: 'Organisation', tone: 'primary' },
		personal: { label: 'Personnel', tone: 'warning' },
		press: { label: 'Presse', tone: 'primary' },
		relations: { label: 'Relations', tone: 'primary' },
		supports: { label: 'Soutiens', tone: 'positive' },
		world: { label: 'Monde', tone: 'institution' }
	};

	/** Raccourcis 1 à 9 : choisir la carte de même rang (affiché sur la carte). */
	function onKey(event: KeyboardEvent): void {
		if (!decision || outcome || picking || disabled) return;
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		const index = Number(event.key) - 1;
		const choice = Number.isInteger(index) ? decision.choices[index] : undefined;
		if (!choice || !choice.available) return;
		event.preventDefault();
		choose(choice.id);
	}

	function choose(choiceId: string): void {
		if (decision?.merge && decision.merge.choiceId === choiceId) {
			picking = true;
			return;
		}
		onChoose(choiceId);
	}

	// Une nouvelle décision repart de la liste des choix, sans choix sous le focus :
	// le focus va à la fenêtre (Tab atteint ensuite le premier choix, 1-9 choisissent).
	$effect(() => {
		void decision?.instanceId;
		picking = false;
		note?.focus({ preventScroll: true });
	});

	/** Variations visibles d'emblée ; le reste sous « Détail ». */
	const VISIBLE_CHIPS = 5;
	const shownChips = $derived(
		outcome ? (showDetail ? outcome.chips : outcome.chips.slice(0, VISIBLE_CHIPS)) : []
	);
	const hidden = $derived(
		outcome ? Math.max(0, outcome.chips.length - VISIBLE_CHIPS) + outcome.details.length : 0
	);

	$effect(() => {
		if (dialog && !dialog.open) {
			// `showModal` donne le focus au premier bouton, soit le premier choix : on le reprend.
			dialog.showModal();
			note?.focus({ preventScroll: true });
		}
	});

	// Le résultat remplace les choix : le focus passe au bouton qui poursuit.
	$effect(() => {
		if (outcome) {
			showDetail = false;
			continueButton?.focus();
		}
	});
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="decision-title"
	aria-describedby="decision-text"
	data-testid="decision-dialog"
	class="m-auto max-h-none max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-[rgba(23,30,40,0.55)]"
	oncancel={(event) => event.preventDefault()}
	onkeydown={onKey}
>
	<!-- Note de service (B-21, `rc-window--note`) : date en calendrier, tampon, cartes de choix. -->
	<div bind:this={note} tabindex="-1" class="rc-window rc-window--note w-[min(860px,94vw)]">
		<div class="rc-tricolor rc-window__rule" aria-hidden="true"></div>
		{#if outcome}
			<div class="contents" data-testid="decision-outcome">
				<header class="rc-window__head items-center">
					<CalendarDate label={outcome.dateLabel} />
					<div class="rc-window__titles">
						<p class="rc-label text-muted">Note de service · décision prise · {outcome.title}</p>
						<h2 id="decision-title" class="rc-window__title">{quoteLabel(outcome.choice)}</h2>
					</div>
					<Stamp label="Classé" tone="positive" land />
				</header>
				<div class="rc-window__body">
					<div class="rc-result !mt-0">
						<p class="rc-label mb-1.5 text-muted">Ce qui s’est passé</p>
						<p id="decision-text" class="text-[15px] leading-[22px]">{outcome.text}</p>
						{#if outcome.tickets.length > 0}
							<div class="mt-4 flex flex-col gap-2" data-testid="outcome-tickets">
								{#each outcome.tickets as ticket (ticket.key)}
									<ListTicket {ticket} land />
								{/each}
							</div>
						{/if}
						{#if outcome.report}
							<div class="mt-4 rounded-md border border-line p-3">
								<p class="mb-1 text-sm font-semibold">{outcome.report.title}</p>
								<BallotReport report={outcome.report} />
							</div>
						{/if}
						{#if outcome.chips.length > 0}
							<!-- Libellé visible : une pastille seule (« +1 ») reste compréhensible (pistes UI 3). -->
							<div
								class="mt-4 flex flex-wrap items-center gap-1.5"
								role="group"
								aria-labelledby="decision-consequences"
							>
								<span id="decision-consequences" class="text-xs text-muted">Conséquences :</span>
								{#each shownChips as chip, index (index)}
									<EffectChip {chip} />
								{/each}
							</div>
						{/if}
						{#if showDetail && outcome.details.length > 0}
							<ul class="mt-3 flex list-disc flex-col gap-0.5 pl-5 text-sm text-muted">
								{#each outcome.details as detail, index (index)}
									<li>{detail}</li>
								{/each}
							</ul>
						{/if}
						{#if hidden > 0}
							<button
								type="button"
								class="mt-2 flex items-center gap-1 text-sm text-primary underline"
								aria-expanded={showDetail}
								onclick={() => (showDetail = !showDetail)}
							>
								{#if showDetail}
									<ChevronUp class="size-3.5" aria-hidden="true" /> Masquer le détail
								{:else}
									<ChevronDown class="size-3.5" aria-hidden="true" /> Détail ({hidden})
								{/if}
							</button>
						{/if}
					</div>
				</div>
				<footer class="rc-window__foot">
					<span class="rc-spacer"></span>
					<button
						bind:this={continueButton}
						type="button"
						class="rc-btn rc-btn--primary rc-btn--lg"
						onclick={onContinue}
					>
						{#if decision}Décision suivante <ArrowRight
								class="size-[18px]"
								aria-hidden="true"
							/>{:else}<Check class="size-[18px]" aria-hidden="true" /> Continuer{/if}
					</button>
				</footer>
			</div>
		{:else if decision}
			{@const stamp = CATEGORY[decision.category] ?? null}
			<header class="rc-window__head items-center">
				<CalendarDate label={dateLabel} />
				<div class="rc-window__titles">
					<p class="rc-label text-muted">
						Note de service · décision attendue{decision.remaining > 0
							? ` · encore ${decision.remaining} ensuite`
							: ''}
					</p>
					<h2 id="decision-title" class="rc-window__title">{decision.title}</h2>
				</div>
				{#if stamp}<Stamp label={stamp.label} tone={stamp.tone} land />{/if}
			</header>
			<div class="rc-window__body">
				<p id="decision-text" class="max-w-[64ch] text-[15px] leading-[22px]">{decision.text}</p>
				{#if decision.appointment}
					<p class="mt-3 font-semibold" data-testid="appointment-offer">{decision.appointment}</p>
				{/if}
				{#if decision.placement}
					{@const placement = decision.placement}
					<div class="mt-4 max-w-[560px]" data-testid="placement-offer">
						<ListTicket ticket={placement.ticket} />
						{#if !placement.headOpen && placement.headReason && placement.ticket.status === 'refused'}
							<p class="mt-1.5 text-sm text-muted">Motifs du refus : {placement.headReason}.</p>
						{/if}
					</div>
				{/if}
				{#if decision.report}
					<div class="mt-4 rounded-md border border-line bg-surface p-3">
						<p class="mb-1 text-sm font-semibold">{decision.report.title} — premier tour</p>
						<BallotReport report={decision.report} />
					</div>
				{/if}
				<div class="mt-5">
					{#if picking && decision.merge}
						{@const mergeChoice = decision.merge}
						<div class="mt-2" data-testid="merge-partners">
							<div class="flex flex-wrap items-baseline justify-between gap-2">
								<h3 class="font-display text-lg font-bold text-primary">
									À qui proposer la fusion ?
								</h3>
								<span class="text-xs text-muted">
									Une seule tentative : en cas de refus, vous repartez sans allié.
								</span>
							</div>
							<ul class="mt-3 grid gap-3 sm:grid-cols-2">
								{#each mergeChoice.partners as partner (partner.id)}
									<li
										class="flex flex-col gap-2 rounded-lg border bg-surface p-3 {partner.forbidden ||
										partner.warning
											? 'border-warning'
											: 'border-line'}"
										data-testid="merge-partner-{partner.id}"
									>
										<div>
											<p class="font-semibold">{partner.name}</p>
											<p class="text-xs text-muted tabular-nums">{partner.detail}</p>
										</div>
										<div class="flex flex-wrap gap-1.5 text-xs">
											<span class="flex items-center gap-1">
												Proximité <TierBadge
													label={partner.proximity}
													color={TONE_COLORS[partner.proximityTone]}
												/>
											</span>
											<span class="flex items-center gap-1">
												Accord <TierBadge
													label={partner.chance}
													color={TONE_COLORS[partner.chanceTone]}
												/>
											</span>
										</div>
										{#if partner.factors.length > 0}
											<ul class="flex flex-col gap-0.5 text-xs" aria-label="Facteurs de la réponse">
												{#each partner.factors as factor (factor.label)}
													<li
														class="flex items-center gap-1 {factor.favorable
															? 'text-positive'
															: 'text-danger'}"
													>
														{#if factor.favorable}
															<Check class="size-3" aria-hidden="true" />
														{:else}
															<X class="size-3" aria-hidden="true" />
														{/if}
														{factor.label}
													</li>
												{/each}
											</ul>
										{/if}
										{#if partner.forbidden}
											<p class="text-xs font-medium text-warning">{partner.forbidden}</p>
										{/if}
										{#if partner.warning}
											<p class="text-xs text-warning">{partner.warning}</p>
										{/if}
										<div class="mt-auto flex justify-end">
											<button
												type="button"
												class="rc-btn rc-btn--primary rc-btn--sm"
												disabled={disabled || !partner.available}
												onclick={() => onChoose(mergeChoice.choiceId, partner.id)}
											>
												Proposer la fusion
											</button>
										</div>
										{#if !partner.available && partner.reason}
											<p class="text-xs text-muted">{partner.reason}</p>
										{/if}
									</li>
								{/each}
							</ul>
							<button
								type="button"
								class="mt-4 flex items-center gap-1 text-sm text-primary underline"
								onclick={() => (picking = false)}
							>
								<ArrowLeft class="size-3.5" aria-hidden="true" /> Revenir aux choix
							</button>
						</div>
					{:else}
						<!-- Cartes de choix : titre, tendances en italique, ce que le choix touche (jamais le sens). -->
						<ul class="rc-choices">
							{#each decision.choices as choice, index (choice.id)}
								<li class="flex">
									<button
										type="button"
										class="rc-choice disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
										disabled={disabled || !choice.available}
										aria-describedby="choice-{choice.id}-details"
										aria-keyshortcuts={index < 9 ? String(index + 1) : undefined}
										onclick={() => choose(choice.id)}
									>
										<span class="rc-choice__title block pt-3.5 pr-10 pl-3.5 font-bold">
											{choice.label}
										</span>
										{#if index < 9}<kbd class="rc-choice__key font-sans" aria-hidden="true">
												{index + 1}
											</kbd>{/if}
										<span id="choice-{choice.id}-details" class="rc-choice__body !pt-2">
											{#if choice.touched.length > 0}
												<span class="sr-only">
													Touche : {choice.touched.map((entry) => entry.label).join(', ')}.
												</span>
											{/if}
											{#if choice.hints.length > 0}
												<span class="rc-choice__hint block">{choice.hints.join(' · ')}.</span>
											{/if}
											{#if choice.costs.length > 0}
												<span class="block text-xs text-danger">
													Coût certain : {choice.costs.join(', ')}.
												</span>
											{/if}
											{#if decision.advice && (decision.advice.choices[choice.id]?.length ?? 0) > 0}
												<span class="block text-xs text-muted" data-testid="advice-{choice.id}">
													Avis de {decision.advice.adviser}{decision.advice.quality === 'poor'
														? ', à prendre avec prudence'
														: ''} : {decision.advice.choices[choice.id]?.join(' ; ')}.
												</span>
											{/if}
											{#if !choice.available && choice.reason}
												<span class="block text-xs font-medium text-warning">
													Indisponible : {choice.reason}
												</span>
											{/if}
										</span>
										{#if choice.touched.length > 0}
											<span
												class="rc-choice__touch"
												aria-hidden="true"
												data-testid="touched-{choice.id}"
											>
												{#each choice.touched as entry (entry.identity)}
													<span class="rc-touch" use:tip={entry.label}>
														<ResourceIcon identity={entry.identity} size="lg" />
													</span>
												{/each}
											</span>
										{/if}
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
				{#if disabled}
					<p class="mt-4 text-sm text-danger">
						La dernière étape n’est pas sauvegardée : réglez la sauvegarde avant de décider.
					</p>
				{/if}
			</div>
		{/if}
	</div>
</dialog>
