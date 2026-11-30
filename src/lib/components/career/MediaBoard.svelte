<script lang="ts">
	import { ChevronRight, Laugh, MapPin, Newspaper, Tv } from '@lucide/svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { MediaOutletView } from '#lib/game/app/view-model.ts';

	/**
	 * Médias en cartes (refonte de l'onglet Politique, B-21) : une carte par média
	 * (genre, audience, relation en clair), ceux qui vous suivent d'abord, grisés
	 * sinon. La fiche du média porte sa ligne éditoriale, interviews et déjeuners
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

	/** Genre court pour le surtitre de la carte (la fiche garde le libellé complet). */
	const shortKind = (kind: string): string =>
		kind.replace('Chaîne d’information continue', 'Chaîne d’info').replace('Hebdomadaire', 'Hebdo');
	const THEME = 'var(--color-cat-media)';
	const planned = (entry: MediaOutletView): boolean =>
		entry.actions.some((action) => action.planned);
</script>

{#if media}
	<ul class="rc-hand" aria-label="Médias">
		{#each outlets as entry (entry.mediaId)}
			<li>
				<InfoCard
					theme={THEME}
					icon={iconOf(entry)}
					mark={planned(entry) ? 'Prévu' : entry.follows ? entry.relationLabel : null}
					kicker={shortKind(entry.kindLabel)}
					title={entry.name}
					hint={entry.line}
					dim={!entry.follows}
					testid="media-{entry.mediaId}"
				>
					{entry.follows ? entry.audienceLabel : 'Ne vous suit pas encore'}
					{#snippet foot()}
						<button
							type="button"
							class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
							aria-label="Voir le média : {entry.name}"
							data-testid="open-media-{entry.mediaId}"
							onclick={() => open(entry.mediaId)}
						>
							Voir<ChevronRight class="size-3.5" aria-hidden="true" />
						</button>
					{/snippet}
				</InfoCard>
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
