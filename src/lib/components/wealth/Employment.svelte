<script lang="ts">
	import { BriefcaseBusiness, ChevronRight, Gavel, LogOut } from '@lucide/svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Emploi (B-10, D-05) : emploi en cours ou à venir, démission, offres reçues
	 * selon le parcours. Prendre une offre et démissionner sont des démarches,
	 * effectives au trimestre suivant (préavis d'un trimestre). Le composant ne
	 * décide rien : tout vient de `view.employment` et passe par le contrôleur.
	 * Gabarit B-21 : l'emploi et les offres en cartes ; la fiche de l'offre porte la
	 * description et les horaires à signer (bouton grisé, motif en ⓘ).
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
	let chosen = $state<string | null>(null);
	const offer = $derived(employment?.offers.find((entry) => entry.jobId === chosen) ?? null);
	/** Fiche de l'emploi actuel (refonte B-21) plutôt qu'une offre. */
	const CURRENT = 'current';
	const current = $derived(chosen === CURRENT ? (employment?.current ?? null) : null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function open(id: string): void {
		chosen = id;
		sheet?.show();
	}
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
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto shrink-0"
								aria-label="Voir l’emploi : {job.label}"
								data-testid="open-current-job"
								onclick={() => open(CURRENT)}
							>
								{#if !employment.leave}Voir{/if}<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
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
				{@const signed = offer.options.find((option) => option.planned) ?? null}
				<li data-testid="job-{offer.jobId}">
					<InfoCard
						theme={offer.sinecure ? 'var(--color-warning)' : 'var(--color-cat-money)'}
						icon={offer.sinecure ? Gavel : BriefcaseBusiness}
						price={offer.options.length > 1
							? `dès ${offer.options[0]!.salary}`
							: (offer.options[0]?.salary ?? null)}
						mark={signed ? 'Signée' : offer.sinecure ? 'Complaisance' : null}
						kicker="Offre d’emploi"
						title={offer.label}
						dim={!offer.options.some((option) => option.addable || option.planned)}
					>
						{#snippet foot()}
							<span class="text-xs text-muted tabular-nums">
								{offer.options.map((option) => option.time).join(' ou ')} pts
							</span>
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto shrink-0"
								aria-label="Voir l’offre : {offer.label}"
								data-testid="open-job-{offer.jobId}"
								onclick={() => open(offer.jobId)}
							>
								Voir<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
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
		<p class="flex items-center gap-1 text-sm text-muted">
			{busy
				? 'Un seul emploi à la fois : démissionnez d’abord pour en changer.'
				: 'Offres selon votre parcours, signées sans temps ; l’emploi commence au trimestre suivant.'}
			<Tip
				text="Temps réservé chaque trimestre comme un mandat, salaire fixe versé sur l’argent personnel. Une nomination au gouvernement met fin à l’emploi."
				mark="icon"
			>
				<span class="sr-only">Comment fonctionne un emploi</span>
			</Tip>
		</p>
		{#if employment.past.length > 0}
			<p class="text-xs text-muted">
				Emplois précédents : {employment.past.map((entry) => entry.text).join(' · ')}
			</p>
		{/if}
	</div>
	<Sheet
		bind:this={sheet}
		theme={(offer ?? current)?.sinecure ? 'var(--color-warning)' : 'var(--color-cat-money)'}
		icon={(offer ?? current)?.sinecure ? Gavel : BriefcaseBusiness}
		time={current?.time ?? null}
		price={current?.salary ?? null}
		mark={(offer ?? current)?.sinecure ? 'Complaisance' : null}
		kicker={offer ? `Offre d’emploi · ${offer.offeredTo}` : current ? 'Emploi actuel' : null}
		title={offer?.label ?? current?.label ?? ''}
		sub={offer?.description ?? null}
		testid="job-sheet"
		onclose={() => (chosen = null)}
	>
		{#if offer}
			<div class="flex flex-col gap-3 text-sm" data-testid="job-sheet-{offer.jobId}">
				<h4 class="rc-rubric !my-0">Horaires</h4>
				<ul class="flex flex-col gap-2">
					{#each offer.options as option (option.schedule)}
						<li class="flex flex-wrap items-center justify-between gap-2">
							<span>
								<b>{option.scheduleLabel}</b> · {option.time} points réservés par trimestre ·
								<span class="font-semibold text-positive">{option.salary}</span> par trimestre
							</span>
							<ProcedureButton
								label="Signer"
								ariaLabel="{option.label} : {offer.label}"
								subject="{offer.label}, {option.scheduleLabel.toLocaleLowerCase('fr')}"
								signed={option.planned}
								addable={option.addable}
								reason={option.planned ? null : option.reason}
								onsign={() => session.controller.addStep(option.step)}
								oncancel={() => session.controller.cancelStep(option.step)}
							/>
						</li>
					{/each}
				</ul>
				{#if offer.sinecure}
					<p class="text-warning">
						Un salaire sans travail visible : chaque année passée à ce poste laisse une trace que la
						justice pourrait qualifier d’emploi fictif.
					</p>
				{/if}
				<p class="text-xs text-muted">
					Démarche sans temps ; l’emploi commence au trimestre suivant la signature.
				</p>
			</div>
		{/if}
		{#if current}
			<div class="flex flex-col gap-2 text-sm" data-testid="current-job-sheet">
				<p>
					<b>{current.scheduleLabel}</b> · {current.time} points réservés par trimestre ·
					<span class="font-semibold text-positive">{current.salary}</span> net par trimestre
				</p>
				<p>{current.status}</p>
				{#if current.sinecure}
					<p class="text-warning">
						Un salaire sans travail visible : chaque année passée à ce poste laisse une trace que la
						justice pourrait qualifier d’emploi fictif.
					</p>
				{/if}
				{#if employment.leave?.planned}
					<p class="text-xs text-muted">Vous travaillez encore ce trimestre, libre au suivant.</p>
				{/if}
			</div>
		{/if}
		{#snippet foot()}
			{#if current && employment.leave}
				{@const leave = employment.leave}
				<span class="mr-auto">
					<ProcedureButton
						label={leave.label}
						icon={LogOut}
						subject="démission"
						signed={leave.planned}
						addable={leave.addable}
						onsign={() => session.controller.addStep(leave.step)}
						oncancel={() => session.controller.cancelStep(leave.step)}
					/>
				</span>
			{/if}
			<button type="button" class="rc-btn rc-btn--secondary ml-auto" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}
