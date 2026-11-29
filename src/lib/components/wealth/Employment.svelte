<script lang="ts">
	import { BriefcaseBusiness, Gavel, LogOut } from '@lucide/svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Emploi (B-10, D-05) : emploi en cours ou à venir, démission, offres reçues
	 * selon le parcours. Prendre une offre et démissionner sont des démarches,
	 * effectives au trimestre suivant (préavis d'un trimestre). Le composant ne
	 * décide rien : tout vient de `view.employment` et passe par le contrôleur.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const employment = $derived(session.snapshot.view?.employment ?? null);
	/** Une place est prise (emploi en cours, ou offre signée ce trimestre) : un seul motif, en tête. */
	const busy = $derived(
		employment !== null &&
			((employment.current !== null &&
				!employment.current.ending &&
				!(employment.leave?.planned ?? false)) ||
				employment.signedJobId !== null)
	);
</script>

{#if employment}
	<div class="flex flex-col gap-3">
		{#if employment.current}
			{@const job = employment.current}
			<div
				class="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-canvas px-3 py-2.5"
				data-testid="current-job"
			>
				<span
					class="grid size-9 shrink-0 place-items-center rounded-md bg-cat-money text-surface"
					aria-hidden="true"
				>
					<BriefcaseBusiness class="size-5" />
				</span>
				<div class="min-w-0 flex-1">
					<p class="font-semibold">{job.label}</p>
					<p class="text-xs text-muted">
						{job.scheduleLabel} · {job.time} points réservés par trimestre · {job.salary} net par trimestre
						· {job.status}.
					</p>
					{#if job.sinecure}
						<p class="mt-1 text-xs text-warning">
							Un salaire sans travail visible : chaque année passée à ce poste laisse une trace que
							la justice pourrait qualifier d’emploi fictif.
						</p>
					{/if}
				</div>
				{#if employment.leave}
					{@const leave = employment.leave}
					<ProcedureButton
						label={leave.label}
						icon={LogOut}
						subject="démission"
						signed={leave.planned}
						addable={leave.addable}
						reason={leave.reason}
						note="Vous travaillez encore ce trimestre, libre au suivant."
						onsign={() => session.controller.addStep(leave.step)}
						oncancel={() => session.controller.cancelStep(leave.step)}
					/>
				{/if}
			</div>
		{:else if employment.inGovernment}
			<p class="text-sm text-muted">Un membre du gouvernement n’exerce aucun emploi.</p>
		{:else}
			<p class="text-sm text-muted">
				Sans emploi : les missions ponctuelles de « Métier et revenus » restent ouvertes dans
				l’agenda.
			</p>
		{/if}

		{#if employment.offers.length > 0}
			<section class="flex flex-col gap-2" aria-labelledby="job-offers-title">
				<h3 id="job-offers-title" class="text-[11px] font-bold tracking-wider text-muted uppercase">
					Offres selon votre parcours
				</h3>
				<p class="text-xs text-muted">
					Démarches sans temps : l’emploi commence au trimestre suivant la signature.
					{#if busy}Un seul emploi à la fois : pour en changer, donnez d’abord votre démission.{/if}
				</p>
				<ul class="grid gap-2 @lg:grid-cols-2 @4xl:grid-cols-3" data-testid="job-offers">
					{#each employment.offers as offer (offer.jobId)}
						<li
							class="flex flex-col gap-1.5 rounded-lg border bg-surface p-2.5 text-sm {offer.sinecure
								? 'border-risk-line'
								: 'border-line'}"
							data-testid="job-{offer.jobId}"
						>
							<div class="flex flex-wrap items-center justify-between gap-1">
								<span
									class="inline-flex items-center rounded-sm bg-sidebar px-1.5 text-[10px] leading-4 font-bold tracking-wider text-muted uppercase"
								>
									{offer.offeredTo}
								</span>
								{#if offer.sinecure}
									<span
										class="inline-flex items-center gap-0.5 rounded-sm bg-risk-soft px-1.5 text-[10px] leading-4 font-bold tracking-wider text-warning uppercase"
									>
										<Gavel class="size-3" aria-hidden="true" /> Complaisance
									</span>
								{/if}
							</div>
							<h4 class="leading-tight font-semibold text-primary">{offer.label}</h4>
							<p class="line-clamp-2 text-xs text-muted" title={offer.description}>
								{offer.description}
							</p>
							{#if offer.sinecure}
								<p class="text-xs text-warning">
									Peu d’heures, beaucoup d’argent : on parlera d’emploi fictif.
								</p>
							{/if}
							<ul class="mt-auto flex flex-col gap-1.5 border-t border-line pt-1.5">
								{#each offer.options as option (option.schedule)}
									<li class="flex flex-wrap items-center justify-between gap-2">
										<span class="text-xs tabular-nums">
											<span class="font-semibold">{option.scheduleLabel}</span> · {option.time} pts ·
											{option.salary}
										</span>
										<ProcedureButton
											label={option.label}
											ariaLabel="{option.label} : {offer.label}"
											subject="{offer.label}, {option.scheduleLabel.toLocaleLowerCase('fr')}"
											signed={option.planned}
											addable={option.addable}
											reason={busy ? null : option.reason}
											onsign={() => session.controller.addStep(option.step)}
											oncancel={() => session.controller.cancelStep(option.step)}
										/>
									</li>
								{/each}
							</ul>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<p class="text-xs text-muted">
			Temps réservé chaque trimestre comme un mandat, salaire fixe versé sur l’argent personnel. Une
			nomination au gouvernement met fin à l’emploi.
		</p>
		{#if employment.past.length > 0}
			<p class="text-xs text-muted">
				Emplois précédents : {employment.past.map((entry) => entry.text).join(' · ')}
			</p>
		{/if}
	</div>
{/if}
