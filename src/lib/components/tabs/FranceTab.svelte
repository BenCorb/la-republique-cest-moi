<script lang="ts">
	import { ChartBar, Flag, Gavel, Newspaper } from '@lucide/svelte';
	import TierBadge from '#lib/components/common/TierBadge.svelte';
	import NewsPanel from '#lib/components/news/NewsPanel.svelte';
	import WorldPanel from '#lib/components/world/WorldPanel.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import Tile from './Tile.svelte';

	/**
	 * Onglet La France en tableau de bord (D-02, B-19) : intentions de vote et
	 * contexte national côte à côte, la presse du trimestre en coupures, puis les
	 * institutions. Programmes, adhésion, réformes et archives de presse en détail.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
	const TONE_COLOR = {
		good: 'var(--color-positive)',
		neutral: 'var(--color-res-electoral)',
		warning: 'var(--color-warning)',
		danger: 'var(--color-danger)'
	} as const;
	/** Échelle des barres d'intentions : le premier parti remplit la barre. */
	const top = $derived(Math.max(1, ...(view?.world.parties.map((party) => party.share) ?? [1])));
	const latest = $derived(view?.news[0] ?? null);
</script>

{#if view}
	{@const world = view.world}
	<div class="@container">
		<div class="tiles">
			<Tile
				id="parties"
				title="Intentions de vote"
				icon={ChartBar}
				summary={view.sections.parties}
				detailLabel="Programmes, dirigeants et adhésion"
			>
				<div class="rc-race">
					{#each world.parties as party (party.id)}
						<div
							class="rc-race__row !grid-cols-[28px_minmax(0,11rem)_minmax(0,1fr)_3rem] {party.member
								? 'rc-race__row--you'
								: ''}"
						>
							<span
								class="rc-medal rc-medal--sm {party.acronym.length > 2 ? '!text-[9px]' : ''}"
								style:--theme={party.member
									? 'var(--color-cat-party)'
									: party.governing
										? 'var(--color-primary)'
										: 'var(--color-muted)'}
								aria-hidden="true"
							>
								{party.acronym.slice(0, 3)}
							</span>
							<span class="rc-race__name min-w-0 truncate" title={party.name}>
								<span class="sr-only">{party.acronym} · </span>{party.name}
							</span>
							<span
								class="rc-race__track"
								role="img"
								aria-label="Intentions de vote : {party.name}, {party.share} %"
							>
								<span class="rc-race__bar" style:width="{Math.round((party.share / top) * 100)}%"
								></span>
							</span>
							<span class="rc-race__pct tabular-nums">{party.share} %</span>
						</div>
					{/each}
				</div>
				<p class="text-xs text-muted">
					Part de chaque parti dans les intentions de vote · gouvernement : {world.governingParty}.
				</p>
				{#snippet detail()}
					<WorldPanel {session} part="parties" />
				{/snippet}
			</Tile>

			<Tile
				id="context"
				title="Contexte national"
				icon={Flag}
				summary={view.sections.context}
				detailLabel="Exécutif, époque et indicateurs en détail"
			>
				<dl class="flex flex-col gap-2 text-sm">
					<div class="flex items-baseline justify-between gap-2">
						<dt>Gouvernement</dt>
						<dd class="text-right font-semibold">{world.governingParty}</dd>
					</div>
					<div class="flex items-baseline justify-between gap-2">
						<dt>Époque</dt>
						<dd class="text-right font-semibold">{world.era.label}</dd>
					</div>
					{#each world.indicators as indicator (indicator.id)}
						<div class="flex items-center justify-between gap-2">
							<dt>{indicator.name}</dt>
							<dd>
								<TierBadge label={indicator.gauge.label} color={TONE_COLOR[indicator.gauge.tone]} />
							</dd>
						</div>
					{/each}
				</dl>
				{#if world.executive.cohabitation}
					<p class="text-xs text-warning">Cohabitation au sommet de l’État.</p>
				{/if}
				{#snippet detail()}
					<WorldPanel {session} part="context" />
				{/snippet}
			</Tile>

			<Tile
				id="press"
				title="La presse du trimestre"
				icon={Newspaper}
				summary={view.sections.press}
				detailLabel="Toutes les actualités"
				wide
				bare
			>
				{#if !latest}
					<p class="text-sm text-muted">Pas encore de nouvelles.</p>
				{:else}
					<ul class="flex flex-wrap items-start gap-6 px-1 py-2">
						{#each latest.items.slice(0, 3) as item, index (item.key)}
							<li
								class="rc-press w-[17rem] max-w-full"
								style:rotate={['-0.6deg', '0.8deg', '-1deg'][index]}
							>
								<div class="rc-press__paper">
									<span class="min-w-0 truncate">{item.media}</span><span>{item.dateLabel}</span>
								</div>
								<h3 class="rc-press__head !text-lg !leading-[22px]">{item.title}</h3>
								<p
									class="rc-press__lede {item.aboutPlayer
										? item.critical
											? 'font-semibold !text-warning'
											: 'font-semibold !text-positive'
										: ''}"
								>
									{item.aboutPlayer ? (item.toneLabel ?? 'Vous concerne') : 'Ambiance'}
								</p>
							</li>
						{/each}
					</ul>
				{/if}
				{#snippet detail()}
					<NewsPanel {session} />
				{/snippet}
			</Tile>

			<Tile
				id="institutions"
				title="Institutions"
				icon={Gavel}
				summary={view.sections.institutions}
				detailLabel="Niveaux, réformes possibles et historique"
			>
				<dl class="flex flex-col gap-1.5 text-sm">
					{#each world.institutions.parameters as parameter (parameter.parameterId)}
						<div class="flex items-baseline justify-between gap-2">
							<dt class="min-w-0 truncate">{parameter.label}</dt>
							<dd class="shrink-0 text-right font-semibold">{parameter.currentLabel}</dd>
						</div>
					{/each}
				</dl>
				{#if world.institutions.adoptionPercent !== null}
					<p class="text-xs text-muted">
						Vos propositions de réforme : {world.institutions.adoptionPercent} % de chances d’adoption.
					</p>
				{/if}
				{#snippet detail()}
					<WorldPanel {session} part="institutions" />
				{/snippet}
			</Tile>
		</div>
	</div>
{/if}
