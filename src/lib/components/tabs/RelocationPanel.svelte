<script lang="ts">
	import { Hourglass, TrainFront } from '@lucide/svelte';
	import { initialsOf } from '#lib/components/common/avatar-ring.ts';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import InfoCard from './InfoCard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { RelocationView } from '#lib/game/app/view-model.ts';

	/**
	 * Déménagement (B-35) dans Ma commune. L'année des municipales, chaque ville
	 * proposée a son panneau d'entrée d'agglomération, sa couleur, son maire
	 * sortant et le poids de votre parti ; « Viser cette ville » prévoit la carte.
	 * Une fois parti, le panneau de sortie barre l'ancienne ville et le dauphin
	 * attend d'être adoubé. Hors de la fenêtre, une ligne dit quand elle s'ouvre.
	 */
	interface Props {
		session: GameSession;
		relocation: RelocationView;
	}

	let { session, relocation }: Props = $props();

	function target(offerId: string): void {
		session.controller.addStep({ kind: 'action', id: relocation.actionId, target: offerId });
	}
	function anoint(actionId: string): void {
		session.controller.addStep({ kind: 'action', id: actionId });
	}
	const cost = $derived(
		relocation.costs.map((entry) => entry.replace(/^[^−-]*[−-]\s*/u, '')).join(' + ')
	);
</script>

<section class="relocation" aria-label={relocation.headline} data-testid="relocation">
	<h4 class="rc-rubric !my-0">{relocation.headline}</h4>

	{#if relocation.status === 'later'}
		<p class="text-sm text-muted" data-testid="relocation-later">{relocation.text}</p>
	{:else if relocation.status === 'open'}
		<p class="text-sm">{relocation.text}</p>
		<ul class="offers" aria-label="Villes proposées">
			{#each relocation.offers as offer (offer.offerId)}
				<li class="offer" class:offer--planned={offer.planned} data-testid="city-{offer.offerId}">
					<p class="sign" aria-label="Ville : {offer.name}"><span>{offer.name}</span></p>
					<p class="offer__kind">{offer.kind} · {offer.place}</p>
					<p class="offer__colour">{offer.colour}</p>
					<p class="offer__mayor">
						<span class="party" style:--party={offer.mayor.party.color}>
							{offer.mayor.party.label}
						</span>
						<span><strong class="text-ink">{offer.mayor.name}</strong>, {offer.mayor.age} ans</span>
					</p>
					<div>
						<Stamp
							label={offer.mayor.standing}
							tone={offer.mayor.standing === 'Se représente' ? 'institution' : 'warning'}
						/>
					</div>
					{#if offer.yourParty}
						{@const party = offer.yourParty}
						<p class="weight" style:--party={party.color}>
							<span class="weight__track" aria-hidden="true">
								<span class="weight__bar" style:width="{Math.min(100, party.local * 2)}%"></span>
								<span class="weight__national" style:left="{Math.min(100, party.national * 2)}%"
								></span>
							</span>
							<span class="text-xs text-muted">
								<strong class="text-ink">{party.label} {party.local} %</strong> ici, {party.national}
								% au national
							</span>
						</p>
					{/if}
					{#if offer.headNote}
						<p class="text-xs font-semibold text-warning" data-testid="city-head-note">
							{offer.headNote}
						</p>
					{/if}
					<p class="offer__perks">{offer.perks}</p>
					<div class="offer__foot">
						<span class="rc-time">
							<Hourglass class="size-4" strokeWidth={2.25} aria-hidden="true" /><b
								class="tabular-nums"
							>
								{relocation.timeCost}
							</b><span class="sr-only"> points de temps</span>
						</span>
						{#if cost}<span class="text-xs font-semibold tabular-nums">{cost}</span>{/if}
						{#if offer.planned}
							<span class="ml-auto text-xs font-semibold text-positive">Prévu ce trimestre</span>
						{:else}
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
								disabled={!offer.addable}
								aria-label="Viser {offer.name}"
								data-testid="plan-city-{offer.offerId}"
								onclick={() => target(offer.offerId)}
							>
								<TrainFront class="size-3.5" aria-hidden="true" />Viser cette ville
							</button>
							{#if offer.reason}
								<Tip text={offer.reason} mark="icon"><span class="sr-only">Pourquoi ?</span></Tip>
							{/if}
						{/if}
					</div>
				</li>
			{/each}
		</ul>
		{#if relocation.price}<p class="text-xs text-muted">{relocation.price}</p>{/if}
	{:else}
		<div class="flex flex-wrap items-center gap-x-5 gap-y-3">
			<!-- Panneau de sortie d'agglomération : l'ancienne ville, barrée. -->
			{#if relocation.dauphin}
				<p class="sign sign--exit" aria-label="Ancienne ville : {relocation.dauphin.town}">
					<span>{relocation.dauphin.town}</span>
				</p>
			{/if}
			<p class="min-w-0 flex-1 text-sm" data-testid="relocation-moved">{relocation.text}</p>
		</div>
		{#if relocation.dauphin}
			{@const dauphin = relocation.dauphin}
			<ul class="rc-hand" aria-label="Dauphin">
				<li data-testid="dauphin">
					<InfoCard
						theme="var(--color-positive)"
						initials={initialsOf(dauphin.name)}
						time={dauphin.anointed ? null : dauphin.timeCost}
						price={dauphin.anointed
							? dauphin.party.label
							: dauphin.costs.map((entry) => entry.replace(/^[^−-]*[−-]\s*/u, '')).join(' + ')}
						mark={dauphin.outcome ??
							(dauphin.anointed ? 'Adoubé' : dauphin.planned ? 'Prévu' : null)}
						kicker="Premier adjoint à {dauphin.town}"
						title={dauphin.name}
						hint={dauphin.description}
					>
						{dauphin.anointed
							? `Il brigue la mairie avec votre bénédiction. ${dauphin.odds}.`
							: `Adoubé, il briguerait votre ancienne mairie : ${dauphin.odds.toLocaleLowerCase('fr')}.`}
						{#snippet foot()}
							{#if dauphin.planned}
								<span class="text-xs font-semibold text-positive">Prévu ce trimestre</span>
							{:else if !dauphin.anointed}
								<button
									type="button"
									class="rc-btn rc-btn--secondary rc-btn--sm"
									disabled={!dauphin.addable}
									data-testid="plan-dauphin"
									onclick={() => anoint(dauphin.actionId)}
								>
									{dauphin.label}
								</button>
								{#if dauphin.reason}
									<Tip text={dauphin.reason} mark="icon">
										<span class="sr-only">Pourquoi ?</span>
									</Tip>
								{/if}
							{/if}
						{/snippet}
					</InfoCard>
				</li>
			</ul>
		{/if}
		{#if relocation.price}<p class="text-xs text-muted">{relocation.price}</p>{/if}
	{/if}
</section>

<style>
	.relocation {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-top: 16px;
		padding-top: 14px;
		border-top: 1px dashed var(--color-line);
	}

	.offers {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(15.5rem, 1fr));
		gap: 14px;
	}
	.offer {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 12px;
		border: 1px solid var(--color-line);
		border-radius: 8px;
		background: var(--color-surface);
	}
	.offer--planned {
		border-color: var(--color-positive);
		box-shadow: inset 0 0 0 1px var(--color-positive);
	}
	.offer__kind {
		color: var(--color-muted);
		font-size: 12px;
	}
	.offer__colour {
		font-family: var(--font-display, inherit);
		font-size: 16px;
		font-weight: 700;
		line-height: 1.2;
	}
	.offer__mayor {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 8px;
		color: var(--color-muted);
		font-size: 13px;
	}
	.offer__perks {
		color: var(--color-muted);
		font-size: 12px;
		line-height: 17px;
	}
	.offer__foot {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: auto;
		padding-top: 8px;
		border-top: 1px solid var(--color-line);
	}

	/*
	 * Panneau d'entrée d'agglomération, en petit : le même que celui de votre
	 * commune, pour que chaque ville proposée se lise comme une destination.
	 */
	.sign {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 7px 12px;
		border: 4px solid var(--color-tricolor-red);
		border-radius: 8px;
		background: #fff;
		box-shadow:
			inset 0 0 0 2px #fff,
			inset 0 0 0 3px var(--color-tricolor-red);
	}
	.sign span {
		color: #111;
		font-size: 15px;
		font-weight: 800;
		letter-spacing: 0.04em;
		line-height: 1.15;
		text-align: center;
		text-transform: uppercase;
		overflow-wrap: anywhere;
	}
	/* Sortie d'agglomération : la ville quittée, barrée d'un trait rouge. */
	.sign--exit {
		position: relative;
		min-width: 180px;
		overflow: hidden;
	}
	.sign--exit::after {
		position: absolute;
		top: 50%;
		left: -6%;
		width: 112%;
		height: 5px;
		background: var(--color-tricolor-red);
		content: '';
		transform: rotate(-14deg);
	}

	.party {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		color: var(--color-ink);
		font-size: 12px;
		font-weight: 700;
	}
	.party::before {
		width: 10px;
		height: 10px;
		border-radius: 2px;
		background: var(--party);
		content: '';
	}

	.weight {
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.weight__track {
		position: relative;
		height: 8px;
		border-radius: 2px;
		background: var(--color-line);
	}
	.weight__bar {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 2px;
		background: var(--party);
	}
	.weight__national {
		position: absolute;
		top: -3px;
		bottom: -3px;
		width: 2px;
		margin-left: -1px;
		background: var(--color-ink);
	}
</style>
