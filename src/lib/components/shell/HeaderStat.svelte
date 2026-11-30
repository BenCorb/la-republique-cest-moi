<script lang="ts">
	import { tip } from '#lib/components/common/tip.ts';
	import { ArrowDown, ArrowRight, ArrowUp } from '@lucide/svelte';
	import { identityOf } from '#lib/components/common/identity.ts';
	import type { GaugeDescription } from '#lib/game/app/format.ts';
	import type { ChipSense } from '#lib/game/app/view-model.ts';

	/**
	 * Cellule de l'en-tête (P3-26, redesign B-21) : même gabarit pour chaque
	 * indicateur — médaillon de la ressource, valeur forte, puis variation prévue
	 * (ressource) ou mot du palier et jauge.
	 */
	interface Props {
		identity: string;
		label: string;
		value: string;
		/** Montant exact quand `value` est abrégé (« 1,34 M€ », B-08) : infobulle et lecteur d'écran. */
		fullValue?: string | null;
		/** Ressource non bornée : variation prévue (abrégée, et exacte) et son sens. */
		forecast?: {
			readonly text: string;
			readonly fullText?: string;
			readonly trend: -1 | 0 | 1;
			/** Direction seulement (non chiffrée) : pas de suffixe « prévu ». */
			readonly unread?: boolean;
		} | null;
		/** Jauge 0–100 : palier, repères et prévision éventuelle. */
		gauge?: GaugeDescription | null;
		gaugeForecast?: number | null;
		/** Variation du dernier tour, affichée brièvement à la fermeture de la note (piste UI 8). */
		flash?: { readonly text: string; readonly sense: ChipSense } | null;
		testId?: string;
	}

	let {
		identity,
		label,
		value,
		fullValue = null,
		forecast = null,
		gauge = null,
		gaugeForecast = null,
		flash = null,
		testId
	}: Props = $props();
	const resolved = $derived(identityOf(identity));
	const color = $derived(resolved?.color ?? 'var(--color-primary)');
	const arrow = $derived(
		!forecast || forecast.trend === 0
			? { icon: ArrowRight, tone: 'text-muted', flash: 'neutral' as const }
			: forecast.trend > 0
				? { icon: ArrowUp, tone: 'text-positive', flash: 'gain' as const }
				: { icon: ArrowDown, tone: 'text-danger', flash: 'cost' as const }
	);
	/** Cellule au rouge : santé ou stress en danger seulement (le reste n'est pas une urgence). */
	const alert = $derived(
		gauge?.tone === 'danger' && (identity === 'player.health' || identity === 'player.stress')
	);
	const clamp = (n: number): number => Math.max(0, Math.min(100, n));
	const ghost = $derived.by(() => {
		if (!gauge || gaugeForecast === null || gaugeForecast === gauge.value) return null;
		const low = clamp(Math.min(gaugeForecast, gauge.value));
		return { left: low, width: clamp(Math.max(gaugeForecast, gauge.value)) - low };
	});
</script>

<!-- Cellule de l'indicateur (B-21, `rc-stat`) : médaillon teinté, valeur forte, puis
     variation prévue (ressource) ou mot du palier et jauge (0–100). Le libellé reste
     pour le lecteur d'écran ; la couleur et l'icône portent l'identité. Infobulle seulement
     sur un montant ou une prévision arrondis (valeur exacte). -->
<div class="rc-stat rc-flashhost min-w-0 {alert ? 'rc-stat--alert' : ''}" style:--res={color}>
	<span class="rc-stat__ico" aria-hidden="true">
		{#if resolved}<resolved.icon class="size-5" />{/if}
	</span>
	<dt class="sr-only">{label}</dt>
	<dd class="flex min-w-0 items-baseline gap-2">
		<span
			class="rc-stat__value tabular-nums"
			data-testid={testId}
			use:tip={fullValue && fullValue !== value ? fullValue : undefined}
		>
			{#if fullValue && fullValue !== value}<span aria-hidden="true">{value}</span><span
					class="sr-only"
				>
					{fullValue}
				</span>{:else}{value}{/if}
		</span>
		{#if flash}
			<span
				class="rc-flash rc-flash--{flash.sense === 'gain'
					? 'gain'
					: flash.sense === 'cost'
						? 'cost'
						: 'risk'}"
				aria-hidden="true"
			>
				{flash.text}
			</span>
		{/if}
	</dd>
	<dd class="rc-stat__sub col-start-2 min-w-0">
		{#if gauge}
			<span class="grid w-full min-w-0 gap-1">
				<span class="flex min-w-0 items-baseline gap-1">
					<span class="truncate">{gauge.label}</span>
					{#if ghost}<span class="shrink-0 tabular-nums">→ {gaugeForecast}</span>{/if}
				</span>
				<span
					class="rc-gauge w-24 max-w-full"
					style:--v={clamp(gauge.value)}
					role="meter"
					aria-label={label}
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={gauge.value}
					aria-valuetext="{gauge.value} sur 100, {gauge.label}{ghost
						? `, ${gaugeForecast} prévu en fin de trimestre`
						: ''}"
				>
					<span class="rc-gauge__fill"></span>
					{#if ghost}
						<span class="rc-gauge__ghost" style:left="{ghost.left}%" style:width="{ghost.width}%"
						></span>
					{/if}
				</span>
			</span>
		{:else if forecast}
			{@const detail =
				forecast.fullText && forecast.fullText !== forecast.text ? forecast.fullText : null}
			<!-- Une ligne, jamais de débordement : le détail passe en infobulle. -->
			<span
				class="flex min-w-0 items-center gap-1 whitespace-nowrap tabular-nums"
				use:tip={detail ?? undefined}
			>
				<span class="sr-only">Prévu ce trimestre : {detail ?? forecast.text}</span>
				<span
					class="flex min-w-0 items-center gap-0.5 {arrow.tone} font-semibold"
					aria-hidden="true"
				>
					<arrow.icon class="size-3 shrink-0" />
					<span class="truncate">{forecast.text}</span>
				</span>
				{#if !forecast.unread}<span class="rc-stat__hint" aria-hidden="true">prévu</span>{/if}
			</span>
		{/if}
	</dd>
</div>
