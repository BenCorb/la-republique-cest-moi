<script lang="ts">
	import { ArrowDown, ArrowUp, ChevronRight, Hourglass, Plus } from '@lucide/svelte';
	import { tip } from '#lib/components/common/tip.ts';
	import ResourceIcon from '#lib/components/common/ResourceIcon.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import { identityOf, type Identity } from '#lib/components/common/identity.ts';
	import type { AgendaCardView, ChipView } from '#lib/game/app/view-model.ts';
	import { cardMark } from './card-mark.ts';
	import Tip from '#lib/components/common/Tip.svelte';

	/**
	 * Carte d'agenda repliée (pistes UI 5 et 6, gabarit `rc-card` de B-21) : taille fixe quelle que soit la
	 * fenêtre (rendu homogène), aucune phrase. Pastille de temps au sablier bien en
	 * avant, coût en argent s'il y en a un, grande icône sur la couleur du thème,
	 * titre sur deux lignes, trois icônes d'effet au plus (sens et dé, détail en
	 * infobulle). Rien ne déborde du cadre. Le « + » ajoute au trimestre ; un clic
	 * sur la carte ouvre la vue agrandie.
	 */
	interface Props {
		entry: AgendaCardView;
		theme: Identity;
		timeCost: number;
		costs: readonly ChipView[];
		effects: readonly ChipView[];
		/** Ajout direct possible (ni cible ni format à choisir). */
		direct: boolean;
		addable: boolean;
		/** Jouable : un format ou une cible peut s'ajouter (voir `card-state.ts`). */
		playable: boolean;
		/** Libellé de l'action ajoutée par le « + » (format modeste d'une famille). */
		addLabel: string;
		reason: string | null;
		onOpen: () => void;
		onAdd: () => void;
	}

	let {
		entry,
		theme,
		timeCost,
		costs,
		effects,
		direct,
		addable,
		playable,
		addLabel,
		reason,
		onOpen,
		onAdd
	}: Props = $props();

	const Icon = $derived(actionIcon(entry.icon));
	const planned = $derived(entry.item.planned);
	/** Icônes d'effet : celles qui ont une identité visuelle, trois au plus. */
	const iconEffects = $derived(effects.filter((chip) => identityOf(chip.identity)));
	/** Place réservée au bouton de jeu : trois effets à côté du « + », deux à côté de « n formats ». */
	const effectRoom = $derived(direct ? 3 : 2);
	const shownEffects = $derived(
		iconEffects.length > effectRoom ? iconEffects.slice(0, effectRoom - 1) : iconEffects
	);
	const extraEffects = $derived(iconEffects.length - shownEffects.length);
	const money = $derived(costs[0] ?? null);
	/**
	 * Injouable (temps, budget, condition), même déjà au plan : grisée, motif en
	 * infobulle ; reste ouvrable pour le détail.
	 */
	const locked = $derived(!playable);

	/**
	 * Coût en argent pour la pastille étroite : sans signe, et en milliers dès
	 * 10 000 € (« 25 k€ ») ; le montant exact reste en infobulle.
	 */
	function compactMoney(value: string): string {
		const bare = value.replace(/^[−-]\s?/u, '');
		if (!/^[\d\s\u202f\u00a0]+\s?€$/u.test(bare)) return bare;
		const euros = Number(bare.replace(/[^\d]/gu, ''));
		return euros >= 10_000 ? `${Math.round(euros / 1_000)} k€` : bare;
	}

	function goesDown(chip: ChipView): boolean {
		return /^[−-]|↓/u.test(chip.value);
	}

	const mark = $derived(cardMark(entry));
	const ariaLabel = $derived(
		`${entry.item.label} — ${entry.kindLabel}${planned > 0 ? `, au plan ×${planned}` : ''}`
	);
	const playLabel = $derived(
		direct ? `Ajouter « ${addLabel} » au plan` : `Choisir comment jouer « ${entry.item.label} »`
	);
</script>

<!-- Gabarit unique `rc-card` (B-21) : bandeau du thème, sablier, coût, marque « Ce
     trimestre », tampon « +N » au plan ; titre sur deux lignes ; effets et « + ». -->
<div class="group relative h-[var(--size-card-h)] w-[var(--size-card-w)]">
	<button
		type="button"
		class="rc-card {planned > 0 ? 'rc-card--planned' : ''} {locked
			? 'rc-card--locked'
			: 'group-hover:-translate-y-1 motion-reduce:group-hover:translate-y-0'}"
		style:--theme={theme.color}
		aria-label={ariaLabel}
		aria-haspopup="dialog"
		use:tip={locked && reason ? reason : null}
		data-testid="card-{entry.id}"
		onclick={onOpen}
	>
		<span class="rc-card__band">
			<span class="rc-ico"><Icon class="size-11" strokeWidth={1.6} aria-hidden="true" /></span>
			<span class="rc-time rc-card__time">
				<Tip text="{timeCost} points de temps sur le trimestre" mark="none" passive>
					<Hourglass class="size-4" strokeWidth={2.25} aria-hidden="true" />
					<b class="tabular-nums">{timeCost}</b>
					<span class="sr-only">points de temps</span>
				</Tip>
			</span>
			{#if money}
				<span class="rc-price rc-card__price max-w-[45%] overflow-hidden">
					<Tip text={money.text} mark="none" passive class="min-w-0">
						<ResourceIcon identity={money.identity} size="xs" />
						<span class="truncate tabular-nums">{compactMoney(money.value)}</span>
						<span class="sr-only">({money.text})</span>
					</Tip>
				</span>
			{/if}
			{#if planned > 0}
				<span class="rc-card__count" aria-hidden="true">+{planned}</span>
			{/if}
			{#if mark}
				<span class="rc-card__mark">
					<mark.icon class="size-3" aria-hidden="true" />
					{mark.label}
				</span>
			{/if}
		</span>
		<span class="rc-card__body">
			<span class="flex min-w-0 flex-col gap-0.5">
				{#if entry.group}
					<!-- Rattachement (Mandat) : mention discrète, même style pour toutes les cartes. -->
					<span class="rc-card__kicker">{entry.group}</span>
				{/if}
				<span class="rc-card__title" lang="fr">
					{entry.item.label}
				</span>
			</span>
			<!-- Effets : à gauche ; la place du « + » est réservée à droite. -->
			<span class="rc-card__foot">
				<span class="rc-card__effects overflow-hidden {direct ? 'pr-9' : 'pr-[5.5rem]'}">
					{#each shownEffects as chip, index (index)}
						<span
							class="rc-eff rc-eff--{chip.sense === 'neutral' ? 'risk' : chip.sense} shrink-0"
							data-sense={chip.sense}
						>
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
					{#if extraEffects > 0}
						<span class="text-xs font-semibold text-muted">
							<Tip
								text={iconEffects
									.slice(shownEffects.length)
									.map((chip) => chip.text)
									.join(' · ')}
								mark="none"
								passive
							>
								+{extraEffects}
							</Tip>
						</span>
					{/if}
				</span>
			</span>
		</span>
	</button>
	<!-- Jouer la carte, dans le cadre. Contextuel : « + » ajoute d'un clic ; s'il faut
	     choisir un format ou une cible, « n formats › » ou « Choisir › » ouvre la fiche. -->
	{#if direct}
		<button
			type="button"
			class="rc-play absolute right-2.5 bottom-2.5 transition-[translate,scale] group-hover:-translate-y-1 motion-reduce:group-hover:translate-y-0"
			aria-label={playLabel}
			disabled={locked}
			data-testid="play-{entry.id}"
			onclick={addable ? onAdd : onOpen}
		>
			<Plus class="size-[18px]" strokeWidth={2.5} aria-hidden="true" />
		</button>
	{:else}
		<button
			type="button"
			class="rc-formats absolute right-2.5 bottom-3 transition-[translate] group-hover:-translate-y-1 hover:border-ink motion-reduce:group-hover:translate-y-0"
			aria-label={playLabel}
			data-testid="play-{entry.id}"
			onclick={onOpen}
		>
			{entry.item.targets ? 'Choisir' : `${entry.formatCount} formats`}
			<ChevronRight class="size-3" aria-hidden="true" />
		</button>
	{/if}
</div>
