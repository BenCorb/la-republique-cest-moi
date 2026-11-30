<script lang="ts">
	import {
		ClipboardList,
		OctagonExclamationPoint,
		Pencil,
		Pin,
		PinOff,
		Plus,
		Hourglass,
		Stamp as StampIcon,
		TriangleExclamationPoint,
		WandSparkles,
		X
	} from '@lucide/svelte';
	import TimeBar from '#lib/components/agenda/TimeBar.svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import { themeIdentity } from '#lib/components/common/identity.ts';
	import { pinLabel, reservedText } from '#lib/components/agenda/plan-segments.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Carnet du trimestre (P3-13, PT-P3-09-012) : sommaire opérationnel du plan,
	 * présent dans tous les onglets. Ordre, nom, temps, épingle et retrait par
	 * ligne, erreurs sur la ligne concernée, temps restant annoncé ; puis les
	 * « Démarches signées » (B-05), sans temps ni épingle, annulables. Le détail
	 * (ordre, prévisions, ajout) s'ouvre dans le panneau « Modifier le plan ».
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
</script>

{#if view && plan}
	<section class="flex flex-col gap-2" aria-labelledby="carnet-title" data-testid="plan-notebook">
		<h2 id="carnet-title" class="section-title flex items-center gap-2">
			<ClipboardList class="size-4" aria-hidden="true" /> Plan du trimestre
		</h2>
		<!-- Jauge de temps (même sablier que les cartes) : utilisé sur disponible, puis la barre par thème. -->
		<div class="flex items-center gap-2">
			<span
				class="flex items-center gap-1.5 rounded-full bg-surface py-1 pr-3 pl-2 text-res-time shadow-sm"
				title="{plan.timeRemaining} points de temps restants sur {plan.timeAvailable}"
			>
				<Hourglass class="size-5" strokeWidth={2.25} aria-hidden="true" />
				<span class="font-display text-xl leading-none font-bold tabular-nums">
					{plan.timeUsed}<span class="text-sm font-semibold text-muted">
						/ {plan.timeAvailable}
					</span>
				</span>
			</span>
			<span class="text-xs text-muted tabular-nums" aria-live="polite" data-testid="time-remaining">
				{plan.timeRemaining} restants
			</span>
		</div>
		<TimeBar {plan} />
		{#if plan.timeReserved > 0}
			<p class="text-xs text-muted" data-testid="time-reserved">
				{reservedText(plan)}
			</p>
		{/if}

		{#if plan.adjustments.length > 0}
			<div
				class="flex gap-2 rounded border border-dashed border-warning bg-risk-soft px-2.5 py-1.5 text-xs"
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

		{#if plan.steps.length === 0}
			<div
				class="flex items-center justify-between gap-2 rounded-lg border border-dashed border-line px-2.5 py-1.5"
			>
				<p class="text-sm text-muted">Aucune activité.</p>
				<button
					type="button"
					class="btn-secondary btn-small"
					disabled={locked}
					onclick={() => onEdit(true)}
				>
					<Plus class="size-3.5" aria-hidden="true" /> Ajouter une activité
				</button>
			</div>
		{:else}
			<ol class="flex flex-col gap-1.5" aria-label="Activités du trimestre">
				{#each plan.steps as step (step.index)}
					{@const identity = themeIdentity(step.theme)}
					{@const Icon = step.icon ? actionIcon(step.icon) : identity.icon}
					{@const error = step.issues[0]}
					<!-- Mini-carte : même grammaire que les cartes de l'agenda. -->
					<li
						class="flex items-center gap-2 rounded-lg border-2 bg-surface py-1 pr-1 pl-1 shadow-sm {error
							? 'border-danger'
							: 'border-line'}"
						data-testid="notebook-step"
					>
						<span
							class="grid size-8 shrink-0 place-items-center rounded-md text-surface"
							style:background={identity.color}
							aria-hidden="true"
						>
							<Icon class="size-4.5" />
						</span>
						<div class="min-w-0 flex-1">
							{#if step.group}
								<p
									class="truncate text-[9px] leading-tight font-bold tracking-wider uppercase"
									style:color={identity.color}
								>
									{step.group}
								</p>
							{/if}
							<p
								class="truncate font-display text-[13px] leading-tight font-bold text-primary"
								title={step.label}
							>
								{step.kind === 'purchase' ? 'Achat : ' : ''}{step.label}
							</p>
							{#if error}
								<p class="flex items-start gap-1 text-[11px] leading-tight text-danger">
									<OctagonExclamationPoint class="mt-px size-3 shrink-0" aria-hidden="true" />
									{error}
								</p>
							{/if}
						</div>
						<span
							class="flex shrink-0 items-center gap-0.5 rounded-full bg-canvas px-1.5 py-0.5 text-res-time"
							title="{step.timeCost} points de temps"
						>
							<Hourglass class="size-3" strokeWidth={2.25} aria-hidden="true" />
							<span class="font-display text-xs leading-none font-bold tabular-nums">
								{step.timeCost}
							</span>
							<span class="sr-only">points de temps</span>
						</span>
						{#if step.kind === 'action' && step.pinnable}
							<button
								type="button"
								class="grid size-6 shrink-0 place-items-center rounded hover:bg-sidebar disabled:opacity-50 {step.pinned
									? 'text-primary'
									: 'text-muted'}"
								aria-label={pinLabel(step).aria}
								aria-pressed={step.pinned}
								title={pinLabel(step).title}
								disabled={locked}
								onclick={() => session.controller.togglePin(step.index)}
							>
								<Pin class="size-3.5 {step.pinned ? 'fill-current' : ''}" aria-hidden="true" />
							</button>
						{:else if step.kind === 'action'}
							<span
								class="grid size-6 shrink-0 place-items-center text-muted opacity-50"
								title={pinLabel(step).title}
								data-testid="pin-off-{step.index}"
							>
								<PinOff class="size-3.5" aria-hidden="true" />
								<span class="sr-only">{pinLabel(step).aria}</span>
							</span>
						{/if}
						<button
							type="button"
							class="grid size-6 shrink-0 place-items-center rounded text-muted hover:bg-sidebar hover:text-danger disabled:opacity-50"
							aria-label="Retirer « {step.label} »"
							title="Retirer"
							disabled={locked}
							onclick={() => session.controller.removeStep(step.index)}
						>
							<X class="size-3.5" aria-hidden="true" />
						</button>
					</li>
				{/each}
			</ol>
		{/if}

		<section
			class="flex flex-col gap-1 border-t border-dashed border-line pt-2"
			aria-labelledby="demarches-title"
			data-testid="plan-procedures"
		>
			<h3 id="demarches-title" class="flex items-center gap-1.5 text-xs font-semibold uppercase">
				<StampIcon class="size-3.5" aria-hidden="true" /> Démarches signées · {plan.procedures
					.length}
			</h3>
			{#if plan.procedures.length === 0}
				<p class="text-xs text-muted">Aucune ce trimestre.</p>
			{:else}
				<ul class="flex flex-col gap-1.5" aria-label="Démarches signées">
					{#each plan.procedures as step (step.index)}
						{@const error = step.issues[0]}
						<!-- Démarche signée : tampon posé, sans temps. -->
						<li
							class="flex flex-col gap-1 rounded-lg border-2 border-dashed bg-surface px-2 py-1.5 {error
								? 'border-danger'
								: 'border-line'}"
							data-testid="notebook-procedure"
						>
							<div class="flex items-center gap-2">
								<Stamp label="Signé" tone="positive" />
								<span class="min-w-0 flex-1 truncate text-sm font-semibold" title={step.label}>
									{step.label}
								</span>
								<button
									type="button"
									class="grid size-6 shrink-0 place-items-center rounded text-muted hover:bg-sidebar hover:text-danger disabled:opacity-50"
									aria-label="Annuler « {step.label} »"
									title="Annuler"
									disabled={locked}
									onclick={() => session.controller.removeStep(step.index)}
								>
									<X class="size-3.5" aria-hidden="true" />
								</button>
							</div>
							{#if step.chips.length > 0}
								<div class="flex flex-wrap gap-1">
									{#each step.chips.slice(0, 3) as chip, index (index)}
										<EffectChip {chip} />
									{/each}
								</div>
							{/if}
							{#if error}
								<p class="flex items-start gap-1 text-xs text-danger">
									<OctagonExclamationPoint class="mt-0.5 size-3 shrink-0" aria-hidden="true" />
									{error}
								</p>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			<p class="text-[11px] text-muted">Sans temps, appliquées avant les activités.</p>
		</section>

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

		<button type="button" class="btn-secondary w-full" onclick={() => onEdit(false)}>
			<Pencil class="size-4" aria-hidden="true" /> Modifier le plan
		</button>
	</section>
{/if}
