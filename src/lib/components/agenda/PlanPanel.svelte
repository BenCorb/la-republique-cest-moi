<script lang="ts">
	import { tip } from '#lib/components/common/tip.ts';
	import { ArrowLeft, ArrowRight, Hourglass, Pin, PinOff, WandSparkles, X } from '@lucide/svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import HelpTip from '#lib/components/common/HelpTip.svelte';
	import StatBar from '#lib/components/common/StatBar.svelte';
	import { themeIdentity } from '#lib/components/common/identity.ts';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import { pinLabel, reservedText } from '#lib/components/agenda/plan-segments.ts';
	import TimeBar from './TimeBar.svelte';
	import { describeHealth } from '#lib/game/app/format.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Plan du trimestre (DESIGN.md §4.3, redesign B-21) : sablier des points libres,
	 * barre de temps segmentée par thème (temps des mandats hachuré), ordre
	 * d'exécution en mini-cartes numérotées, démarches tamponnées, prévisions et
	 * avertissements. Aucun passage
	 * du temps : le plan n'est validé que par « Trimestre suivant ».
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
	const plan = $derived(view?.plan);
	/** Modifications fermées hors de la préparation du trimestre (décision bloquante, fin). */
	const locked = $derived(view?.phase !== 'planning');

	const healthForecast = $derived(
		plan ? Math.round((plan.healthAfter.min + plan.healthAfter.max) / 2) : null
	);
</script>

{#if view && plan}
	<section class="flex flex-col gap-4" aria-label="Plan du trimestre">
		<div class="rc-timeplan {plan.timeRemaining < 0 ? 'rc-timeplan--over' : ''}">
			<div class="rc-timeplan__head">
				<span class="rc-timeplan__glass" aria-hidden="true"><Hourglass class="size-6" /></span>
				<span class="rc-timeplan__left tabular-nums">
					{plan.timeRemaining}<small>points libres sur {plan.timeAvailable}</small>
				</span>
				<span class="ml-auto">
					<HelpTip topic="plan du trimestre">
						Chaque activité ne vaut que pour ce trimestre. Épinglez celles à répéter chaque
						trimestre ; les achats ne se répètent jamais. Une activité devenue impossible est
						retirée du plan.
					</HelpTip>
				</span>
			</div>
			<TimeBar {plan} legend />
			{#if plan.timeReserved > 0}
				<p class="sr-only">{reservedText(plan)}</p>
			{/if}
		</div>

		{#if plan.adjustments.length > 0}
			<div
				class="flex gap-2 rounded-md border border-dashed border-warning bg-risk-soft px-3 py-2 text-sm"
				role="status"
			>
				<WandSparkles class="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
				<div>
					<p class="font-semibold">Plan ajusté</p>
					<ul class="mt-1 text-xs">
						{#each plan.adjustments as adjustment, index (index)}
							<li>{adjustment}</li>
						{/each}
					</ul>
				</div>
			</div>
		{/if}

		<section aria-labelledby="plan-order-title">
			<h3 id="plan-order-title" class="rc-rubric !mt-0">Ordre d’exécution</h3>
			{#if plan.steps.length === 0}
				<p class="text-sm text-muted">
					Aucune action planifiée. Un trimestre sans action est possible : le temps passe, les
					charges et la production aussi.
				</p>
			{:else}
				<!-- Mini-cartes numérotées (B-21) : ← → déplacent la carte, l'épingle la répète. -->
				<ol class="flex flex-wrap gap-x-3 gap-y-4" aria-label="Étapes du plan">
					{#each plan.steps as step, position (step.index)}
						{@const identity = themeIdentity(step.theme)}
						{@const Icon = step.icon ? actionIcon(step.icon) : identity.icon}
						{@const drawn = step.kind === 'action' && !step.pinnable && !step.contextual}
						<li class="flex flex-col items-center gap-1">
							<span class="text-xs font-bold text-muted tabular-nums" aria-hidden="true">
								{position + 1}
							</span>
							<div
								class="rc-mini !h-[140px] !w-[105px] {step.pinned ? 'rc-mini--pinned' : ''} {drawn
									? 'rc-mini--drawn'
									: ''} {step.issues.length > 0 ? '!border-danger' : ''}"
								style:--theme={identity.color}
								use:tip={[step.label, ...step.details].join(' · ')}
							>
								<span class="rc-mini__band !h-14" aria-hidden="true">
									<span class="rc-mini__time">
										<Hourglass class="size-[11px]" />{step.timeCost}
									</span>
									<span class="rc-ico !translate-x-0 !translate-y-2.5">
										<Icon class="size-6" />
									</span>
								</span>
								<span class="rc-mini__title !text-[13px] !leading-4">
									{step.kind === 'purchase' ? 'Achat : ' : ''}{step.label}
								</span>
								<span class="rc-mini__tools">
									{#if step.kind === 'action' && step.pinnable}
										<button
											type="button"
											class="rc-mini__tool {step.pinned ? '!text-primary' : ''}"
											aria-label={pinLabel(step).aria}
											aria-pressed={step.pinned}
											use:tip={pinLabel(step).title}
											disabled={locked}
											onclick={() => session.controller.togglePin(step.index)}
										>
											<Pin class="size-3 {step.pinned ? 'fill-current' : ''}" aria-hidden="true" />
										</button>
									{:else if step.kind === 'action'}
										<span class="rc-mini__tool opacity-50" use:tip={pinLabel(step).title}>
											<PinOff class="size-3" aria-hidden="true" />
											<span class="sr-only">{pinLabel(step).aria}</span>
										</span>
									{/if}
									<button
										type="button"
										class="rc-mini__tool hover:!text-danger"
										aria-label="Retirer « {step.label} »"
										disabled={locked}
										onclick={() => session.controller.removeStep(step.index)}
									>
										<X class="size-3" aria-hidden="true" />
									</button>
								</span>
							</div>
							<span class="flex gap-1">
								<button
									type="button"
									class="rc-mini__tool disabled:opacity-40"
									aria-label="Monter « {step.label} »"
									disabled={locked || position === 0}
									onclick={() => session.controller.moveStep(step.index, -1)}
								>
									<ArrowLeft class="size-3" aria-hidden="true" />
								</button>
								<button
									type="button"
									class="rc-mini__tool disabled:opacity-40"
									aria-label="Descendre « {step.label} »"
									disabled={locked || position === plan.steps.length - 1}
									onclick={() => session.controller.moveStep(step.index, 1)}
								>
									<ArrowRight class="size-3" aria-hidden="true" />
								</button>
							</span>
							<span class="sr-only">
								{step.timeCost} points de temps. {step.chips.map((chip) => chip.text).join(', ')}
							</span>
						</li>
					{/each}
				</ol>
				{#each plan.steps.filter((step) => step.issues.length > 0 || step.note) as step (step.index)}
					{#each step.issues as issue, issueIndex (issueIndex)}
						<p class="mt-2 text-xs font-medium text-danger">{step.label} — erreur : {issue}</p>
					{/each}
					{#if step.note}<p class="mt-2 text-xs text-primary">{step.label} : {step.note}</p>{/if}
				{/each}
			{/if}
		</section>

		{#if plan.procedures.length > 0}
			<section aria-labelledby="sheet-procedures-title" data-testid="sheet-procedures">
				<h3 id="sheet-procedures-title" class="rc-rubric !mt-0">
					Démarches signées · {plan.procedures.length}
				</h3>
				<ul class="flex flex-col gap-2" aria-label="Démarches signées">
					{#each plan.procedures as step (step.index)}
						<li
							class="relative flex flex-col gap-1 rounded-md border bg-paper-note py-2.5 pr-28 pl-3 text-sm {step
								.issues.length > 0
								? 'border-danger'
								: 'border-line'}"
						>
							<span class="font-semibold">{step.label}</span>
							{#if step.chips.length > 0}
								<span class="flex flex-wrap gap-1">
									{#each step.chips as chip, chipIndex (chipIndex)}
										<EffectChip {chip} />
									{/each}
								</span>
							{/if}
							{#each step.issues as issue, issueIndex (issueIndex)}
								<span class="text-xs font-medium text-danger">Erreur : {issue}</span>
							{/each}
							<span class="absolute top-2 right-2 flex items-center gap-2">
								<span class="rc-stamp rc-stamp--institution !text-xs">Signé</span>
								<button
									type="button"
									class="rc-btn rc-btn--ghost rc-btn--sm"
									aria-label="Annuler « {step.label} »"
									disabled={locked}
									onclick={() => session.controller.removeStep(step.index)}
								>
									Annuler
								</button>
							</span>
						</li>
					{/each}
				</ul>
				<p class="mt-1 text-xs text-muted">
					Sans temps ; appliquées à la résolution du trimestre, avant les activités. Jamais
					reconduites.
				</p>
			</section>
		{/if}

		{#each plan.issues as issue, index (index)}
			<p class="text-sm font-medium text-danger">Erreur : {issue}</p>
		{/each}

		<section aria-labelledby="plan-forecast-title">
			<h3 id="plan-forecast-title" class="rc-rubric !mt-0">Fin de trimestre prévue</h3>
			{#if plan.changeChips.length > 0}
				<div class="mb-3 flex flex-wrap gap-1">
					{#each plan.changeChips as chip, index (index)}
						<EffectChip {chip} />
					{/each}
				</div>
			{/if}
			<div class="grid gap-3">
				<StatBar
					name="Stress"
					gauge={view.stress}
					identity="player.stress"
					forecast={plan.stressAfter.value}
					size="compact"
				/>
				<StatBar
					name="Santé"
					gauge={view.health}
					identity="player.health"
					forecast={healthForecast}
					size="compact"
				/>
			</div>
			<p class="sr-only">
				Stress en fin de trimestre : {plan.stressAfter.value}, {plan.stressAfter.label}. Santé en
				fin de trimestre : {plan.healthAfter.min === plan.healthAfter.max
					? plan.healthAfter.max
					: `${plan.healthAfter.min} à ${plan.healthAfter.max}`}, {describeHealth(
					plan.healthAfter.min
				).label}.
			</p>
			<p class="mt-2 text-xs text-muted">
				Fourchettes certaines ; les effets marqués d’un dé sont tirés à la validation.
			</p>
		</section>

		{#each plan.warnings as warning, index (index)}
			<p class="rounded-md border border-l-4 border-warning bg-surface px-3 py-2 text-sm">
				<span class="font-semibold text-warning">Attention :</span>
				{warning}
			</p>
		{/each}
	</section>
{/if}
