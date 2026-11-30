<script lang="ts">
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import type { FixedLineView } from '#lib/game/app/view-model.ts';

	/** « Fixe ce trimestre » (D-02) : revenus et charges certains, hors actions du plan. */
	interface Props {
		lines: readonly FixedLineView[];
	}

	let { lines }: Props = $props();
</script>

<!-- Grille de petites fiches (B-21) : libellé à gauche, pastilles à droite. -->
<div class="flex flex-col gap-2" data-testid="fixed">
	{#if lines.length === 0}
		<p class="text-sm text-muted">Aucun revenu ni charge fixe ce trimestre.</p>
	{:else}
		<ul class="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2">
			{#each lines as line (line.key)}
				<li
					class="flex items-center justify-between gap-2 rounded-md border border-line bg-surface px-3 py-2 text-sm"
				>
					<span class="min-w-0">{line.label}</span>
					<span class="flex shrink-0 flex-wrap justify-end gap-1">
						{#each line.chips as chip, index (index)}
							<EffectChip {chip} />
						{/each}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
	<p class="text-xs text-muted">
		Revenus et charges certains du trimestre, hors actions du plan ; prélevés à la résolution.
	</p>
</div>
