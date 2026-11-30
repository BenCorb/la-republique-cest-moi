<script lang="ts">
	import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, X } from '@lucide/svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import ResourceIcon from '#lib/components/common/ResourceIcon.svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import TierBadge from '#lib/components/common/TierBadge.svelte';
	import BallotReport from '#lib/components/career/BallotReport.svelte';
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
		/** Résultat du choix qui vient d'être fait, à présenter avant toute suite. */
		outcome: OutcomeView | null;
		disabled: boolean;
		onChoose: (choiceId: string, target?: string) => void;
		onContinue: () => void;
	}

	let { decision, outcome, disabled, onChoose, onContinue }: Props = $props();
	let dialog: HTMLDialogElement | undefined = $state();
	let continueButton: HTMLButtonElement | undefined = $state();
	let showDetail = $state(false);
	/** Choix de la liste partenaire ouvert (B-15). */
	let picking = $state(false);

	const TONE_COLORS = {
		good: 'var(--color-positive)',
		neutral: 'var(--color-res-time)',
		warning: 'var(--color-warning)',
		danger: 'var(--color-danger)'
	} as const;

	function choose(choiceId: string): void {
		if (decision?.merge && decision.merge.choiceId === choiceId) {
			picking = true;
			return;
		}
		onChoose(choiceId);
	}

	// Une nouvelle décision repart de la liste des choix.
	$effect(() => {
		void decision?.instanceId;
		picking = false;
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
		if (dialog && !dialog.open) dialog.showModal();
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
	class="m-auto max-h-[90dvh] w-[min(44rem,92vw)] overflow-y-auto rounded-lg border border-line bg-surface p-0 text-ink shadow-lg backdrop:bg-ink/50"
	oncancel={(event) => event.preventDefault()}
>
	{#if outcome}
		<div
			class="flex items-center justify-between gap-3 border-b border-line bg-sidebar px-6 py-3 text-xs tracking-wide text-muted uppercase"
		>
			<span>Résultat · {outcome.dateLabel}</span>
			<Stamp label="Décidé" tone="positive" />
		</div>
		<div class="p-6" data-testid="decision-outcome">
			<p class="text-xs tracking-wide text-muted uppercase">{outcome.title}</p>
			<h2 id="decision-title" class="mt-1 font-display text-xl font-bold text-primary">
				{quoteLabel(outcome.choice)}
			</h2>
			<p id="decision-text" class="mt-3 leading-relaxed">{outcome.text}</p>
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
			<div class="mt-6 flex justify-end">
				<button bind:this={continueButton} type="button" class="btn-primary" onclick={onContinue}>
					{decision ? 'Décision suivante' : 'Continuer'}
					<ArrowRight class="size-4" aria-hidden="true" />
				</button>
			</div>
		</div>
	{:else if decision}
		<div
			class="border-b border-line bg-sidebar px-6 py-3 text-xs tracking-wide text-muted uppercase"
		>
			Décision attendue{decision.remaining > 0 ? ` · encore ${decision.remaining} ensuite` : ''}
		</div>
		<div class="p-6">
			<h2 id="decision-title" class="font-display text-2xl font-bold text-primary">
				{decision.title}
			</h2>
			<p id="decision-text" class="mt-3 leading-relaxed">{decision.text}</p>
			{#if decision.appointment}
				<p class="mt-3 font-semibold" data-testid="appointment-offer">{decision.appointment}</p>
			{/if}
			{#if decision.report}
				<div class="mt-4 rounded-md border border-line p-3">
					<p class="mb-1 text-sm font-semibold">{decision.report.title} — premier tour</p>
					<BallotReport report={decision.report} />
				</div>
			{/if}
			{#if picking && decision.merge}
				{@const mergeChoice = decision.merge}
				<div class="mt-6" data-testid="merge-partners">
					<div class="flex flex-wrap items-baseline justify-between gap-2">
						<h3 class="font-display text-lg font-bold text-primary">À qui proposer la fusion ?</h3>
						<span class="text-xs text-muted">
							Une seule tentative : en cas de refus, vous repartez sans allié.
						</span>
					</div>
					<ul class="mt-3 grid gap-3 sm:grid-cols-2">
						{#each mergeChoice.partners as partner (partner.id)}
							<li
								class="flex flex-col gap-2 rounded-lg border p-3 {partner.forbidden ||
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
										class="btn-primary"
										disabled={disabled || !partner.available}
										title={partner.reason ?? undefined}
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
				<ul class="mt-6 flex flex-col gap-3">
					{#each decision.choices as choice (choice.id)}
						<li>
							<button
								type="button"
								class="w-full rounded-lg border border-line px-4 py-3 text-left hover:border-primary hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:border-line disabled:hover:bg-surface"
								disabled={disabled || !choice.available}
								aria-describedby="choice-{choice.id}-details"
								onclick={() => choose(choice.id)}
							>
								<span class="flex items-start justify-between gap-3">
									<span class="font-semibold">{choice.label}</span>
									<!-- Ce que le choix touche (piste UI 7) : quoi, jamais le sens ni le montant. -->
									{#if choice.touched.length > 0}
										<span
											class="flex shrink-0 items-center gap-1 pt-0.5"
											aria-hidden="true"
											data-testid="touched-{choice.id}"
										>
											{#each choice.touched as entry (entry.identity)}
												<span title={entry.label}>
													<ResourceIcon identity={entry.identity} disc size="xs" />
												</span>
											{/each}
										</span>
									{/if}
								</span>
								<span id="choice-{choice.id}-details" class="mt-1 block text-sm text-muted">
									{#if choice.touched.length > 0}
										<span class="sr-only">
											Touche : {choice.touched.map((entry) => entry.label).join(', ')}.
										</span>
									{/if}
									{#if choice.hints.length > 0}
										Tendances : {choice.hints.join(' · ')}.
									{/if}
									{#if choice.costs.length > 0}
										<span class="block">Coût certain : {choice.costs.join(', ')}.</span>
									{/if}
									{#if decision.advice && (decision.advice.choices[choice.id]?.length ?? 0) > 0}
										<span class="block text-xs" data-testid="advice-{choice.id}">
											Avis de {decision.advice.adviser}{decision.advice.quality === 'poor'
												? ' (à prendre avec prudence)'
												: ''} : {decision.advice.choices[choice.id]?.join(' ; ')}.
										</span>
									{/if}
									{#if !choice.available && choice.reason}
										<span class="block font-medium text-warning">
											Indisponible : {choice.reason}
										</span>
									{/if}
								</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			{#if disabled}
				<p class="mt-4 text-sm text-danger">
					La dernière étape n’est pas sauvegardée : réglez la sauvegarde avant de décider.
				</p>
			{/if}
		</div>
	{/if}
</dialog>
