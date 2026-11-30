<script lang="ts">
	import {
		ArrowDown,
		ArrowUp,
		Clock,
		ChevronRight,
		Hourglass,
		Plus,
		RefreshCw,
		TriangleExclamationPoint
	} from '@lucide/svelte';
	import ResourceIcon from '#lib/components/common/ResourceIcon.svelte';
	import { actionIcon } from '#lib/components/common/action-icons.ts';
	import { identityOf, type Identity } from '#lib/components/common/identity.ts';
	import type { AgendaCardView, ChipView } from '#lib/game/app/view-model.ts';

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
	/** Hors de portée : grisée, motif en infobulle ; reste ouvrable pour le détail. */
	const locked = $derived(direct && !addable && !entry.item.pocket && planned === 0);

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

	const KIND_MARK = {
		rotation: RefreshCw,
		context: TriangleExclamationPoint,
		opportunity: Clock
	} as const;
	const Mark = $derived(entry.kind === 'always' ? null : KIND_MARK[entry.kind]);
	/** Carte tirée (main du trimestre) : liseré doré et mention « Ce trimestre ». */
	const drawn = $derived(entry.kind === 'rotation' || entry.kind === 'opportunity');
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
		class="rc-card {drawn ? 'rc-card--drawn' : ''} {planned > 0 && !drawn
			? 'rc-card--planned'
			: ''} {locked
			? 'rc-card--locked'
			: 'group-hover:-translate-y-1 motion-reduce:group-hover:translate-y-0'}"
		style:--theme={theme.color}
		aria-label={ariaLabel}
		aria-haspopup="dialog"
		title={locked && reason ? reason : undefined}
		data-testid="card-{entry.id}"
		onclick={onOpen}
	>
		<span class="rc-card__band">
			<span class="rc-ico"><Icon class="size-11" strokeWidth={1.6} aria-hidden="true" /></span>
			<span class="rc-time rc-card__time" title="{timeCost} points de temps sur le trimestre">
				<Hourglass class="size-4" strokeWidth={2.25} aria-hidden="true" />
				<b class="tabular-nums">{timeCost}</b>
				<span class="sr-only">points de temps</span>
			</span>
			{#if money}
				<span class="rc-price rc-card__price max-w-[45%] overflow-hidden" title={money.text}>
					<ResourceIcon identity={money.identity} size="xs" />
					<span class="truncate tabular-nums">{compactMoney(money.value)}</span>
					<span class="sr-only">({money.text})</span>
				</span>
			{/if}
			{#if planned > 0}
				<span class="rc-card__count" aria-hidden="true">+{planned}</span>
			{/if}
			{#if Mark}
				<span class="rc-card__mark" title={entry.kindLabel}>
					<Mark class="size-3" aria-hidden="true" />
					{drawn ? 'Ce trimestre' : entry.kindLabel}
				</span>
			{/if}
		</span>
		<span class="rc-card__body">
			<span class="flex min-w-0 flex-col gap-0.5">
				{#if entry.group}
					<!-- Rattachement (Mandat) : mention discrète, même style pour toutes les cartes. -->
					<span class="rc-card__kicker">{entry.group}</span>
				{/if}
				<span class="rc-card__title" lang="fr" title={entry.item.label}>
					{entry.item.label}
				</span>
			</span>
			<!-- Effets : à gauche ; la place du « + » est réservée à droite. -->
			<span class="rc-card__foot">
				<span class="rc-card__effects overflow-hidden {direct ? 'pr-9' : 'pr-[5.5rem]'}">
					{#each shownEffects as chip, index (index)}
						<span
							class="rc-eff rc-eff--{chip.sense === 'neutral' ? 'risk' : chip.sense} shrink-0"
							title={chip.text}
							data-sense={chip.sense}
						>
							<ResourceIcon identity={chip.identity} size="md" />
							{#if goesDown(chip)}
								<ArrowDown class="rc-eff__arrow size-3.5" strokeWidth={2.5} aria-hidden="true" />
							{:else}
								<ArrowUp class="rc-eff__arrow size-3.5" strokeWidth={2.5} aria-hidden="true" />
							{/if}
							<span class="sr-only">{chip.text}</span>
						</span>
					{/each}
					{#if extraEffects > 0}
						<span
							class="text-xs font-semibold text-muted"
							title={iconEffects
								.slice(shownEffects.length)
								.map((chip) => chip.text)
								.join(' · ')}
						>
							+{extraEffects}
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
			title={locked && reason ? reason : 'Ajouter au trimestre'}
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
