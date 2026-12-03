<script lang="ts">
	import {
		Bomb,
		ChevronRight,
		Gavel,
		History,
		Hourglass,
		Landmark,
		ScrollText,
		Swords
	} from '@lucide/svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import Meter from '#lib/components/tabs/Meter.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { ParliamentTone } from '#lib/game/app/view-model.ts';

	/**
	 * L'Assemblée (B-37), dans les onglets Le Parlement et Le Gouvernement : un
	 * hémicycle de couloir (fidèles, hésitants, opposition) à côté de la majorité et
	 * de sa cohésion, puis une carte par affaire en cours (texte en discussion,
	 * motion de censure, confiance, dissolution), les derniers scrutins et les
	 * passages à Matignon. Les décisions elles-mêmes arrivent en fenêtre au
	 * trimestre du vote ; le 49.3, la confiance et la dissolution sont des cartes
	 * de l'agenda du Premier ministre.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const parliament = $derived(session.snapshot.view?.parliament ?? null);
	let billSheet: { show: () => void; close: () => void } | undefined = $state();
	let votesSheet: { show: () => void; close: () => void } | undefined = $state();

	const THEME = 'var(--color-cat-institution)';
	const TONES: Readonly<Record<ParliamentTone, string>> = {
		good: 'text-positive',
		warning: 'text-warning',
		danger: 'text-danger'
	};

	/**
	 * Places de l'hémicycle, calculées une fois : rangées concentriques dont le
	 * nombre de sièges suit le rayon, triées de gauche à droite.
	 */
	const SEATS = 577;
	const ROWS = 11;
	const INNER = 34;
	const OUTER = 94;
	const CX = 100;
	const CY = 100;
	const layout = (() => {
		const radii = Array.from(
			{ length: ROWS },
			(_, row) => INNER + ((OUTER - INNER) * row) / (ROWS - 1)
		);
		const sum = radii.reduce((total, radius) => total + radius, 0);
		const counts = radii.map((radius) => Math.floor((SEATS * radius) / sum));
		counts[ROWS - 1] = (counts[ROWS - 1] ?? 0) + SEATS - counts.reduce((a, b) => a + b, 0);
		const seats: { x: number; y: number; angle: number }[] = [];
		radii.forEach((radius, row) => {
			const count = counts[row] ?? 0;
			for (let index = 0; index < count; index += 1) {
				const angle = Math.PI - (Math.PI * index) / Math.max(1, count - 1);
				seats.push({
					x: CX + radius * Math.cos(angle),
					y: CY - radius * Math.sin(angle),
					angle
				});
			}
		});
		return seats.sort((a, b) => b.angle - a.angle);
	})();

	/** Opposition à gauche, hésitants au centre, fidèles à droite (convention du dessin). */
	function seatKind(index: number): 'opposition' | 'wavering' | 'loyal' {
		if (!parliament) return 'opposition';
		const { opposition, wavering } = parliament.seats;
		if (index < opposition) return 'opposition';
		if (index < opposition + wavering) return 'wavering';
		return 'loyal';
	}
</script>

{#if parliament}
	<div class="flex flex-col gap-3" data-testid="parliament-board">
		<div class="rc-panel">
			<div class="flex flex-wrap items-center gap-x-6 gap-y-3">
				<figure class="hemicycle">
					<svg
						viewBox="0 0 200 104"
						role="img"
						aria-label="Hémicycle : {parliament.seats.loyal} fidèles, {parliament.seats
							.wavering} hésitants, {parliament.seats
							.opposition} dans l’opposition ; majorité absolue à {parliament.seats.majority} voix"
					>
						{#each layout as seat, index (index)}
							{@const kind = seatKind(index)}
							<circle
								cx={seat.x}
								cy={seat.y}
								r="2.3"
								class="seat seat--{kind}"
								style:--party={parliament.majority.color}
							/>
						{/each}
						<line x1={CX} y1={CY - OUTER - 4} x2={CX} y2={CY - INNER + 6} class="axis" />
						<text x={CX} y={CY - 8} class="count">{parliament.seats.majority}</text>
						<text x={CX} y={CY + 2} class="count-label">pour la majorité</text>
					</svg>
				</figure>
				<div class="flex min-w-[14rem] flex-1 flex-col gap-2 text-sm">
					<p class="text-muted">{parliament.role}</p>
					<p class="rc-display text-lg leading-tight text-ink">
						<span
							class="mr-1.5 inline-block size-3 rounded-full align-baseline"
							style:background={parliament.majority.color}
							aria-hidden="true"
						></span>Majorité {parliament.majority.acronym} :
						<span class={TONES[parliament.cohesionTone]} data-testid="parliament-cohesion">
							{parliament.cohesionLabel.replace(/^Majorité /u, '')}
						</span>
					</p>
					<Meter
						label="Cohésion de la majorité"
						value={parliament.cohesion}
						color={parliament.majority.color}
						ticks={[40, 50]}
						height={6}
					/>
					<p class="text-ink">{parliament.cohesionHint}</p>
					<ul class="legend text-xs text-muted">
						<li>
							<span class="dot dot--loyal" style:--party={parliament.majority.color}></span>
							{parliament.seats.loyal} fidèles
						</li>
						<li>
							<span class="dot dot--wavering" style:--party={parliament.majority.color}></span>
							{parliament.seats.wavering} hésitants
						</li>
						<li>
							<span class="dot dot--opposition"></span>
							{parliament.seats.opposition} opposition
						</li>
					</ul>
				</div>
			</div>
		</div>

		<ul class="rc-hand" aria-label="Affaires de l’Assemblée">
			{#if parliament.bill}
				{@const bill = parliament.bill}
				<li>
					<InfoCard
						theme={THEME}
						icon={ScrollText}
						mark={bill.forecast}
						kicker="Texte en discussion"
						title={bill.title}
						testid="parliament-bill"
					>
						<span class="flex flex-col gap-1">
							<span>{bill.status}</span>
							{#if bill.yourVote}<span class="font-semibold">{bill.yourVote}</span>{/if}
						</span>
						{#snippet foot()}
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
								aria-label="Voir le texte"
								aria-haspopup="dialog"
								data-testid="open-bill"
								onclick={() => billSheet?.show()}
							>
								<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
						{/snippet}
					</InfoCard>
				</li>
			{:else if parliament.nextBill}
				<li>
					<InfoCard theme={THEME} slot kicker="Ordre du jour" title="Pas de texte en séance">
						{parliament.nextBill}
					</InfoCard>
				</li>
			{/if}
			{#if parliament.censure}
				{@const censure = parliament.censure}
				<li>
					<InfoCard
						theme="var(--color-danger)"
						icon={Swords}
						mark={censure.forecast}
						kicker="Motion de censure"
						title={censure.dateLabel}
						testid="parliament-censure"
					>
						<span class="flex flex-col gap-1">
							<span>{censure.cause}</span>
							{#if censure.yourPart}<span class="font-semibold">{censure.yourPart}</span>{/if}
						</span>
					</InfoCard>
				</li>
			{/if}
			{#if parliament.confidence}
				<li>
					<InfoCard
						theme={THEME}
						icon={Gavel}
						kicker="Question de confiance"
						title="Vote en fin de trimestre"
					>
						{parliament.confidence}
					</InfoCard>
				</li>
			{/if}
			{#if parliament.dissolution}
				<li>
					<InfoCard
						theme="var(--color-cat-other)"
						icon={Bomb}
						kicker="Dissolution"
						title="L’Assemblée est renvoyée aux urnes"
						testid="parliament-dissolution"
					>
						{parliament.dissolution}
					</InfoCard>
				</li>
			{/if}
			{#if parliament.votes.length > 0}
				<li>
					<InfoCard
						theme="var(--color-cat-other)"
						icon={History}
						kicker="Derniers scrutins"
						title={parliament.votes[0]?.kind ?? 'Scrutins'}
						testid="parliament-votes"
					>
						<span class="flex flex-col gap-1">
							<span>{parliament.votes[0]?.text}</span>
							<span class="text-muted">{parliament.votes[0]?.dateLabel}</span>
						</span>
						{#snippet foot()}
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
								aria-label="Voir les derniers scrutins"
								aria-haspopup="dialog"
								data-testid="open-parliament-votes"
								onclick={() => votesSheet?.show()}
							>
								<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
						{/snippet}
					</InfoCard>
				</li>
			{/if}
			{#each parliament.matignon as stay, index (index)}
				<li>
					<InfoCard
						theme="var(--color-cat-institution)"
						icon={stay.current ? Landmark : Hourglass}
						mark={stay.current ? 'En fonctions' : stay.end}
						kicker="À Matignon"
						title={stay.period}
						testid="parliament-matignon"
					>
						<span class="flex flex-col gap-0.5">
							<span>{stay.duration}</span>
							<span class="text-muted">
								{stay.adopted} texte{stay.adopted > 1 ? 's' : ''} adopté{stay.adopted > 1
									? 's'
									: ''}{stay.forced > 0 ? `, dont ${stay.forced} au 49.3` : ''} ; {stay.censuresSurvived}
								censure{stay.censuresSurvived > 1 ? 's' : ''} surmontée{stay.censuresSurvived > 1
									? 's'
									: ''}{stay.confidenceWon > 0
									? ` ; confiance obtenue ${stay.confidenceWon === 1 ? 'une fois' : `${stay.confidenceWon} fois`}`
									: ''}
							</span>
						</span>
					</InfoCard>
				</li>
			{/each}
		</ul>
	</div>

	{#if parliament.bill}
		{@const bill = parliament.bill}
		<Sheet
			bind:this={billSheet}
			theme={THEME}
			icon={ScrollText}
			kicker="Texte en discussion · {bill.forecast}"
			title={bill.title}
			sub={bill.status}
			testid="bill-sheet"
		>
			<div class="flex flex-col gap-3 text-sm">
				<p class="font-serif text-[15px] leading-6 italic">{bill.summary}</p>
				<p>{bill.adopted}</p>
				{#if bill.stakes.length > 0}
					<h4 class="rc-rubric !my-0">Ce qu’en pensent vos soutiens</h4>
					<ul class="flex flex-wrap gap-1.5">
						{#each bill.stakes as stake (stake.label)}
							<li
								class="rounded-sm px-1.5 py-0.5 text-xs {stake.value > 0
									? 'bg-gain-soft text-positive'
									: 'bg-risk-soft text-warning'}"
							>
								{stake.label} : {stake.value > 0 ? 'pour' : 'contre'}
							</li>
						{/each}
					</ul>
				{/if}
				<p class={TONES[bill.forecastTone]}>Décompte de couloir : {bill.forecast.toLowerCase()}.</p>
				{#if bill.yourVote}<p class="font-semibold">{bill.yourVote}</p>{/if}
				<p class="text-muted">{bill.yourPart}</p>
			</div>
			{#snippet foot()}
				<button type="button" class="rc-btn rc-btn--secondary" onclick={() => billSheet?.close()}>
					Fermer
				</button>
			{/snippet}
		</Sheet>
	{/if}

	{#if parliament.votes.length > 0}
		<Sheet
			bind:this={votesSheet}
			theme="var(--color-cat-other)"
			icon={History}
			kicker="Assemblée nationale"
			title="Derniers scrutins"
			testid="parliament-votes-sheet"
		>
			<ol class="flex flex-col gap-2 text-sm">
				{#each parliament.votes as vote (vote.key)}
					<li class="flex flex-col">
						<span class="font-semibold">
							<span class={vote.passed ? 'text-positive' : 'text-danger'}>{vote.kind}</span>
							<span class="font-normal text-muted"> · {vote.dateLabel}</span>
						</span>
						<span>{vote.text}{vote.decisive ? ' Votre voix a compté.' : ''}</span>
					</li>
				{/each}
			</ol>
			{#snippet foot()}
				<button type="button" class="rc-btn rc-btn--secondary" onclick={() => votesSheet?.close()}>
					Fermer
				</button>
			{/snippet}
		</Sheet>
	{/if}
{/if}

<style>
	/* Hémicycle : seul ornement de la section, à la manière des infographies de presse. */
	.hemicycle {
		margin: 0;
		width: min(100%, 300px);
		flex-shrink: 0;
	}
	.hemicycle svg {
		display: block;
		width: 100%;
		height: auto;
	}
	.seat--loyal {
		fill: var(--party);
	}
	.seat--wavering {
		fill: var(--color-surface);
		stroke: var(--party);
		stroke-width: 1;
	}
	.seat--opposition {
		fill: var(--color-line);
	}
	.axis {
		stroke: var(--color-ink, #222);
		stroke-width: 0.6;
		stroke-dasharray: 1.5 1.5;
	}
	.count {
		fill: var(--color-ink, #222);
		font-size: 15px;
		font-weight: 800;
		text-anchor: middle;
		font-variant-numeric: tabular-nums;
	}
	.count-label {
		fill: var(--color-muted);
		font-size: 6.5px;
		text-anchor: middle;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 14px;
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.dot {
		display: inline-block;
		width: 9px;
		height: 9px;
		border-radius: 999px;
	}
	.dot--loyal {
		background: var(--party);
	}
	.dot--wavering {
		background: var(--color-surface);
		box-shadow: inset 0 0 0 1.5px var(--party);
	}
	.dot--opposition {
		background: var(--color-line);
	}
</style>
