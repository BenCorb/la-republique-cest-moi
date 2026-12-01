<script lang="ts">
	import { Dices, Hourglass, Trophy } from '@lucide/svelte';
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import { themeIdentity } from '#lib/components/common/identity.ts';
	import { DEAL, dealDelay } from '#lib/components/common/motion.ts';
	import type { PlayedCardView } from '#lib/game/app/view-model.ts';

	/**
	 * Dépouillement du trimestre (B-26) : les activités jouées, retournées une à une
	 * dans l'ordre du plan, chacune avec ce qu'elle a réellement rapporté. Une issue
	 * contrastée fait rouler le dé puis pose son tampon (« Heureux hasard », « Raté »).
	 * Le contenu est entier dès l'ouverture : seule la mise en scène est différée.
	 */
	interface Props {
		cards: readonly PlayedCardView[];
	}

	let { cards }: Props = $props();
	/** Deux pastilles au plus par carte : le reste est au journal. */
	const VISIBLE = 2;
</script>

<ol class="rc-deal" aria-label="Activités du trimestre écoulé" data-testid="note-deal">
	{#each cards as card, index (card.key)}
		{@const identity = themeIdentity(card.theme)}
		{@const Icon = card.icon ? actionIcon(card.icon) : identity.icon}
		{@const delay = dealDelay(index, cards.length)}
		<li
			class="rc-deal__card {card.outcome ? `rc-deal__card--${card.outcome}` : ''} {card.best
				? 'rc-deal__card--best'
				: ''}"
			style:--theme={identity.color}
			style:--deal-delay="{delay}ms"
			style:--roll-delay="{delay + DEAL.flip}ms"
			style:--mark-delay="{delay + DEAL.flip + (card.outcome ? DEAL.roll : 0)}ms"
			data-testid="note-deal-card"
			data-outcome={card.outcome ?? 'normal'}
		>
			<span class="rc-deal__band" aria-hidden="true">
				<span class="rc-deal__time"><Hourglass class="size-[11px]" />{card.timeCost}</span>
				<Icon class="size-5" />
				{#if card.outcome}
					<span class="rc-deal__die"><Dices class="size-4" /></span>
				{/if}
			</span>
			<span class="rc-deal__title" lang="fr">{card.label}</span>
			{#if card.chips.length > 0}
				<span class="rc-deal__chips">
					{#each card.chips.slice(0, VISIBLE) as chip, chipIndex (chipIndex)}
						<EffectChip {chip} />
					{/each}
				</span>
			{:else}
				<span class="rc-deal__none">Sans effet chiffré</span>
			{/if}
			{#if card.outcome}
				<span
					class="rc-deal__mark rc-stamp {card.outcome === 'lucky'
						? 'rc-stamp--positive'
						: 'rc-stamp--danger'}"
				>
					{card.outcomeLabel}
				</span>
			{:else if card.best}
				<span class="rc-deal__mark rc-deal__mark--best">
					<Trophy class="size-3" aria-hidden="true" /><span>Le coup du trimestre</span>
				</span>
			{/if}
		</li>
	{/each}
</ol>
