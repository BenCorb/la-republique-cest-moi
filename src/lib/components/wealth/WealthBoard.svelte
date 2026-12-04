<script lang="ts">
	import { costPrice } from '#lib/components/common/price.ts';
	import { ChevronRight, Gem, HandCoins, House, Minus, Plus, Sofa } from '@lucide/svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import ProcedureCards from '#lib/components/common/ProcedureCards.svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	/**
	 * Patrimoine en cartes (refonte B-21) : la ligne de la valeur nette, puis une
	 * rangée « train de vie, biens possédés, prêts en cours, emprunter » et le
	 * tableau « investir » (audit B-21 : on compare prix et rendements). Chaque carte
	 * ou ligne ouvre sa fiche (changer de train de vie,
	 * vendre, acheter) ; boutons grisés avec leur motif en ⓘ. Tout est payé sur
	 * l'argent personnel, jamais sur le budget politique.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const wealth = $derived(session.snapshot.view?.wealth ?? null);
	type Chosen =
		| { kind: 'lifestyle' }
		| { kind: 'loans' }
		| { kind: 'asset'; id: string }
		| { kind: 'offer'; id: string }
		| null;
	let chosen = $state<Chosen>(null);
	const chosenId = $derived(chosen && 'id' in chosen ? chosen.id : null);
	const asset = $derived(
		chosen?.kind === 'asset'
			? (wealth?.owned.find((entry) => entry.instanceId === chosenId) ?? null)
			: null
	);
	const offer = $derived(
		chosen?.kind === 'offer'
			? (wealth?.offers.find((entry) => entry.id === chosenId) ?? null)
			: null
	);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function open(next: NonNullable<Chosen>): void {
		chosen = next;
		sheet?.show();
	}

	const THEME = 'var(--color-res-cash)';
	/** Montant seul d'un coût (« Argent personnel − 10 000 € » → « 10 000 € »), pour la pastille. */
	const amount = (cost: string | undefined): string | null => (cost ? costPrice(cost) : null);
	const lifestyleSigned = $derived(wealth?.lifestyleActions.some((action) => action.planned > 0));
	const sheetTitle = $derived(
		chosen?.kind === 'lifestyle'
			? (wealth?.lifestyle.label ?? '')
			: chosen?.kind === 'loans'
				? 'Prêts en cours'
				: (asset?.label ?? offer?.label ?? '')
	);
</script>

{#if wealth}
	<p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
		<span>Argent personnel <b class="text-ink tabular-nums">{wealth.cash}</b></span>
		<span aria-hidden="true">·</span>
		<span>Biens <b class="text-ink tabular-nums">{wealth.assetsValue}</b></span>
		<span aria-hidden="true">·</span>
		<span>
			Valeur nette <b class="text-ink tabular-nums" data-testid="net-worth">{wealth.netWorth}</b>
			<Tip
				text="Le budget politique n’en fait pas partie. La valeur des biens évolue chaque trimestre avec la conjoncture et un peu de hasard."
				mark="icon"
			>
				<span class="sr-only">À propos de la valeur nette</span>
			</Tip>
		</span>
	</p>

	<ProcedureCards
		{session}
		groupId="loans"
		label="Train de vie, biens et prêts"
		theme={THEME}
		icon={HandCoins}
	>
		{#snippet lead()}
			<li>
				<InfoCard
					theme={THEME}
					icon={Sofa}
					price={wealth.lifestyle.cost}
					mark={lifestyleSigned ? 'Changement signé' : null}
					kicker="Train de vie"
					title={wealth.lifestyle.label}
					testid="lifestyle-card"
				>
					<span class="sr-only" data-testid="lifestyle">{wealth.lifestyle.label}</span>
					{#snippet foot()}
						<button
							type="button"
							class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
							aria-label="Changer de train de vie"
							data-testid="open-wealth-lifestyle"
							onclick={() => open({ kind: 'lifestyle' })}
						>
							Changer<ChevronRight class="size-3.5" aria-hidden="true" />
						</button>
					{/snippet}
				</InfoCard>
			</li>
			{#each wealth.owned as entry (entry.instanceId)}
				<li data-testid="asset-{entry.instanceId}">
					<InfoCard
						theme={THEME}
						icon={House}
						price={entry.value}
						mark={entry.sale.planned ? 'Vente signée' : entry.lost ? 'Perte totale' : null}
						kicker="Bien · acquis au {entry.acquired}"
						title={entry.label}
					>
						{entry.lost
							? 'Perte totale'
							: entry.income === null
								? 'Rapporte au trimestre prochain'
								: `${entry.income} par trimestre`}
						{#snippet foot()}
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
								aria-label="Voir le bien : {entry.label}"
								data-testid="open-wealth-asset-{entry.instanceId}"
								onclick={() => open({ kind: 'asset', id: entry.instanceId })}
							>
								<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
						{/snippet}
					</InfoCard>
				</li>
			{/each}
			{#if wealth.loans.length > 0}
				<li data-testid="loans">
					<InfoCard
						theme={THEME}
						icon={HandCoins}
						kicker="Emprunts"
						title="{wealth.loans.length} prêt{wealth.loans.length > 1 ? 's' : ''} en cours"
					>
						Échéances prélevées sur l’argent personnel
						{#snippet foot()}
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
								aria-label="Voir les prêts en cours"
								data-testid="open-wealth-loans"
								onclick={() => open({ kind: 'loans' })}
							>
								<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
						{/snippet}
					</InfoCard>
				</li>
			{/if}
		{/snippet}
	</ProcedureCards>

	<h3 class="rc-rubric !mb-0">Investir</h3>
	<table class="rc-table" aria-label="Investir" data-testid="offers-table">
		<thead>
			<tr>
				<th scope="col">Placement</th>
				<th scope="col" class="num">Prix</th>
				<th scope="col">Rendement et risques</th>
				<th scope="col" class="num">Possédés</th>
				<th scope="col"><span class="sr-only">Ouvrir</span></th>
			</tr>
		</thead>
		<tbody>
			{#each wealth.offers as entry (entry.id)}
				{@const signed = entry.planned > 0}
				<tr
					data-testid="offer-{entry.id}"
					data-open
					class={!entry.addable && !signed ? 'text-muted' : ''}
					onclick={(event) => {
						if (!(event.target as HTMLElement).closest('button'))
							open({ kind: 'offer', id: entry.id });
					}}
				>
					<th scope="row">
						{entry.label}
						{#if signed}<span class="rc-row__tag ml-2 align-middle">Achat prévu</span>{/if}
					</th>
					<td class="num">{amount(entry.costs[0]) ?? '—'}</td>
					<td class="text-sm">{entry.effects.join(', ')}</td>
					<td class="num">{entry.owned} / {entry.maxOwned}</td>
					<td class="num">
						<button
							type="button"
							class="rc-btn rc-btn--secondary rc-btn--sm"
							aria-label="Voir l’investissement : {entry.label}"
							data-testid="open-wealth-offer-{entry.id}"
							onclick={() => open({ kind: 'offer', id: entry.id })}
						>
							<ChevronRight class="size-3.5" aria-hidden="true" />
						</button>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>

	<Sheet
		bind:this={sheet}
		theme={THEME}
		icon={chosen?.kind === 'lifestyle'
			? Sofa
			: chosen?.kind === 'loans'
				? HandCoins
				: chosen?.kind === 'asset'
					? House
					: Gem}
		price={chosen?.kind === 'lifestyle'
			? wealth.lifestyle.cost
			: (asset?.value ?? amount(offer?.costs[0]))}
		kicker={chosen?.kind === 'lifestyle'
			? 'Train de vie · par trimestre'
			: chosen?.kind === 'loans'
				? 'Emprunts'
				: asset
					? `Bien · acquis au ${asset.acquired}`
					: 'Investir'}
		title={sheetTitle}
		sub={chosen?.kind === 'lifestyle' ? wealth.lifestyle.description : (offer?.description ?? null)}
		testid="wealth-sheet"
		onclose={() => (chosen = null)}
	>
		<div class="flex flex-col gap-3 text-sm">
			{#if chosen?.kind === 'lifestyle'}
				<p class="text-muted">
					Payé avant tout le reste sur l’argent personnel. Faute de fonds, retour au train de vie le
					plus sobre, avec du stress en prime.
				</p>
				<h4 class="rc-rubric !my-0">Changer de train de vie</h4>
				<ul class="flex flex-col gap-2">
					{#each wealth.lifestyleActions.filter((action) => !action.outOfReach) as action (action.id)}
						{@const step = { kind: 'action', id: action.id } as const}
						<li class="flex flex-wrap items-center justify-between gap-2">
							<span class="flex min-w-0 flex-1 flex-col gap-0.5">
								<span class="flex flex-wrap items-center gap-1">
									<b class="mr-1">{action.label}</b>
									{#each [...action.costChips, ...action.effectChips] as chip, index (index)}
										<EffectChip {chip} />
									{/each}
								</span>
								{#if action.note}
									<span class="text-xs text-muted" data-testid="lifestyle-note">{action.note}</span>
								{/if}
							</span>
							<ProcedureButton
								label="Signer"
								ariaLabel={action.label}
								subject={action.label}
								signed={action.planned > 0}
								addable={action.addable}
								reason={action.planned > 0 ? null : action.reason}
								onsign={() => session.controller.addStep(step)}
								oncancel={() => session.controller.cancelStep(step)}
							/>
						</li>
					{/each}
				</ul>
			{:else if chosen?.kind === 'loans'}
				<ul class="flex flex-col gap-2">
					{#each wealth.loans as loan (loan.key)}
						<li><b>{loan.label}</b><span class="block text-xs text-muted">{loan.detail}</span></li>
					{/each}
				</ul>
				<p class="text-xs text-muted">
					Échéances prélevées chaque trimestre sur l’argent personnel. Une échéance impayée coûte
					une pénalité, du stress et la confiance des milieux d’affaires ; à la troisième, la banque
					saisit votre bien le moins cher.
				</p>
			{:else if asset}
				<ul class="flex flex-col gap-1">
					<li>Valeur : <b class="tabular-nums">{asset.value}</b></li>
					<li>
						{asset.lost
							? 'Perte totale'
							: asset.income === null
								? 'Rapporte à partir du trimestre prochain'
								: `Revenu : ${asset.income} par trimestre`}
					</li>
					<li>Revente : {asset.proceeds}</li>
				</ul>
			{:else if offer}
				<ul class="flex flex-wrap gap-1.5 text-xs" aria-label="Conditions">
					{#each offer.costs as cost (cost)}
						<li class="rounded-full border border-cost-line bg-cost-soft px-2 py-0.5 text-danger">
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
						<li class="rounded-full border border-gain-line bg-gain-soft px-2 py-0.5 text-positive">
							{effect}
						</li>
					{/each}
					<li class="rounded-full border border-line px-2 py-0.5 text-muted">
						Possédés : {offer.owned} / {offer.maxOwned}
					</li>
				</ul>
			{/if}
		</div>
		{#snippet foot()}
			{#if asset?.sale.step}
				{@const sale = asset.sale.step}
				<span class="mr-auto">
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
				</span>
			{:else if offer}
				{@const purchase = offer}
				<span class="mr-auto inline-flex items-center gap-1">
					<button
						type="button"
						class="rc-btn rc-btn--primary rc-btn--sm"
						disabled={!purchase.addable}
						aria-label="Planifier l’achat « {purchase.label} »"
						onclick={() => session.controller.addStep({ kind: 'purchase', id: purchase.id })}
					>
						<Plus class="size-3.5" aria-hidden="true" /> Planifier l’achat
					</button>
					{#if purchase.reason}
						<Tip text={purchase.reason} mark="icon"><span class="sr-only">Pourquoi ?</span></Tip>
					{/if}
				</span>
			{/if}
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}
