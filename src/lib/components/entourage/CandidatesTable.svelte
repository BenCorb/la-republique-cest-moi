<script lang="ts">
	import { Check, Coffee, FileSearch, UserPlus } from '@lucide/svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import { tip } from '#lib/components/common/tip.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { CandidateView, HireOfferView } from '#lib/game/app/view/entourage.ts';

	/**
	 * Candidats d'un poste (playtest 0.3.0) : un tableau comparatif, une ligne par
	 * candidat (compétence, profil, demande, dossier et entretien), puis l'offre au
	 * candidat choisi : trois crans (basse, normale, généreuse, et sa
	 * contre-proposition s'il en a fait une), salaire et intérêt estimé du cran, un
	 * seul bouton « Faire l'offre ». Le candidat répond à la fin du trimestre.
	 */
	interface Props {
		session: GameSession;
		postId: string;
		postLabel: string;
		candidates: readonly CandidateView[];
		interviewActionId: string | null;
		vetActionId: string | null;
	}

	let { session, postId, postLabel, candidates, interviewActionId, vetActionId }: Props = $props();

	const STEP_LABELS: Readonly<Record<HireOfferView['offer'], string>> = {
		low: 'Basse',
		standard: 'Normale',
		generous: 'Généreuse',
		counter: 'Sa contre-proposition'
	};
	const toneClass = {
		good: 'text-positive',
		neutral: 'text-ink',
		warning: 'text-warning',
		danger: 'text-danger'
	} as const;

	/** Candidat choisi (brouillon d'interface) ; par défaut celui qui a une offre au plan. */
	let chosenId = $state<string | null>(null);
	/** Cran choisi par candidat (brouillon d'interface). */
	let steps = $state<Record<string, HireOfferView['offer']>>({});

	const selected = $derived(
		candidates.find((candidate) => candidate.characterId === chosenId) ??
			candidates.find((candidate) => candidate.planned) ??
			candidates[0] ??
			null
	);
	const offer = $derived.by((): HireOfferView | null => {
		if (!selected) return null;
		const planned = selected.offers.find((entry) => entry.planned);
		if (planned) return planned;
		const wanted = steps[selected.characterId] ?? (selected.counter ? 'counter' : 'standard');
		return (
			selected.offers.find((entry) => entry.offer === wanted) ??
			selected.offers.find((entry) => entry.offer === 'standard') ??
			selected.offers[0] ??
			null
		);
	});

	function traitsOf(candidate: CandidateView): string {
		const unknown = candidate.unknownTraits;
		return [
			...candidate.knownTraits,
			...(unknown > 0
				? [`${unknown} trait${unknown > 1 ? 's' : ''} inconnu${unknown > 1 ? 's' : ''}`]
				: [])
		].join(' · ');
	}

	function plan(actionId: string | null, candidate: CandidateView): void {
		if (!actionId) return;
		session.controller.addStep({ kind: 'action', id: actionId, target: candidate.characterId });
	}
</script>

<div class="flex flex-col gap-3">
	<table class="candidates" aria-describedby="candidates-{postId}-hint">
		<caption class="sr-only">Candidats au poste : {postLabel}</caption>
		<thead>
			<tr>
				<th scope="col">Candidat</th>
				<th scope="col">Compétence</th>
				<th scope="col" class="text-right">Demande<span class="sr-only"> par trimestre</span></th>
				<th scope="col"><span class="sr-only">Dossier et entretien</span></th>
			</tr>
		</thead>
		<tbody>
			{#each candidates as candidate (candidate.characterId)}
				{@const chosen = selected?.characterId === candidate.characterId}
				<tr
					class:chosen
					data-testid="candidate-{candidate.characterId}"
					onclick={() => (chosenId = candidate.characterId)}
				>
					<td>
						<label class="flex items-center gap-2">
							<input
								type="radio"
								class="accent-[var(--color-primary)]"
								name="candidate-{postId}"
								checked={chosen}
								onchange={() => (chosenId = candidate.characterId)}
							/>
							<span>
								<span class="block font-semibold text-ink">{candidate.name}</span>
								<span class="block text-xs text-muted">
									{[`${candidate.age} ans`, traitsOf(candidate)].filter(Boolean).join(' · ')}
								</span>
								{#if candidate.planned}
									<span class="block text-xs font-semibold text-positive">Offre prévue</span>
								{/if}
							</span>
						</label>
					</td>
					<td class="whitespace-nowrap">{candidate.competence.label}</td>
					<td class="text-right whitespace-nowrap tabular-nums">
						{candidate.asked.replace(/ par trimestre$/u, '')}
					</td>
					<td>
						<span class="flex items-center justify-end gap-1">
							{#if vetActionId}
								{#if candidate.hints !== null}
									<span class="state" use:tip={'Dossier vérifié'}>
										<FileSearch class="size-4" aria-hidden="true" /><Check
											class="size-3"
											aria-hidden="true"
										/><span class="sr-only">Dossier vérifié</span>
									</span>
								{:else if candidate.vetPlanned}
									<span class="state state--planned">
										<FileSearch class="size-4" aria-hidden="true" /> prévue<span class="sr-only">
											: vérification du dossier ce trimestre
										</span>
									</span>
								{:else}
									<button
										type="button"
										class="rc-btn rc-btn--ghost rc-btn--sm !px-2"
										disabled={!candidate.vettable}
										aria-label="Vérifier le dossier de {candidate.name}"
										use:tip={'Vérifier le dossier (références, indices)'}
										onclick={() => plan(vetActionId, candidate)}
									>
										<FileSearch class="size-4" aria-hidden="true" />
									</button>
									{#if !candidate.vettable && candidate.vetReason}<Tip
											text={candidate.vetReason}
											mark="icon"
										>
											<span class="sr-only">Pourquoi ?</span>
										</Tip>{/if}
								{/if}
							{/if}
							{#if interviewActionId}
								<button
									type="button"
									class="rc-btn rc-btn--ghost rc-btn--sm !px-2"
									disabled={!candidate.interviewable}
									aria-label="Prévoir un entretien approfondi avec {candidate.name}"
									use:tip={'Entretien approfondi'}
									onclick={() => plan(interviewActionId, candidate)}
								>
									<Coffee class="size-4" aria-hidden="true" />{#if candidate.interviews > 0}<span
											class="count"
										>
											{candidate.interviews}
										</span>{/if}
								</button>
								{#if !candidate.interviewable && candidate.interviewReason}<Tip
										text={candidate.interviewReason}
										mark="icon"
									>
										<span class="sr-only">Pourquoi ?</span>
									</Tip>{/if}
							{/if}
						</span>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="sr-only" id="candidates-{postId}-hint">
		Choisissez un candidat, puis le niveau de l’offre.
	</p>

	{#if selected && offer}
		{@const hire = { kind: 'action', id: offer.actionId, target: selected.characterId } as const}
		<section
			class="offer"
			aria-label="Offre à {selected.name}"
			data-testid="offer-panel-{selected.characterId}"
		>
			<div class="flex flex-wrap items-baseline justify-between gap-2">
				<h4 class="font-display text-base font-bold text-ink">Offre à {selected.name}</h4>
				<span class="text-xs text-muted">
					{selected.interviews > 0
						? `${selected.interviews} entretien${selected.interviews > 1 ? 's' : ''} approfondi${selected.interviews > 1 ? 's' : ''} mené${selected.interviews > 1 ? 's' : ''}`
						: 'Pas encore reçu en entretien approfondi'}{selected.interviewPlanned
						? ' · entretien prévu ce trimestre'
						: ''}
				</span>
			</div>
			<p class="text-sm text-muted italic">{selected.profile}</p>
			{#if selected.counter}
				<p class="text-xs font-medium text-warning" data-testid="counter-offer">
					{selected.counter}
				</p>
			{/if}
			{#if selected.hints !== null}
				<p class="text-xs" data-testid="hints">
					<span class="font-semibold">Références :</span>
					{selected.hints.length > 0
						? `on lui prête ${selected.hints.map((hint) => hint.toLowerCase()).join(', ')} (indices, à confirmer)`
						: 'rien de particulier à signaler, ce qui ne prouve rien'}
				</p>
			{/if}
			<div class="rc-seg self-start" role="group" aria-label="Niveau de l’offre">
				{#each selected.offers as entry (entry.actionId)}
					<button
						type="button"
						aria-pressed={entry.actionId === offer.actionId}
						disabled={selected.planned && !entry.planned}
						data-testid="offer-{entry.offer}"
						onclick={() => (steps[selected.characterId] = entry.offer)}
					>
						{STEP_LABELS[entry.offer]}
					</button>
				{/each}
			</div>
			<p class="text-sm">
				<span class="font-semibold text-ink tabular-nums">
					{offer.salary}
				</span>{#if offer.bonus}<span class="text-muted"> · {offer.bonus}</span>{/if}
				<span class="block text-xs font-semibold {toneClass[offer.interestTone]}">
					Intérêt estimé : {offer.interest.toLowerCase()}
				</span>
				{#if offer.reason && !offer.planned}
					<span class="block text-xs text-warning">{offer.reason}</span>
				{/if}
			</p>
			<div class="flex justify-end">
				<ProcedureButton
					label="Faire l’offre"
					icon={UserPlus}
					ariaLabel="{offer.label} à {selected.name}"
					subject="{offer.label} à {selected.name}"
					signed={offer.planned}
					addable={offer.addable}
					note="Réponse à la fin du trimestre."
					onsign={() => session.controller.addStep(hire)}
					oncancel={() => session.controller.cancelStep(hire)}
				/>
			</div>
		</section>
	{/if}
</div>

<style>
	/* Tableau comparatif : lignes sobres, la ligne choisie marquée d'un filet à gauche. */
	.candidates {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
	}
	.candidates th {
		padding: 0 10px 6px;
		border-bottom: 1px solid var(--color-line-strong);
		color: var(--color-muted);
		font-size: 12px;
		font-weight: 600;
		text-align: left;
	}
	.candidates td {
		padding: 8px 10px;
		border-bottom: 1px solid var(--color-line);
		vertical-align: middle;
	}
	.candidates tr.chosen td {
		background: var(--color-sidebar);
	}
	.candidates tr.chosen td:first-child {
		box-shadow: inset 3px 0 0 var(--color-primary);
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 0 6px;
		color: var(--color-positive);
		font-size: 12px;
		font-weight: 600;
	}
	.state--planned {
		color: var(--color-muted);
	}
	.count {
		margin-left: 4px;
		padding: 0 5px;
		border-radius: var(--radius-pill);
		background: var(--color-sidebar);
		font-size: 11px;
	}
	.offer {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 12px 14px;
		border: 1px solid var(--color-line);
		border-left: 3px solid var(--color-primary);
		border-radius: var(--radius-md);
		background: var(--color-surface);
	}
	.offer :global(.rc-seg button) {
		height: 30px;
		padding: 0 12px;
		font-size: 13px;
	}
	.offer :global(.rc-seg button:disabled) {
		opacity: 0.45;
	}
</style>
