<script lang="ts">
	import Stamp from '#lib/components/common/Stamp.svelte';
	import type { CommuneView } from '#lib/game/app/view-model.ts';

	/**
	 * Ma commune (B-32) : la couleur politique en une phrase, le maire sortant en
	 * fiche, le dernier premier tour en bande de résultats (à la couleur des
	 * partis), puis le rapport de forces d'aujourd'hui, la part nationale marquée
	 * d'un trait sur chaque barre. Pour un élu de la majorité, la course à la
	 * succession du maire.
	 */
	interface Props {
		commune: CommuneView;
	}

	let { commune }: Props = $props();
	const scale = $derived(
		Math.max(10, ...commune.forces.flatMap((force) => [force.percent, force.national]))
	);
	const width = (percent: number): string => `${Math.min(100, (percent * 100) / scale)}%`;
</script>

<div class="commune" data-testid="commune-colour">
	<section class="commune__mayor" aria-label="Maire sortant">
		<h4 class="rc-rubric !my-0">À la mairie</h4>
		{#if commune.mayor}
			{@const mayor = commune.mayor}
			<div class="flex flex-col gap-1">
				<p class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
					<span class="font-semibold text-ink" data-testid="commune-mayor">{mayor.name}</span>
					<span class="party-tag" style:--party={mayor.party.color}>{mayor.party.label}</span>
				</p>
				<p class="text-sm text-muted">{mayor.since}, {mayor.age} ans.</p>
				{#if mayor.standing}
					<div>
						<Stamp
							label={mayor.standing}
							tone={mayor.standing === 'Se représente' ? 'institution' : 'warning'}
						/>
					</div>
				{/if}
			</div>
		{:else if commune.playerMayor}
			<p class="text-sm font-semibold text-ink">C’est vous.</p>
		{/if}
	</section>

	<section class="commune__results" aria-label={commune.lastElection.label}>
		<h4 class="rc-rubric !my-0">{commune.lastElection.label}, premier tour</h4>
		<div
			class="tape"
			role="img"
			aria-label={commune.lastElection.shares
				.map((share) => `${share.label} ${share.percent} %`)
				.join(', ')}
		>
			{#each commune.lastElection.shares as share, index (index)}
				{#if share.percent > 0}
					<span class="tape__cell" style:--party={share.color} style:flex-grow={share.percent}
					></span>
				{/if}
			{/each}
		</div>
		<ul class="legend" aria-hidden="true">
			{#each commune.lastElection.shares as share, index (index)}
				<li style:--party={share.color}><strong>{share.label}</strong> {share.percent} %</li>
			{/each}
		</ul>
		<p class="text-xs text-muted" data-testid="commune-results-note">
			Aux municipales, l’écart se creuse : la liste en tête rafle la mise, le maire sortant joue à
			domicile et les têtes de liste font la différence.
		</p>

		<h4 class="rc-rubric !mt-2 !mb-0">Rapport de forces aujourd’hui</h4>
		<p class="text-xs text-muted" data-testid="commune-forces-note">
			Ce que pèserait chaque parti ici si l’on votait demain : sa cote nationale, corrigée par le
			tempérament de la commune. Une estimation, pas un scrutin.
		</p>
		<ul class="forces" data-testid="commune-forces">
			{#each commune.forces as force (force.label)}
				<li class="force" style:--party={force.color}>
					<span class="force__name">
						{force.label}{#if force.big}<span class="force__big">grand parti</span>{/if}
					</span>
					<span class="force__track">
						<span class="force__bar" style:width={width(force.percent)}></span>
						<span class="force__national" style:left={width(force.national)}></span>
					</span>
					<span class="force__value">
						<strong>{force.percent} %</strong> ici, {force.national} % au national
					</span>
				</li>
			{/each}
		</ul>
		<p class="text-xs text-muted">{commune.bigRule}</p>
	</section>

	{#if commune.succession}
		{@const succession = commune.succession}
		<section class="commune__succession" aria-label="Succession du maire">
			<h4 class="rc-rubric !my-0">Succession du maire</h4>
			<p class="text-sm">{succession.text}</p>
			<p class="flex items-center gap-2 text-sm" data-testid="succession-claim">
				<span class="claim" aria-hidden="true">
					<span style:width="{(succession.claim * 100) / succession.max}%"></span>
				</span>
				<span class="text-muted tabular-nums">
					Prétention affichée : {succession.claim} sur {succession.max}
				</span>
			</p>
		</section>
	{/if}
</div>

<style>
	.commune {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 16px 28px;
		margin-top: 14px;
		padding-top: 14px;
		border-top: 1px dashed var(--color-line);
	}
	@container (min-width: 44rem) {
		.commune {
			grid-template-columns: minmax(12rem, 16rem) minmax(0, 1fr);
		}
		.commune__succession {
			grid-column: 1 / -1;
		}
	}
	.commune section {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 8px;
	}

	/* Sigle du parti : encre sur fond clair, la couleur en pastille (contraste AA). */
	.party-tag,
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 12px;
		line-height: 18px;
	}
	.party-tag {
		font-weight: 700;
	}
	.party-tag::before,
	.legend li::before {
		width: 10px;
		height: 10px;
		flex: none;
		border-radius: 2px;
		background: var(--party);
		content: '';
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
		color: var(--color-muted);
	}
	.legend strong {
		color: var(--color-ink);
	}

	/*
	 * Bande de résultats : le premier tour d'un seul tenant, chaque liste à la
	 * couleur de son parti, comme le bandeau d'une soirée électorale.
	 */
	.tape {
		display: flex;
		height: 18px;
		overflow: hidden;
		border: 1px solid var(--color-line-strong);
		border-radius: 4px;
		background: var(--color-surface);
	}
	.tape__cell {
		min-width: 3px;
		flex-basis: 0;
		background: var(--party);
	}
	.tape__cell + .tape__cell {
		border-left: 2px solid var(--color-surface);
	}

	.forces {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.force {
		display: grid;
		grid-template-columns: 6.5rem minmax(4rem, 1fr) 12.5rem;
		align-items: center;
		gap: 10px;
		font-size: 13px;
	}
	.force__name {
		display: flex;
		flex-direction: column;
		font-weight: 700;
		line-height: 16px;
	}
	.force__big {
		color: var(--color-muted);
		font-size: 11px;
		font-weight: 600;
	}
	.force__track {
		position: relative;
		height: 10px;
		border-radius: 2px;
		background: var(--color-line);
	}
	.force__bar {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 2px;
		background: var(--party);
	}
	/* Part nationale : un trait d'encre, pour voir d'un coup d'œil si la commune penche. */
	.force__national {
		position: absolute;
		top: -3px;
		bottom: -3px;
		width: 2px;
		margin-left: -1px;
		background: var(--color-ink);
	}
	.force__value {
		color: var(--color-muted);
		font-size: 12px;
		white-space: nowrap;
	}
	.force__value strong {
		color: var(--color-ink);
	}
	@container (max-width: 30rem) {
		.force {
			grid-template-columns: 5.5rem minmax(3rem, 1fr);
		}
		.force__value {
			grid-column: 1 / -1;
		}
	}

	.claim {
		position: relative;
		width: 120px;
		height: 8px;
		flex: none;
		overflow: hidden;
		border-radius: 2px;
		background: var(--color-line);
	}
	.claim span {
		position: absolute;
		inset: 0 auto 0 0;
		background: var(--color-tricolor-blue);
	}
</style>
