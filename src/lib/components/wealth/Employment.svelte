<script lang="ts">
	import { BriefcaseBusiness, Gavel, LogOut } from '@lucide/svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Emploi (B-10, D-05) : emploi en cours ou à venir, démission, offres reçues
	 * selon le parcours. Prendre une offre et démissionner sont des démarches,
	 * effectives au trimestre suivant (préavis d'un trimestre). Le composant ne
	 * décide rien : tout vient de `view.employment` et passe par le contrôleur.
	 * Gabarit B-21 : l'emploi et les offres en cartes, horaires en boutons de pied.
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
		<ul class="rc-hand" data-testid="job-offers">
			{#if employment.current}
				{@const job = employment.current}
				<li data-testid="current-job">
					<InfoCard
						theme="var(--color-cat-money)"
						icon={BriefcaseBusiness}
						time={job.time}
						price={job.salary}
						mark={job.sinecure ? 'Complaisance' : job.scheduleLabel}
						kicker="Emploi actuel"
						title={job.label}
						hint="{job.label} · {job.scheduleLabel} · {job.time} points réservés par trimestre · {job.salary} net par trimestre · {job.status}."
					>
						<span class="sr-only">{job.time} points réservés par trimestre.</span>
						{job.status}
						{#snippet foot()}
							{#if employment.leave}
								{@const leave = employment.leave}
								<ProcedureButton
									label={leave.label}
									icon={LogOut}
									subject="démission"
									signed={leave.planned}
									addable={leave.addable}
									onsign={() => session.controller.addStep(leave.step)}
									oncancel={() => session.controller.cancelStep(leave.step)}
								/>
							{/if}
						{/snippet}
					</InfoCard>
				</li>
			{:else}
				<li>
					<InfoCard
						theme="var(--color-cat-money)"
						icon={BriefcaseBusiness}
						title="Sans emploi"
						slot
					>
						{employment.inGovernment
							? 'Un membre du gouvernement n’exerce aucun emploi.'
							: 'Les missions de « Métier et revenus » restent dans l’agenda.'}
					</InfoCard>
				</li>
			{/if}
			{#each employment.offers as offer (offer.jobId)}
				{@const reasons = busy
					? []
					: offer.options.flatMap((option) => (option.reason ? [option.reason] : []))}
				<li data-testid="job-{offer.jobId}">
					<InfoCard
						theme={offer.sinecure ? 'var(--color-warning)' : 'var(--color-cat-money)'}
						icon={offer.sinecure ? Gavel : BriefcaseBusiness}
						price={offer.options.length > 1
							? `dès ${offer.options[0]!.salary}`
							: (offer.options[0]?.salary ?? null)}
						mark={offer.sinecure ? 'Complaisance' : null}
						kicker={offer.offeredTo}
						title={offer.label}
						dim={!offer.options.some((option) => option.addable || option.planned)}
						hint="{offer.description}{reasons.length > 0 ? ` · ${reasons.join(' · ')}` : ''}"
					>
						{#snippet foot()}
							<span class="flex flex-col items-start gap-1">
								{#each offer.options as option (option.schedule)}
									<span class="flex items-center gap-1.5 text-xs">
										<ProcedureButton
											label="{option.scheduleLabel} · {option.time}"
											ariaLabel="{option.label} : {offer.label}"
											subject="{offer.label}, {option.scheduleLabel.toLocaleLowerCase('fr')}"
											signed={option.planned}
											addable={option.addable}
											onsign={() => session.controller.addStep(option.step)}
											oncancel={() => session.controller.cancelStep(option.step)}
										/>
									</span>
								{/each}
							</span>
						{/snippet}
					</InfoCard>
				</li>
			{/each}
		</ul>

		{#if employment.current?.sinecure}
			<p class="text-xs text-warning">
				Un salaire sans travail visible : chaque année passée à ce poste laisse une trace que la
				justice pourrait qualifier d’emploi fictif.
			</p>
		{/if}
		{#if employment.leave?.planned}
			<p class="text-xs text-muted">Vous travaillez encore ce trimestre, libre au suivant.</p>
		{/if}
		<p class="text-xs text-muted">
			{#if employment.offers.length > 0}
				Offres selon votre parcours : démarches sans temps, l’emploi commence au trimestre suivant
				la signature (temps réservé en points, salaire par trimestre).
				{#if busy}Un seul emploi à la fois : pour en changer, donnez d’abord votre démission.{/if}
			{/if}
			Temps réservé chaque trimestre comme un mandat, salaire fixe versé sur l’argent personnel. Une nomination
			au gouvernement met fin à l’emploi.
		</p>
		{#if employment.past.length > 0}
			<p class="text-xs text-muted">
				Emplois précédents : {employment.past.map((entry) => entry.text).join(' · ')}
			</p>
		{/if}
	</div>
{/if}
