<script lang="ts">
	import { tip } from '#lib/components/common/tip.ts';
	import {
		Briefcase,
		Hourglass,
		Landmark,
		OctagonExclamationPoint,
		Pin,
		PinOff,
		Plus,
		SquarePen,
		TriangleExclamationPoint,
		WandSparkles,
		X
	} from '@lucide/svelte';
	import TimeBar from '#lib/components/agenda/TimeBar.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import { slideIntoPlan } from '#lib/components/common/motion.ts';
	import { identityOf, themeIdentity } from '#lib/components/common/identity.ts';
	import { pinLabel, planSegments, reservedText } from '#lib/components/agenda/plan-segments.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import UpcomingBallots from './UpcomingBallots.svelte';

	/**
	 * Carnet du trimestre (P3-13, redesign B-21) : sommaire du plan, présent dans
	 * tous les onglets. Sablier des points libres, mini-cartes dans l'ordre (épingle
	 * et retrait au survol, erreur sur la carte), temps réservé, place libre ; puis
	 * les « Démarches signées » (B-05) tamponnées, les scrutins à venir (B-30), la fin
	 * de trimestre prévue (stress, santé) et « Modifier le plan » pour l'ordre et les
	 * prévisions.
	 */
	interface Props {
		session: GameSession;
		onEdit: (focusSearch: boolean) => void;
	}

	let { session, onEdit }: Props = $props();
	const view = $derived(session.snapshot.view);
	const plan = $derived(view?.plan);
	/** Modifications fermées pendant l'accélération ou une décision bloquante. */
	const locked = $derived(view?.phase !== 'planning');
	/** Temps réservé (mandats, emploi) : mini-cartes hachurées après les activités. */
	const reserved = $derived(plan ? planSegments(plan).filter((segment) => segment.reserved) : []);
</script>

{#if view && plan}
	<section class="flex flex-col gap-4" aria-labelledby="carnet-title" data-testid="plan-notebook">
		<h2 id="carnet-title" class="rc-section__title">Plan du trimestre</h2>
		<!-- Sablier (B-21) : points libres, puis la barre par thème. -->
		<div class="rc-timeplan {plan.timeRemaining < 0 ? 'rc-timeplan--over' : ''}">
			<div class="rc-timeplan__head">
				<span class="rc-timeplan__glass" aria-hidden="true">
					<Hourglass class="size-6" />
				</span>
				<span
					class="rc-timeplan__left tabular-nums"
					aria-live="polite"
					data-testid="time-remaining"
				>
					{plan.timeRemaining}<small>points libres sur {plan.timeAvailable}</small>
				</span>
			</div>
			<TimeBar {plan} />
			{#if plan.timeReserved > 0}
				<p class="sr-only" data-testid="time-reserved">{reservedText(plan)}</p>
			{/if}
		</div>

		{#if plan.adjustments.length > 0}
			<div
				class="flex gap-2 rounded-md border border-dashed border-warning bg-risk-soft px-2.5 py-1.5 text-xs"
				role="status"
				data-testid="plan-adjustments"
			>
				<WandSparkles class="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden="true" />
				<div>
					<p class="font-semibold">Plan ajusté</p>
					<ul>
						{#each plan.adjustments as adjustment, index (index)}
							<li>{adjustment}</li>
						{/each}
					</ul>
				</div>
			</div>
		{/if}

		<!-- Mini-cartes (B-21) : activités dans l'ordre, temps réservé hachuré, place libre. -->
		<ol class="rc-minis" aria-label="Activités du trimestre">
			{#each plan.steps as step (step.index)}
				{@const identity = themeIdentity(step.theme)}
				{@const Icon = step.icon ? actionIcon(step.icon) : identity.icon}
				{@const error = step.issues[0]}
				{@const drawn = step.kind === 'action' && !step.pinnable && !step.contextual}
				<li
					class="rc-mini group {step.pinned ? 'rc-mini--pinned' : ''} {drawn
						? 'rc-mini--drawn'
						: ''} {error ? '!border-danger !shadow-[0_0_0_1px_var(--color-danger)]' : ''}"
					style:--theme={identity.color}
					data-testid="notebook-step"
					in:slideIntoPlan
					use:tip={error ? `${step.label} — ${error}` : step.label}
				>
					<span class="rc-mini__band" aria-hidden="true">
						<span class="rc-mini__time">
							<Hourglass class="size-[11px]" />{step.timeCost}
						</span>
						<span class="rc-ico"><Icon class="size-5" /></span>
					</span>
					<span class="rc-mini__title" lang="fr">
						{step.kind === 'purchase' ? 'Achat : ' : ''}{step.label}
					</span>
					<span class="sr-only">
						, {step.timeCost} points de temps{step.pinned ? ', épinglée' : ''}{error
							? `. Erreur : ${error}`
							: ''}
					</span>
					{#if error}
						<OctagonExclamationPoint
							class="absolute bottom-1 left-1 size-3.5 text-danger"
							aria-hidden="true"
						/>
					{/if}
					{#if step.pinned}
						<span class="rc-mini__pin group-focus-within:invisible group-hover:invisible">
							<Pin class="size-3 fill-current" aria-hidden="true" />
						</span>
					{/if}
					<!-- Épingle et retrait : au survol ou au focus, sans quitter le carnet. -->
					<span
						class="rc-mini__tools opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
					>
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
							<span
								class="rc-mini__tool opacity-50"
								use:tip={pinLabel(step).title}
								data-testid="pin-off-{step.index}"
							>
								<PinOff class="size-3" aria-hidden="true" />
								<span class="sr-only">{pinLabel(step).aria}</span>
							</span>
						{/if}
						<button
							type="button"
							class="rc-mini__tool hover:!text-danger"
							aria-label="Retirer « {step.label} »"
							use:tip={`Retirer`}
							disabled={locked}
							onclick={() => session.controller.removeStep(step.index)}
						>
							<X class="size-3" aria-hidden="true" />
						</button>
					</span>
				</li>
			{/each}
			{#each reserved as segment (segment.key)}
				<li
					class="rc-mini rc-mini--reserved"
					style:--theme="var(--color-cat-institution)"
					use:tip={`${segment.label} : ${segment.points} points`}
				>
					<span class="rc-mini__band" aria-hidden="true">
						<span class="rc-mini__time">
							<Hourglass class="size-[11px]" />{segment.points}
						</span>
						<span class="rc-ico">
							{#if segment.key === 'employed'}<Briefcase class="size-5" />{:else}<Landmark
									class="size-5"
								/>{/if}
						</span>
					</span>
					<span class="rc-mini__title">{segment.key === 'employed' ? 'Emploi' : 'Mandats'}</span>
					<span class="sr-only">: {segment.points} points réservés</span>
				</li>
			{/each}
			{#if plan.timeRemaining > 0}
				<li>
					<button
						type="button"
						class="rc-mini rc-mini--empty h-full w-full hover:bg-surface"
						disabled={locked}
						aria-label="Ajouter une activité ({plan.timeRemaining} points libres)"
						onclick={() => onEdit(true)}
					>
						<Plus class="size-[18px]" aria-hidden="true" />
						{plan.timeRemaining} pts libres
					</button>
				</li>
			{/if}
		</ol>
		{#if plan.steps.length === 0}
			<p class="-mt-2 text-xs text-muted">Aucune activité.</p>
		{/if}

		<section aria-labelledby="demarches-title" data-testid="plan-procedures">
			<h3 id="demarches-title" class="rc-rubric !mt-0">
				Démarches signées<span class="sr-only">{` · ${plan.procedures.length}`}</span>
			</h3>
			{#if plan.procedures.length === 0}
				<p class="text-xs text-muted">
					Aucune ce trimestre. Sans temps, appliquées avant les activités.
				</p>
			{:else}
				<ul class="flex flex-col gap-2" aria-label="Démarches signées">
					{#each plan.procedures as step (step.index)}
						{@const error = step.issues[0]}
						<!-- Pièce de dossier : papier de note et tampon « Signé ». -->
						<li
							class="relative flex flex-col gap-1 rounded-md border bg-paper-note py-2.5 pr-20 pl-3 text-[13px] leading-[18px] {error
								? 'border-danger'
								: 'border-line'}"
							data-testid="notebook-procedure"
						>
							<span class="min-w-0">{step.label}</span>
							{#if error}
								<span class="flex items-start gap-1 text-xs text-danger">
									<OctagonExclamationPoint class="mt-0.5 size-3 shrink-0" aria-hidden="true" />
									{error}
								</span>
							{/if}
							<span class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
								<span class="rc-stamp rc-stamp--institution !text-xs">Signé</span>
								<button
									type="button"
									class="grid size-6 place-items-center rounded-full text-muted hover:bg-sidebar hover:text-danger disabled:opacity-50"
									aria-label="Annuler « {step.label} »"
									use:tip={`Annuler`}
									disabled={locked}
									onclick={() => session.controller.removeStep(step.index)}
								>
									<X class="size-3.5" aria-hidden="true" />
								</button>
							</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<UpcomingBallots calendar={view.career.calendar} />

		{#if view.phase === 'planning'}
			{@const stress = plan.stressAfter.value}
			{@const healthNow = view.health.value}
			{@const healthAfter = Math.round((plan.healthAfter.min + plan.healthAfter.max) / 2)}
			<section aria-labelledby="forecast-title">
				<h3 id="forecast-title" class="rc-rubric !mt-0">Fin de trimestre prévue</h3>
				<dl class="grid grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-1.5 text-[13px]">
					{@render forecastRow(
						'player.stress',
						'Stress',
						view.stress.value,
						stress,
						String(stress),
						stress > view.stress.value
					)}
					{@render forecastRow(
						'player.health',
						'Santé',
						healthNow,
						healthAfter,
						plan.healthAfter.min === plan.healthAfter.max
							? String(plan.healthAfter.min)
							: `${plan.healthAfter.min}–${plan.healthAfter.max}`,
						healthAfter < healthNow
					)}
				</dl>
			</section>
		{/if}

		{#each plan.issues as issue, index (index)}
			<p class="text-xs font-medium text-danger">Erreur : {issue}</p>
		{/each}
		{#if plan.warnings.length > 0}
			<p class="flex items-start gap-1 text-xs text-warning">
				<TriangleExclamationPoint class="mt-0.5 size-3 shrink-0" aria-hidden="true" />
				<span>
					{plan.warnings[0]}{plan.warnings.length > 1
						? ` (et ${plan.warnings.length - 1} autre${plan.warnings.length > 2 ? 's' : ''})`
						: ''}
				</span>
			</p>
		{/if}

		<button type="button" class="rc-btn rc-btn--secondary w-full" onclick={() => onEdit(false)}>
			<SquarePen class="size-[18px]" aria-hidden="true" /> Modifier le plan
		</button>
	</section>
{/if}

{#snippet forecastRow(
	identity: string,
	label: string,
	now: number,
	after: number,
	afterText: string,
	worse: boolean
)}
	{@const resolved = identityOf(identity)}
	<dt class="flex" style:color={resolved?.color}>
		{#if resolved}<resolved.icon class="size-4" aria-hidden="true" />{/if}
		<span class="sr-only">{label}</span>
	</dt>
	<dd class="contents">
		<span
			class="rc-gauge"
			style:--res={resolved?.color}
			style:--v={Math.min(now, after)}
			style:--g={Math.max(now, after)}
			aria-hidden="true"
		>
			<span class="rc-gauge__ghost"></span>
			<span class="rc-gauge__fill"></span>
		</span>
		<b
			class="whitespace-nowrap tabular-nums {worse
				? 'text-danger'
				: after === now
					? 'text-ink'
					: 'text-positive'}"
		>
			{now} → {afterText}
		</b>
	</dd>
{/snippet}
