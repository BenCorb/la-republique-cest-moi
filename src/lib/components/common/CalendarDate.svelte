<script lang="ts">
	/**
	 * Date mise en forme de feuillet de calendrier (P3-26) : trimestre en bandeau,
	 * année en grand. La transition de trimestre reste à P3-14 ; le libellé
	 * complet est fourni pour les lecteurs d'écran par l'appelant.
	 */
	interface Props {
		/** « T2 2004 ». */
		label: string;
	}

	let { label }: Props = $props();
	const parts = $derived.by(() => {
		const [quarter = label, year = ''] = label.split(' ');
		return { quarter, year };
	});
</script>

<span class="rc-cal block" aria-hidden="true">
	<span class="rc-cal__q block">{parts.quarter}</span>
	<span class="rc-cal__y block tabular-nums">{parts.year}</span>
</span>
