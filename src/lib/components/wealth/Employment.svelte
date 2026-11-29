<script lang="ts">
	import { BriefcaseBusiness, LogOut } from '@lucide/svelte';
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
	<div class="flex flex-col gap-4">
		<section class="card flex flex-col gap-2" aria-labelledby="job-title">
			<h2 id="job-title" class="section-title">Votre emploi</h2>
			{#if employment.current}
				{@const job = employment.current}
				<div class="rounded border border-line p-3" data-testid="current-job">
					<p class="flex items-center gap-2 text-sm font-medium">
						<BriefcaseBusiness class="size-4 text-primary" aria-hidden="true" />
						{job.label}
					</p>
					<p class="mt-1 text-xs text-muted">
						{job.scheduleLabel} · {job.time} points réservés par trimestre · {job.salary} net par trimestre
					</p>
					<p class="mt-1 text-xs text-muted">{job.status}.</p>
					{#if job.sinecure}
						<p class="mt-1 text-xs text-warning">
							Un salaire sans travail visible : chaque année passée à ce poste laisse une trace que
							la justice pourrait qualifier d’emploi fictif.
						</p>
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
			{#if employment.leave}
				{@const leave = employment.leave}
				<div>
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
				</div>
			{/if}
			<p class="text-xs text-muted">
				Temps réservé chaque trimestre comme un mandat, salaire fixe versé sur l’argent personnel.
				Une nomination au gouvernement met fin à l’emploi.
			</p>
		</section>

		{#if employment.offers.length > 0}
			<section aria-labelledby="job-offers-title">
				<h2 id="job-offers-title" class="section-title">Offres reçues</h2>
				<p class="mt-1 text-xs text-muted">
					Démarches sans temps : l’emploi commence au trimestre suivant la signature.
					{#if busy}Un seul emploi à la fois : pour en changer, donnez d’abord votre démission.{/if}
				</p>
				<ul class="mt-3 grid gap-3 2xl:grid-cols-2" data-testid="job-offers">
					{#each employment.offers as offer (offer.jobId)}
						<li class="card flex flex-col gap-2" data-testid="job-{offer.jobId}">
							<h3 class="font-serif text-base">{offer.label}</h3>
							<p class="text-sm text-muted">{offer.description}</p>
							<p class="text-xs text-muted">
								Offert à : {offer.offeredTo.toLocaleLowerCase('fr')}.
							</p>
							{#if offer.sinecure}
								<p class="text-xs text-warning">
									Emploi de complaisance : beaucoup d’argent pour peu de temps, et une trace
									d’emploi fictif.
								</p>
							{/if}
							<ul class="mt-auto flex flex-col gap-2">
								{#each offer.options as option (option.schedule)}
									<li class="flex flex-wrap items-center justify-between gap-2">
										<span class="text-xs tabular-nums">
											<span class="font-semibold">{option.scheduleLabel}</span> · {option.time} pts ·
											{option.salary} par trimestre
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

		{#if employment.past.length > 0}
			<section aria-labelledby="job-past-title">
				<h2 id="job-past-title" class="section-title">Emplois précédents</h2>
				<ul class="mt-2 flex flex-col gap-1 text-xs text-muted">
					{#each employment.past as entry (entry.key)}
						<li>{entry.text}</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{/if}
