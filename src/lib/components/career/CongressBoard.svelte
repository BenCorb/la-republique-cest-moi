<script lang="ts">
	import { CalendarClock, ChevronRight } from '@lucide/svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import Meter from '#lib/components/tabs/Meter.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { PartyPosture } from '#lib/game/content/types.ts';

	/**
	 * Congrès et courants (B-36), dans l'onglet Mon parti : la carte du congrès
	 * (échéance, ce qui s'y jouera pour vous ; fiche avec la salle des motions,
	 * l'appréciation d'une candidature et le dernier vote), puis une carte par
	 * courant : poids public, direction, votre courant, rival qui porte la motion.
	 * La décision du congrès elle-même arrive en fenêtre au trimestre du congrès.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const party = $derived(session.snapshot.view?.career.partyCareer ?? null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	/** Une couleur par courant, la même partout (cartes, salle des motions). */
	const COLORS: Readonly<Record<PartyPosture, string>> = {
		apparatus: 'var(--color-cat-institution)',
		unity: 'var(--color-cat-media)',
		rupture: 'var(--color-cat-field)'
	};
	const THEME = 'var(--color-cat-party)';
</script>

{#if party}
	<ul class="rc-hand" aria-label="Congrès et courants" data-testid="congress-board">
		<li>
			<InfoCard
				theme={THEME}
				icon={CalendarClock}
				mark={party.congressPhase}
				kicker="Congrès du parti"
				title={party.congress.replace('Prochain congrès : ', '')}
				testid="congress-card"
			>
				{party.congressRole}
				{#snippet foot()}
					<button
						type="button"
						class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
						aria-label="Voir le congrès"
						aria-haspopup="dialog"
						data-testid="open-congress"
						onclick={() => sheet?.show()}
					>
						<ChevronRight class="size-3.5" aria-hidden="true" />
					</button>
				{/snippet}
			</InfoCard>
		</li>
		{#each party.currents as current (current.id)}
			<li data-testid="current-{current.id}">
				<InfoCard
					theme={COLORS[current.id]}
					mark={current.mine ? 'Votre courant' : current.majority ? 'Direction' : null}
					kicker={current.rival ? `Motion de ${current.rival}` : 'Courant du parti'}
					title={current.label}
					hint={current.motto}
				>
					<span class="flex flex-col gap-1.5">
						<span><b class="text-ink tabular-nums">{current.weight} %</b> du parti</span>
						<Meter
							label="Poids du courant {current.label}"
							value={current.weight}
							color={COLORS[current.id]}
							height={6}
						/>
					</span>
				</InfoCard>
			</li>
		{/each}
	</ul>

	<Sheet
		bind:this={sheet}
		theme={THEME}
		icon={CalendarClock}
		kicker="Congrès du parti · {party.congressPhase}"
		title={party.congress}
		sub="{party.party} · {party.rank}"
		testid="congress-sheet"
	>
		<div class="flex flex-col gap-4 text-sm">
			<section class="flex flex-col gap-2" aria-label="La salle des motions">
				<h4 class="rc-rubric !my-0">La salle des motions</h4>
				<div class="congress-hall" role="img" aria-label="Poids des courants">
					{#each party.currents as current (current.id)}
						<span
							class="congress-hall__seat"
							class:congress-hall__seat--mine={current.mine}
							style:flex-grow={current.weight}
							style:background={COLORS[current.id]}
						>
							{current.weight} %
						</span>
					{/each}
				</div>
				<ul class="flex flex-col gap-1.5">
					{#each party.currents as current (current.id)}
						<li class="flex flex-col">
							<span class="font-semibold">
								<span
									class="mr-1 inline-block size-2.5 rounded-full align-middle"
									style:background={COLORS[current.id]}
									aria-hidden="true"
								></span>{current.label}{current.majority ? ', à la direction' : ''}{current.mine
									? ', votre courant'
									: ''}{current.rival ? `, motion de ${current.rival}` : ''}
							</span>
							<span class="font-serif text-[13px] leading-5 text-muted italic">
								{current.motto}
							</span>
						</li>
					{/each}
				</ul>
			</section>
			<p>{party.congressRole}</p>
			{#if party.bid}
				<h4 class="rc-rubric !my-0">Votre candidature</h4>
				<p>{party.bid}</p>
			{/if}
			{#if party.appraisal}
				<p class="font-semibold">{party.appraisal}</p>
				{#if party.factors.length > 0}
					<ul class="flex flex-wrap gap-1.5">
						{#each party.factors as factor (factor.label)}
							<li
								class="rounded-sm px-1.5 py-0.5 text-xs {factor.favorable
									? 'bg-gain-soft text-positive'
									: 'bg-risk-soft text-warning'}"
							>
								{factor.favorable ? '+' : '−'}
								{factor.label}
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
			{#if party.retry}<p class="text-warning">{party.retry}</p>{/if}
			{#if party.lastVote}<p class="text-muted">{party.lastVote}</p>{/if}
			<p class="text-xs text-muted">
				La motion signée qui arrive en tête vous vaut l’appui de l’appareil ; battue, elle vous en
				coûte. Votre appareil et vos militants pèsent pour votre motion, votre rival pour la sienne.
			</p>
		</div>
		{#snippet foot()}
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}

<style>
	/* Salle des motions : une travée par courant, large de son poids. */
	.congress-hall {
		display: flex;
		gap: 2px;
		height: 28px;
		border-radius: 4px;
		overflow: hidden;
	}
	.congress-hall__seat {
		flex-basis: 0;
		min-width: 2.5rem;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--color-surface);
		font-size: 12px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.congress-hall__seat--mine {
		box-shadow: inset 0 -4px 0 var(--color-surface);
	}
</style>
