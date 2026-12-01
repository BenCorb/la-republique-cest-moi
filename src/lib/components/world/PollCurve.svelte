<script lang="ts">
	import type { PollCurveView } from '#lib/game/app/view-model.ts';

	/**
	 * Courbe des intentions de vote depuis 2000 (B-23) : une ligne par parti, à
	 * couleur fixe (ordre du catalogue), sigle en bout de ligne, bandeau du parti
	 * au gouvernement sous le graphique. Survol ou flèches du clavier : relevé
	 * détaillé du trimestre. Tableau annuel pour les lecteurs d'écran.
	 */
	interface Props {
		polls: PollCurveView;
	}

	let { polls }: Props = $props();

	const WIDTH = 720;
	const HEIGHT = 260;
	const LEFT = 34;
	const RIGHT = 60;
	const TOP = 12;
	const BOTTOM = 40;
	const PLOT_W = WIDTH - LEFT - RIGHT;
	const PLOT_H = HEIGHT - TOP - BOTTOM;

	const colorOf = (partyId: string): string => {
		const index = polls.parties.findIndex((party) => party.id === partyId);
		return index >= 0 && index < 8 ? `var(--color-series-${index + 1})` : 'var(--color-muted)';
	};

	const points = $derived(polls.points);
	const count = $derived(points.length);
	const yMax = $derived(
		Math.max(
			30,
			Math.ceil(
				Math.max(0, ...points.flatMap((point) => Object.values(point.shares))) / 10 + 0.0001
			) * 10
		)
	);
	const x = (index: number): number =>
		count <= 1 ? LEFT + PLOT_W : LEFT + (index * PLOT_W) / (count - 1);
	const y = (share: number): number => TOP + PLOT_H - (share * PLOT_H) / yMax;

	const gridlines = $derived(Array.from({ length: yMax / 10 + 1 }, (_unused, index) => index * 10));

	/** Graduations annuelles : au plus huit années étiquetées. */
	const yearTicks = $derived.by(() => {
		const firstYear = points[0]?.year ?? 2000;
		const lastYear = points.at(-1)?.year ?? firstYear;
		const span = Math.max(1, lastYear - firstYear);
		const step = [1, 2, 5, 10, 20].find((candidate) => span / candidate <= 7) ?? 20;
		const ticks: { index: number; year: number }[] = [];
		points.forEach((point, index) => {
			const first = index === 0 || points[index - 1]!.year !== point.year;
			if (first && (point.year - firstYear) % step === 0) ticks.push({ index, year: point.year });
		});
		return ticks;
	});

	const lines = $derived(
		polls.parties.map((party) => ({
			...party,
			color: colorOf(party.id),
			path: points
				.map(
					(point, index) =>
						`${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point.shares[party.id] ?? 0).toFixed(1)}`
				)
				.join(' ')
		}))
	);

	/** Sigles en bout de ligne, écartés d'au moins 12 px pour rester lisibles. */
	const endLabels = $derived.by(() => {
		const last = points.at(-1);
		if (!last) return [];
		const labels = polls.parties
			.map((party) => ({ party, y: y(last.shares[party.id] ?? 0) }))
			.sort((a, b) => a.y - b.y);
		for (let index = 1; index < labels.length; index += 1) {
			labels[index]!.y = Math.max(labels[index]!.y, labels[index - 1]!.y + 12);
		}
		const overflow = (labels.at(-1)?.y ?? 0) - (TOP + PLOT_H + 4);
		if (overflow > 0) for (const label of labels) label.y -= overflow;
		return labels;
	});

	/** Bandeau du gouvernement : une plage par majorité successive. */
	const governingRuns = $derived.by(() => {
		const runs: { from: number; to: number; partyId: string; acronym: string }[] = [];
		points.forEach((point, index) => {
			const current = runs.at(-1);
			if (current && current.partyId === point.governingPartyId) current.to = index;
			else
				runs.push({
					from: index,
					to: index,
					partyId: point.governingPartyId,
					acronym: point.governing
				});
		});
		return runs;
	});
	const runStart = (index: number): number =>
		count <= 1 ? LEFT : index === 0 ? LEFT : (x(index - 1) + x(index)) / 2;
	const runEnd = (index: number): number =>
		count <= 1 || index === count - 1 ? LEFT + PLOT_W : (x(index) + x(index + 1)) / 2;

	/** Grandes crises (B-25) : une plage grisée du krach à la fin de la reprise. */
	const crisisBands = $derived(
		polls.crises.flatMap((crisis) => {
			const from = points.findIndex((point) => point.turn >= crisis.fromTurn);
			if (from < 0) return [];
			const last = points.findLastIndex(
				(point) => crisis.toTurn === null || point.turn <= crisis.toTurn
			);
			return [{ ...crisis, from, to: Math.max(from, last) }];
		})
	);
	const crisisAt = (turn: number): string | null =>
		polls.crises.find(
			(crisis) => crisis.fromTurn <= turn && (crisis.toTurn === null || turn <= crisis.toTurn)
		)?.label ?? null;

	let focus = $state<number | null>(null);
	let svg: SVGSVGElement | undefined = $state();
	const focused = $derived(focus === null ? null : (points[focus] ?? null));
	const ranked = $derived(
		focused
			? polls.parties
					.map((party) => ({ party, share: focused.shares[party.id] ?? 0 }))
					.sort((a, b) => b.share - a.share)
			: []
	);

	function pointAt(event: PointerEvent): void {
		if (!svg || count === 0) return;
		const box = svg.getBoundingClientRect();
		const local = ((event.clientX - box.left) * WIDTH) / box.width;
		const ratio = count <= 1 ? 1 : (local - LEFT) / PLOT_W;
		focus = Math.min(count - 1, Math.max(0, Math.round(ratio * (count - 1))));
	}

	function onKey(event: KeyboardEvent): void {
		if (count === 0) return;
		const current = focus ?? count - 1;
		const next =
			event.key === 'ArrowLeft'
				? current - 1
				: event.key === 'ArrowRight'
					? current + 1
					: event.key === 'Home'
						? 0
						: event.key === 'End'
							? count - 1
							: null;
		if (next === null) return;
		event.preventDefault();
		focus = Math.min(count - 1, Math.max(0, next));
	}

	/** Relevé annuel (premier trimestre connu de chaque année) pour le tableau accessible. */
	const yearly = $derived(
		points.filter((point, index) => index === 0 || points[index - 1]!.year !== point.year)
	);
	const tooltipLeft = $derived(focus === null ? 0 : (x(focus) * 100) / WIDTH);
</script>

<div class="flex flex-col gap-3" data-testid="poll-curve">
	<ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Légende des partis">
		{#each lines as party (party.id)}
			<li class="inline-flex items-center gap-1.5" data-testid="poll-legend-{party.id}">
				<span
					class="inline-block h-[3px] w-4 rounded-full"
					style:background={party.color}
					aria-hidden="true"
				></span>
				<span class={party.member ? 'font-semibold' : ''}>{party.acronym}</span>
				<span class="text-muted tabular-nums">{party.latest} %</span>
				{#if party.member}<span class="rc-row__tag">vous</span>{/if}
			</li>
		{/each}
	</ul>

	<div class="relative">
		<svg
			bind:this={svg}
			viewBox="0 0 {WIDTH} {HEIGHT}"
			class="block h-auto w-full cursor-default select-none focus-visible:outline-2 focus-visible:outline-primary"
			role="slider"
			aria-valuemin={0}
			aria-valuemax={Math.max(0, count - 1)}
			aria-valuenow={focus ?? Math.max(0, count - 1)}
			aria-valuetext={(focused ?? points.at(-1))
				? `${(focused ?? points.at(-1))!.label}, gouvernement ${(focused ?? points.at(-1))!.governing}`
				: 'Aucun relevé'}
			aria-label="Courbe des intentions de vote par parti depuis {points[0]?.year ??
				2000}. Flèches gauche et droite : relevé d’un trimestre."
			tabindex="0"
			onpointermove={pointAt}
			onpointerleave={() => (focus = null)}
			onkeydown={onKey}
			onblur={() => (focus = null)}
		>
			{#each crisisBands as band (band.key)}
				<rect
					x={runStart(band.from)}
					y={TOP}
					width={Math.max(2, runEnd(band.to) - runStart(band.from))}
					height={PLOT_H}
					fill="var(--color-warning)"
					opacity="0.12"
					data-testid="poll-crisis-band"
				/>
			{/each}

			{#each gridlines as line (line)}
				<line
					x1={LEFT}
					x2={LEFT + PLOT_W}
					y1={y(line)}
					y2={y(line)}
					stroke="var(--color-line)"
					stroke-width="1"
				/>
				<text
					x={LEFT - 6}
					y={y(line) + 4}
					text-anchor="end"
					font-size="11"
					fill="var(--color-muted)"
				>
					{line} %
				</text>
			{/each}

			{#each yearTicks as tick (tick.index)}
				<text
					x={x(tick.index)}
					y={HEIGHT - 4}
					text-anchor="middle"
					font-size="11"
					fill="var(--color-muted)"
				>
					{tick.year}
				</text>
			{/each}

			<!-- Bandeau : parti au gouvernement, trimestre par trimestre. -->
			{#each governingRuns as run (run.from)}
				<rect
					x={runStart(run.from)}
					y={TOP + PLOT_H + 8}
					width={Math.max(1, runEnd(run.to) - runStart(run.from) - 1)}
					height="8"
					rx="2"
					fill={colorOf(run.partyId)}
				/>
			{/each}

			{#each lines as party (party.id)}
				{#if count > 1}
					<path
						d={party.path}
						fill="none"
						stroke={party.color}
						stroke-width={party.member ? 3.5 : 2}
						stroke-linejoin="round"
						stroke-linecap="round"
						data-testid="poll-line-{party.id}"
					/>
				{:else}
					<circle cx={x(0)} cy={y(points[0]?.shares[party.id] ?? 0)} r="4" fill={party.color} />
				{/if}
			{/each}

			{#each endLabels as label (label.party.id)}
				<text
					x={LEFT + PLOT_W + 8}
					y={label.y + 4}
					font-size="11"
					font-weight={label.party.member ? 700 : 400}
					fill="var(--color-ink)"
				>
					{label.party.acronym}
				</text>
			{/each}

			{#if focused && focus !== null}
				<line
					x1={x(focus)}
					x2={x(focus)}
					y1={TOP}
					y2={TOP + PLOT_H}
					stroke="var(--color-line-strong)"
					stroke-width="1"
				/>
				{#each lines as party (party.id)}
					<circle
						cx={x(focus)}
						cy={y(focused.shares[party.id] ?? 0)}
						r="4"
						fill={party.color}
						stroke="var(--color-surface)"
						stroke-width="2"
					/>
				{/each}
			{/if}
		</svg>

		{#if focused}
			<div
				class="pointer-events-none absolute top-2 z-10 w-44 rounded-md border border-line bg-surface p-2 text-xs shadow-md"
				style:left="{tooltipLeft}%"
				style:transform={tooltipLeft > 55 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)'}
				data-testid="poll-tooltip"
			>
				<p class="font-semibold">{focused.label}</p>
				<p class="mb-1 text-muted">Gouvernement : {focused.governing}</p>
				{#if crisisAt(focused.turn)}
					<p class="mb-1 font-semibold text-warning">{crisisAt(focused.turn)}</p>
				{/if}
				<ul>
					{#each ranked as entry (entry.party.id)}
						<li class="flex items-center gap-1.5">
							<span
								class="inline-block size-2 rounded-full"
								style:background={colorOf(entry.party.id)}
								aria-hidden="true"
							></span>
							<span class="flex-1 {entry.party.member ? 'font-semibold' : ''}">
								{entry.party.acronym}
							</span>
							<span class="tabular-nums">{entry.share} %</span>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</div>

	<p class="text-xs text-muted">
		Sous la courbe, le bandeau indique le parti au gouvernement{polls.crises.length > 0
			? ' ; les plages ocre, les grandes crises'
			: ''}. Survolez la courbe pour le détail d’un trimestre.
	</p>

	<table class="sr-only">
		<caption>Intentions de vote au premier relevé de chaque année</caption>
		<thead>
			<tr>
				<th scope="col">Année</th>
				<th scope="col">Gouvernement</th>
				{#each polls.parties as party (party.id)}<th scope="col">{party.acronym}</th>{/each}
			</tr>
		</thead>
		<tbody>
			{#each yearly as point (point.turn)}
				<tr>
					<th scope="row">{point.year}</th>
					<td>{point.governing}</td>
					{#each polls.parties as party (party.id)}<td>{point.shares[party.id] ?? 0} %</td>{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>
