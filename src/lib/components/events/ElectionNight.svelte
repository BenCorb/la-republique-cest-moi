<script lang="ts">
	import type { BallotReportView } from '#lib/game/app/view-model.ts';

	/**
	 * Soir d'élection (B-26) : les résultats du tour décisif montent comme sur le
	 * plateau de télévision, le vôtre en couleur, puis le tampon de la Une tombe
	 * (« Victoire », « Défaite »). Les chiffres sont écrits d'emblée ; seule la
	 * mise en scène est différée. Le procès-verbal complet suit, inchangé.
	 */
	interface Props {
		report: BallotReportView;
		won: boolean;
	}

	let { report, won }: Props = $props();
	/** Quatre listes au plus : la vôtre toujours, les autres par score. */
	const MAX_ROWS = 4;
	/** Écart entre deux barres et durée de la montée, en millisecondes. */
	const STAGGER = 90;
	const RISE = 400;

	const decisive = $derived(
		!report.pending && report.rows.some((row) => row.secondRoundValue !== null)
	);
	const rows = $derived.by(() => {
		const scored = report.rows
			.map((row) => ({
				...row,
				value: decisive ? (row.secondRoundValue ?? null) : row.firstRoundValue,
				text: decisive ? row.secondRound : row.firstRound
			}))
			.filter((row): row is typeof row & { value: number; text: string } => row.value !== null)
			.sort((left, right) => right.value - left.value);
		const top = scored.slice(0, MAX_ROWS);
		const mine = scored.find((row) => row.mine);
		return mine && !top.includes(mine) ? [...top.slice(0, MAX_ROWS - 1), mine] : top;
	});
	const scale = $derived(Math.max(50, ...rows.map((row) => row.value)));
</script>

<div
	class="rc-tv"
	style:--stamp-delay="{(rows.length - 1) * STAGGER + RISE}ms"
	data-testid="election-night"
>
	<div class="rc-tv__head">
		<p class="rc-tv__round">Résultats du {decisive ? 'second' : 'premier'} tour</p>
		<span
			class="rc-tv__stamp rc-stamp rc-stamp--lg {won ? 'rc-stamp--positive' : 'rc-stamp--danger'}"
		>
			{won ? 'Victoire' : 'Défaite'}
		</span>
	</div>
	<ul class="rc-tv__bars" aria-label="Résultats du {decisive ? 'second' : 'premier'} tour">
		{#each rows as row, index (row.key)}
			<li class="rc-tv__row {row.mine ? 'rc-tv__row--mine' : ''}">
				<span class="rc-tv__name">
					{row.name}
					<span class="rc-tv__label">{row.label}</span>
				</span>
				<span class="rc-tv__track" aria-hidden="true">
					<span
						class="rc-tv__fill"
						style:width="{(row.value / scale) * 100}%"
						style:--bar-delay="{index * STAGGER}ms"
					></span>
				</span>
				<span class="rc-tv__value" style:--bar-delay="{index * STAGGER + RISE - 120}ms">
					{row.text}
				</span>
			</li>
		{/each}
	</ul>
</div>
