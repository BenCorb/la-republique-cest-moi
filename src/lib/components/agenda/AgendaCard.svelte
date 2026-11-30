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
	 * Carte d'agenda repliée (pistes UI 5 et 6) : taille fixe quelle que soit la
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
	const locked = $derived(direct && !addable && !entry.item.pocket);

	const SENSE_TONE = {
		gain: 'text-positive',
		cost: 'text-danger',
		risk: 'text-warning',
		neutral: 'text-muted'
	} as const;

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

<div class="group relative h-60 w-44 {locked ? 'opacity-60' : ''}">
	<button
		type="button"
		class="flex h-full w-full flex-col overflow-hidden rounded-xl border-2 bg-surface p-0 text-left text-ink shadow-sm transition-[translate,box-shadow] duration-150 group-hover:-translate-y-1 group-hover:shadow-lg motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 {drawn
			? 'drawn'
			: ''}"
		style:border-color={planned > 0 ? theme.color : 'var(--color-line)'}
		aria-label={ariaLabel}
		aria-haspopup="dialog"
		title={locked && reason ? reason : undefined}
		data-testid="card-{entry.id}"
		onclick={onOpen}
	>
		<!-- Illustration : aplat du thème, temps, coût, marque de rotation, tampon « ×N ». -->
		<span
			class="relative grid h-[6.5rem] w-full shrink-0 place-items-center text-surface"
			style:background={theme.color}
		>
			<Icon class="size-11 opacity-95" strokeWidth={1.6} aria-hidden="true" />
			<span
				class="absolute top-1.5 left-1.5 flex items-center gap-1 rounded-full bg-surface py-0.5 pr-2 pl-1.5 text-res-time shadow"
				title="{timeCost} points de temps sur le trimestre"
			>
				<Hourglass class="size-4" strokeWidth={2.25} aria-hidden="true" />
				<span class="font-display text-base leading-none font-bold tabular-nums">{timeCost}</span>
				<span class="sr-only">points de temps</span>
			</span>
			{#if money}
				<span
					class="absolute top-1.5 right-1.5 flex max-w-[45%] items-center gap-0.5 overflow-hidden rounded-full bg-surface px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-danger tabular-nums shadow"
					title={money.text}
				>
					<ResourceIcon identity={money.identity} size="xs" />
					<span class="truncate">{compactMoney(money.value)}</span>
					<span class="sr-only">({money.text})</span>
				</span>
			{/if}
			{#if planned > 0}
				<span
					class="stamp absolute bottom-1.5 left-1.5 rounded px-1.5 font-display text-sm font-bold text-surface"
					aria-hidden="true"
				>
					×{planned}
				</span>
			{/if}
			{#if Mark}
				<!-- Carte tirée : mention « Ce trimestre » bien visible (même gabarit). -->
				<span
					class="absolute right-1.5 bottom-1.5 flex items-center gap-1 rounded-full bg-drawn px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-ink uppercase shadow"
					title={entry.kindLabel}
				>
					<Mark class="size-3" aria-hidden="true" />
					{drawn ? 'Ce trimestre' : entry.kindLabel}
				</span>
			{/if}
		</span>
		<span class="flex min-h-0 flex-1 flex-col justify-between px-2.5 pt-2 pb-2.5">
			<span class="flex min-w-0 flex-col gap-0.5">
				{#if entry.group}
					<!-- Rattachement (Mandat) : mention discrète, même style pour toutes les cartes. -->
					<span
						class="truncate text-[10px] font-bold tracking-wider uppercase"
						style:color={theme.color}
					>
						{entry.group}
					</span>
				{/if}
				<span
					class="line-clamp-2 font-display text-[15px] leading-tight font-bold break-words hyphens-auto text-primary"
					lang="fr"
					title={entry.item.label}
				>
					{entry.item.label}
				</span>
			</span>
			<!-- Effets : à gauche ; la place du « + » est réservée à droite. -->
			<span class="flex h-6 items-center gap-2 overflow-hidden {direct ? 'pr-10' : 'pr-[5.5rem]'}">
				{#each shownEffects as chip, index (index)}
					<span
						class="flex shrink-0 items-center {SENSE_TONE[chip.sense]}"
						title={chip.text}
						data-sense={chip.sense}
					>
						<ResourceIcon identity={chip.identity} size="sm" />
						{#if goesDown(chip)}
							<ArrowDown class="size-3.5" strokeWidth={2.5} aria-hidden="true" />
						{:else}
							<ArrowUp class="size-3.5" strokeWidth={2.5} aria-hidden="true" />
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
	</button>
	<!-- Jouer la carte, dans le cadre. Contextuel : « + » ajoute d'un clic ; s'il faut
	     choisir un format ou une cible, un bouton « choix » au contour ouvre la fiche. -->
	{#if direct}
		<button
			type="button"
			class="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-primary text-surface shadow transition-[translate,scale] group-hover:-translate-y-1 hover:scale-110 disabled:bg-line disabled:text-muted motion-reduce:transition-none motion-reduce:group-hover:translate-y-0"
			aria-label={playLabel}
			title={locked && reason ? reason : 'Ajouter au trimestre'}
			disabled={locked}
			data-testid="play-{entry.id}"
			onclick={addable ? onAdd : onOpen}
		>
			<Plus class="size-4.5" strokeWidth={2.5} aria-hidden="true" />
		</button>
	{:else}
		<button
			type="button"
			class="absolute right-2 bottom-2.5 flex h-6 items-center gap-0.5 rounded-md border border-line bg-canvas px-1.5 text-[11px] font-semibold whitespace-nowrap text-ink transition-[translate] group-hover:-translate-y-1 hover:border-muted motion-reduce:transition-none motion-reduce:group-hover:translate-y-0"
			aria-label={playLabel}
			data-testid="play-{entry.id}"
			onclick={onOpen}
		>
			{entry.item.targets ? 'Choisir' : `${entry.formatCount} formats`}
			<ChevronRight class="size-3" aria-hidden="true" />
		</button>
	{/if}
</div>

<style>
	.drawn {
		box-shadow:
			0 0 0 2px var(--color-drawn),
			0 4px 14px -4px var(--color-drawn);
	}

	.stamp {
		background: rgb(0 0 0 / 0.4);
	}
</style>
