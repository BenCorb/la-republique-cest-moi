<script lang="ts">
	/**
	 * Barre compacte 0–100 des cartes résumées (B-19) : une valeur, ou une
	 * fourchette (`upTo`) pour un sondage. Le nombre est toujours écrit à côté ;
	 * la barre ne fait que le souligner.
	 */
	interface Props {
		label: string;
		value: number;
		/** Haut de la fourchette (sondage), sinon barre pleine jusqu'à `value`. */
		upTo?: number | null;
		color: string;
		/** Repères de seuil publics, en %. */
		ticks?: readonly number[];
		height?: number;
	}

	let { label, value, upTo = null, color, ticks = [], height = 8 }: Props = $props();
	const clamp = (amount: number): number => Math.max(0, Math.min(100, amount));
</script>

<div
	class="relative w-full overflow-hidden rounded-sm bg-sidebar"
	style:height="{height}px"
	role="meter"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={100}
	aria-valuenow={value}
	aria-valuetext={upTo === null ? `${value}` : `${value} à ${upTo}`}
>
	{#if upTo === null}
		<span class="absolute inset-y-0 left-0" style:width="{clamp(value)}%" style:background={color}
		></span>
	{:else}
		<span
			class="absolute inset-y-0"
			style:left="{clamp(value)}%"
			style:width="{Math.max(1, clamp(upTo) - clamp(value))}%"
			style:background={color}
		></span>
	{/if}
	{#each ticks as tick (tick)}
		<span class="absolute inset-y-0 w-0.5 bg-surface" style:left="{tick}%" aria-hidden="true"
		></span>
	{/each}
</div>
