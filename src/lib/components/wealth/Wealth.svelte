<script lang="ts">
	import { Gem, Minus, Plus, Scale } from '@lucide/svelte';
	import ResourceIcon from '#lib/components/common/ResourceIcon.svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import ProcedureList from '#lib/components/common/ProcedureList.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Patrimoine (DESIGN.md §4.6, P3-02) : valeur nette séparée des liquidités, train
	 * de vie, biens possédés avec valeur, revenu et revente, biens achetables. Tout
	 * est payé sur l'argent personnel, jamais sur le budget politique.
	 */
	interface Props {
		session: GameSession;
		/**
		 * Carte d'onglet (B-19) : valeur nette seule (résumé, sans cadre), le reste
		 * (train de vie, emprunts, biens, investir) en détail, ou tout.
		 */
		part?: 'summary' | 'detail' | 'all';
	}

	let { session, part = 'all' }: Props = $props();
	const view = $derived(session.snapshot.view);
	const wealth = $derived(view?.wealth ?? null);
</script>

{#if view && wealth}
	<div class="grid gap-5">
		<div class="flex flex-col gap-6">
			{#if part !== 'detail'}
				<section class={part === 'summary' ? '' : 'card'} aria-labelledby="networth-title">
					<h2 id="networth-title" class={part === 'summary' ? 'sr-only' : 'section-title'}>
						Valeur nette
					</h2>
					<dl class="grid grid-cols-3 gap-3 {part === 'summary' ? '' : 'mt-3'}">
						<div class="rounded border border-line p-3">
							<dt class="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase">
								<ResourceIcon identity="personalCashCents" size="sm" /> Argent personnel
							</dt>
							<dd class="mt-1 text-xl font-semibold tabular-nums">{wealth.cash}</dd>
						</div>
						<div class="rounded border border-line p-3">
							<dt class="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase">
								<Gem class="size-3.5 text-res-cash" aria-hidden="true" /> Biens
							</dt>
							<dd class="mt-1 text-xl font-semibold tabular-nums">{wealth.assetsValue}</dd>
						</div>
						<div class="rounded border border-primary/40 bg-primary/5 p-3">
							<dt class="flex items-center gap-1.5 text-xs font-semibold text-primary uppercase">
								<Scale class="size-3.5" aria-hidden="true" /> Total
							</dt>
							<dd class="mt-1 text-xl font-semibold tabular-nums" data-testid="net-worth">
								{wealth.netWorth}
							</dd>
						</div>
					</dl>
					<p class="mt-2 text-xs text-muted">
						Le budget politique n’en fait pas partie. La valeur des biens évolue chaque trimestre
						avec la conjoncture et un peu de hasard.
					</p>
				</section>
			{/if}
			{#if part !== 'summary'}
				<section class="card flex flex-col gap-2" aria-labelledby="lifestyle-title">
					<h2 id="lifestyle-title" class="section-title">Train de vie</h2>
					<p class="text-sm">
						<span class="font-medium" data-testid="lifestyle">{wealth.lifestyle.label}</span>
						— {wealth.lifestyle.cost} par trimestre.
					</p>
					<p class="text-sm text-muted">{wealth.lifestyle.description}</p>
					<p class="text-xs text-muted">
						Payé avant tout le reste sur l’argent personnel. Faute de fonds, retour au train de vie
						le plus sobre, avec du stress en prime.
					</p>
					<div class="flex flex-wrap gap-x-4 gap-y-2">
						{#each wealth.lifestyleActions as action (action.id)}
							{#if !action.outOfReach}
								{@const step = { kind: 'action', id: action.id } as const}
								<ProcedureButton
									label={action.label}
									signed={action.planned > 0}
									addable={action.addable}
									reason={action.planned > 0 ? null : action.reason}
									onsign={() => session.controller.addStep(step)}
									oncancel={() => session.controller.cancelStep(step)}
								/>
							{/if}
						{/each}
					</div>
					<p class="text-xs text-muted">Démarche sans temps, appliquée à la fin du trimestre.</p>
				</section>

				<!-- Emprunts (B-09) : prêts en cours, puis démarches pour emprunter. -->
				<section class="card flex flex-col gap-3" aria-labelledby="loans-title">
					<h2 id="loans-title" class="section-title">Emprunts</h2>
					{#if wealth.loans.length > 0}
						<ul class="flex flex-col gap-2" data-testid="loans">
							{#each wealth.loans as loan (loan.key)}
								<li class="rounded border border-line p-3">
									<p class="text-sm font-medium">{loan.label}</p>
									<p class="text-xs text-muted">{loan.detail}</p>
								</li>
							{/each}
						</ul>
					{:else}
						<p class="text-sm text-muted">Aucun prêt en cours.</p>
					{/if}
					<p class="text-xs text-muted">
						Échéances prélevées chaque trimestre sur l’argent personnel. Une échéance impayée coûte
						une pénalité, du stress et la confiance des milieux d’affaires ; à la troisième, la
						banque saisit votre bien le moins cher.
					</p>
					<ProcedureList {session} groupId="loans" />
				</section>

				<section aria-labelledby="assets-title">
					<h2 id="assets-title" class="section-title">Vos biens</h2>
					{#if wealth.owned.length === 0}
						<p class="mt-2 text-sm text-muted">Aucun bien pour l’instant.</p>
					{:else}
						<ul class="mt-3 grid gap-2" data-testid="assets">
							{#each wealth.owned as asset (asset.instanceId)}
								<li class="card flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
									<span class="font-medium">{asset.label}</span>
									<span class="text-sm tabular-nums">Valeur : {asset.value}</span>
									<span class="text-sm text-muted">
										{asset.lost
											? 'Perte totale'
											: asset.income === null
												? 'Rapporte à partir du trimestre prochain'
												: `Revenu : ${asset.income} par trimestre`}
									</span>
									<span class="text-xs text-muted">acquis au {asset.acquired}</span>
									{#if asset.sale.step}
										{@const sale = asset.sale.step}
										<div class="ml-auto">
											<ProcedureButton
												label="Vendre ({asset.proceeds})"
												icon={Minus}
												ariaLabel="Vendre : {asset.label}, pour {asset.proceeds}"
												subject="vente de {asset.label}"
												signed={asset.sale.planned}
												addable={asset.sale.addable}
												reason={asset.sale.reason}
												onsign={() => session.controller.addStep(sale)}
												oncancel={() => session.controller.cancelStep(sale)}
											/>
										</div>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
				</section>

				<section aria-labelledby="offers-title">
					<h2 id="offers-title" class="section-title">Investir</h2>
					<ul class="mt-3 grid gap-3 2xl:grid-cols-2">
						{#each wealth.offers as offer (offer.id)}
							<li class="card flex flex-col gap-2" data-testid="offer-{offer.id}">
								<h3 class="font-serif text-base">{offer.label}</h3>
								<p class="text-sm text-muted">{offer.description}</p>
								<ul class="flex flex-wrap gap-1.5 text-xs" aria-label="Conditions">
									{#each offer.costs as cost (cost)}
										<li
											class="rounded-full border border-cost-line bg-cost-soft px-2 py-0.5 text-danger"
										>
											Prix : {cost}
										</li>
									{/each}
									<li
										class="rounded-full border px-2 py-0.5 {offer.upkeep.length > 0
											? 'border-risk-line bg-risk-soft text-warning'
											: 'border-line text-muted'}"
									>
										Charges : {offer.upkeep.length > 0 ? offer.upkeep.join(', ') : 'aucune'}
									</li>
									{#each offer.effects as effect (effect)}
										<li
											class="rounded-full border border-gain-line bg-gain-soft px-2 py-0.5 text-positive"
										>
											{effect}
										</li>
									{/each}
									<li class="rounded-full border border-line px-2 py-0.5 text-muted">
										Possédés : {offer.owned} / {offer.maxOwned}
									</li>
								</ul>
								<div class="mt-auto flex flex-col gap-2">
									{#if offer.reason}
										<p class="text-xs text-warning" id="reason-{offer.id}">{offer.reason}</p>
									{/if}
									<button
										type="button"
										class="btn-secondary btn-small self-end"
										disabled={!offer.addable}
										aria-label="Planifier l’achat « {offer.label} »"
										aria-describedby={offer.reason ? `reason-${offer.id}` : undefined}
										onclick={() => session.controller.addStep({ kind: 'purchase', id: offer.id })}
									>
										<Plus class="size-3.5" aria-hidden="true" /> Planifier l’achat
									</button>
								</div>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		</div>
	</div>
{/if}
