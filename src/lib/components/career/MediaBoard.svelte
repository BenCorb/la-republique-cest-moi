<script lang="ts">
	import { ChevronRight, Laugh, MapPin, Newspaper, Tv } from '@lucide/svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { MediaOutletView } from '#lib/game/app/view-model.ts';

	/**
	 * Médias en liste (audit B-21 : éléments homogènes, mieux comparés en lignes) :
	 * une ligne par média (genre, audience, relation en clair), ceux qui vous suivent
	 * d'abord, grisés sinon ; la ligne ouvre la fiche. La fiche du média porte sa ligne éditoriale, interviews et déjeuners
	 * (bouton grisé et motif en ⓘ).
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const media = $derived(session.snapshot.view?.career.media ?? null);
	const outlets = $derived(
		media ? [...media.outlets].sort((a, b) => Number(b.follows) - Number(a.follows)) : []
	);
	let chosen = $state<string | null>(null);
	const outlet = $derived(outlets.find((entry) => entry.mediaId === chosen) ?? null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function open(id: string): void {
		chosen = id;
		sheet?.show();
	}

	function iconOf(entry: MediaOutletView | null) {
		const kind = entry?.kindLabel ?? '';
		if (kind.startsWith('Chaîne')) return Tv;
		if (kind.includes('satirique')) return Laugh;
		if (kind.includes('régionale')) return MapPin;
		return Newspaper;
	}

	function add(entry: MediaOutletView, actionId: string): void {
		session.controller.addStep({ kind: 'action', id: actionId, target: entry.mediaId });
	}

	const THEME = 'var(--color-cat-media)';
	const planned = (entry: MediaOutletView): boolean =>
		entry.actions.some((action) => action.planned);
</script>

{#if media}
	<ul class="rc-rows" aria-label="Médias" style:--theme={THEME}>
		{#each outlets as entry (entry.mediaId)}
			{@const Icon = iconOf(entry)}
			<li data-testid="media-{entry.mediaId}">
				<button
					type="button"
					class="rc-row {entry.follows ? '' : 'rc-row--dim'}"
					aria-label="Voir le média : {entry.name}"
					aria-haspopup="dialog"
					data-testid="open-media-{entry.mediaId}"
					onclick={() => open(entry.mediaId)}
				>
					<span class="rc-row__swatch"><Icon class="size-4" aria-hidden="true" /></span>
					<span class="rc-row__main">
						<span class="rc-row__title">{entry.name}</span>
						<span class="rc-row__sub">
							{entry.kindLabel} · {entry.follows ? entry.audienceLabel : 'ne vous suit pas encore'}
						</span>
					</span>
					{#if planned(entry)}<span class="rc-row__tag">Prévu</span>{/if}
					<span class="rc-row__value !font-semibold">
						{entry.follows ? entry.relationLabel : '—'}
					</span>
					<ChevronRight class="rc-row__chev size-4" aria-hidden="true" />
				</button>
			</li>
		{/each}
	</ul>
	<p class="text-sm text-muted">
		La presse régionale vous suit dès le début, les médias nationaux à partir d’une exposition de
		{media.nationalExposure}. Les articles paraissent à la fin du trimestre.
	</p>

	<Sheet
		bind:this={sheet}
		theme={THEME}
		icon={iconOf(outlet)}
		mark={outlet ? (planned(outlet) ? 'Prévu' : outlet.relationLabel) : null}
		kicker={outlet ? `${outlet.kindLabel} · ${outlet.audienceLabel}` : null}
		title={outlet?.name ?? ''}
		sub={outlet?.line ?? null}
		testid="media-sheet"
		onclose={() => (chosen = null)}
	>
		{#if outlet}
			<div class="flex flex-col gap-3 text-sm" data-testid="media-sheet-{outlet.mediaId}">
				<p>{outlet.description}</p>
				<p>
					<span class="text-muted">Relation :</span>
					{outlet.relationLabel}{outlet.follows ? '' : ' · ne vous suit pas encore'}
				</p>
			</div>
		{/if}
		{#snippet foot()}
			{#if outlet}
				<span class="mr-auto flex flex-wrap items-center gap-2">
					{#each outlet.actions as action (action.actionId)}
						{#if action.planned}
							<span class="text-xs font-semibold text-positive">
								{action.label} : prévu ce trimestre
							</span>
						{:else}
							<span class="inline-flex items-center gap-1">
								<button
									type="button"
									class="rc-btn rc-btn--secondary rc-btn--sm"
									disabled={!action.addable}
									aria-label="{action.label} : {outlet.name}"
									onclick={() => add(outlet, action.actionId)}
								>
									{action.label}
								</button>
								{#if action.reason}
									<Tip text={action.reason} mark="icon">
										<span class="sr-only">Pourquoi ?</span>
									</Tip>
								{/if}
							</span>
						{/if}
					{/each}
				</span>
			{/if}
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}
