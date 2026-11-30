<script lang="ts">
	import Tip from '#lib/components/common/Tip.svelte';
	import { ArrowDown, ArrowUp, Hourglass } from '@lucide/svelte';
	import ResourceIcon from '#lib/components/common/ResourceIcon.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import { identityOf, themeIdentity } from '#lib/components/common/identity.ts';
	import type { ActionIcon } from '#lib/game/content/types.ts';
	import type { ChipView } from '#lib/game/app/view-model.ts';

	/**
	 * Carte en lecture seule (B-21, gabarit `rc-card`) : la même face que l'agenda,
	 * sans bouton, pour la note de cabinet, le journal ou un bilan. Trois effets au
	 * plus, en icône et flèche de sens ; le détail reste en infobulle.
	 */
	interface Props {
		label: string;
		icon: ActionIcon | null;
		theme: string | null;
		timeCost: number;
		effects?: readonly ChipView[];
	}

	let { label, icon, theme, timeCost, effects = [] }: Props = $props();
	const identity = $derived(themeIdentity(theme));
	const Icon = $derived(icon ? actionIcon(icon) : identity.icon);
	const shown = $derived(effects.filter((chip) => identityOf(chip.identity)).slice(0, 3));
	const goesDown = (chip: ChipView): boolean => /^[−-]|↓/u.test(chip.value);
</script>

<div class="rc-card shrink-0 hover:!translate-y-0" style:--theme={identity.color}>
	<span class="rc-card__band" aria-hidden="true">
		<span class="rc-ico"><Icon class="size-11" strokeWidth={1.6} /></span>
		{#if timeCost > 0}
			<span class="rc-time rc-card__time">
				<Hourglass class="size-4" strokeWidth={2.25} /><b class="tabular-nums">{timeCost}</b>
			</span>
		{/if}
	</span>
	<span class="rc-card__body">
		<span class="rc-card__title" lang="fr">{label}</span>
		<span class="rc-card__foot">
			<span class="rc-card__effects">
				{#each shown as chip, index (index)}
					<span class="rc-eff rc-eff--{chip.sense === 'neutral' ? 'risk' : chip.sense}">
						<Tip text={chip.text} mark="none" passive class="!gap-0">
							<ResourceIcon identity={chip.identity} size="md" />
							{#if goesDown(chip)}
								<ArrowDown class="rc-eff__arrow size-3.5" strokeWidth={2.5} aria-hidden="true" />
							{:else}
								<ArrowUp class="rc-eff__arrow size-3.5" strokeWidth={2.5} aria-hidden="true" />
							{/if}
						</Tip>
						<span class="sr-only">{chip.text}</span>
					</span>
				{/each}
			</span>
		</span>
	</span>
</div>
