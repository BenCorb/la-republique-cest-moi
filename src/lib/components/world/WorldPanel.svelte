<script lang="ts">
	import { Crown, LogOut, Plus } from '@lucide/svelte';
	import ProcedureButton from '../common/ProcedureButton.svelte';
	import StatBar from '#lib/components/common/StatBar.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import InstitutionsCard from './InstitutionsCard.svelte';

	/**
	 * Monde politique (P2-01), découpé en parties pour les onglets (D-02) : contexte
	 * national, étiquette du joueur (onglet Politique), partis et intentions de vote,
	 * institutions. L'adhésion et le départ s'ajoutent au plan, comme une action.
	 */
	interface Props {
		session: GameSession;
		part: 'context' | 'affiliation' | 'parties' | 'institutions';
	}

	let { session, part }: Props = $props();
	const view = $derived(session.snapshot.view);
	const world = $derived(view?.world ?? null);
</script>

{#if world}
	<div class="flex flex-col gap-5">
		{#if part === 'context'}
			<section class="card" aria-labelledby="contexte-title">
				<h2 id="contexte-title" class="section-title">Contexte national</h2>
				<p class="mt-2 text-sm">
					Gouvernement conduit par <span class="font-semibold">{world.governingParty}</span>.
				</p>
				<p class="mt-1 text-sm" data-testid="executive">
					Président de la République : <span class="font-semibold">
						{world.executive.president}
					</span>
					· Premier ministre : <span class="font-semibold">{world.executive.primeMinister}</span>
					{#if world.executive.cohabitation}
						<span class="text-warning"> · cohabitation</span>
					{/if}
					<span class="text-muted"> · {world.executive.nextPresidential}</span>
				</p>
				<p class="mt-1 text-sm" data-testid="era">
					Époque : <span class="font-semibold">{world.era.label}</span>
					<span class="text-muted">— {world.era.description}</span>
				</p>
				<div class="mt-3 grid gap-4 md:grid-cols-3">
					{#each world.indicators as indicator (indicator.id)}
						<StatBar name={indicator.name} gauge={indicator.gauge} />
					{/each}
				</div>
			</section>
		{/if}

		{#if part === 'affiliation'}
			<section class="card" aria-labelledby="situation-politique-title">
				<h2 id="situation-politique-title" class="section-title">Votre étiquette</h2>
				<p class="mt-2 text-sm" data-testid="affiliation">{world.affiliation}</p>
				{#if world.leave}
					{@const leave = world.leave}
					<div class="mt-2">
						<ProcedureButton
							label="Rendre sa carte"
							icon={LogOut}
							signed={leave.planned}
							addable={leave.addable}
							reason={leave.reason}
							note="Départ à la fin du trimestre."
							onsign={() => session.controller.addStep({ kind: 'action', id: leave.actionId })}
							oncancel={() => session.controller.cancelStep({ kind: 'action', id: leave.actionId })}
						/>
					</div>
				{:else if world.joinActionId}
					<p class="mt-1 text-xs text-muted">
						Adhérer : démarche sans temps{world.joinCosts.length > 0
							? `, ${world.joinCosts.join(', ')}`
							: ''}, signée depuis La France › Partis ; elle s’applique à la résolution du
						trimestre.
					</p>
				{/if}
			</section>
		{/if}

		{#if part === 'parties'}
			<section aria-labelledby="partis-title">
				<h2 id="partis-title" class="section-title">Partis et intentions de vote</h2>
				<ul class="mt-3 grid gap-3 xl:grid-cols-2">
					{#each world.parties as party (party.id)}
						<li class="card flex flex-col gap-2" data-testid="party-{party.id}">
							<div class="flex items-start justify-between gap-3">
								<div>
									<h3 class="font-serif text-base">
										{party.name} <span class="text-sm text-muted">({party.acronym})</span>
									</h3>
									<p class="text-xs text-muted">{party.family}</p>
								</div>
								<span
									class="shrink-0 rounded bg-sidebar px-2 py-0.5 text-sm font-semibold tabular-nums"
								>
									≈ {party.share} %
								</span>
							</div>
							<div
								class="h-1.5 rounded-full bg-sidebar"
								role="meter"
								aria-label="Intentions de vote, {party.name}"
								aria-valuemin={0}
								aria-valuemax={100}
								aria-valuenow={party.share}
								aria-valuetext="environ {party.share} %"
							>
								<div class="h-1.5 rounded-full bg-primary" style:width="{party.share}%"></div>
							</div>
							<p class="text-sm">{party.description}</p>
							<p class="text-sm">Direction : <span class="font-medium">{party.leader}</span></p>
							<p class="text-xs text-muted">{party.positions.join(' · ')}</p>
							<div class="mt-auto flex flex-wrap items-center justify-end gap-2">
								{#if party.governing}
									<span
										class="mr-auto inline-flex items-center gap-1 text-xs font-semibold text-primary"
									>
										<Crown class="size-3.5" aria-hidden="true" /> Au gouvernement
									</span>
								{/if}
								{#if party.member}
									<span class="text-xs font-semibold">Votre parti</span>
								{:else if world.joinActionId && (party.joinPlanned || !world.leave)}
									{@const join = {
										kind: 'action',
										id: world.joinActionId,
										target: party.id
									} as const}
									<ProcedureButton
										label="Adhérer"
										icon={Plus}
										ariaLabel="Adhérer au {party.name}"
										subject="adhésion au {party.name}"
										signed={party.joinPlanned}
										addable={party.joinable}
										reason={party.joinReason}
										onsign={() => session.controller.addStep(join)}
										oncancel={() => session.controller.cancelStep(join)}
									/>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if part === 'institutions'}
			<InstitutionsCard {session} institutions={world.institutions} />
		{/if}
	</div>
{/if}
