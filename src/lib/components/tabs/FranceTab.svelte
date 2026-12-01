<script lang="ts">
	import { keepQuotes } from '#lib/game/app/format.ts';
	import {
		Activity,
		ChartLine,
		ChevronRight,
		Crown,
		Flag,
		Gavel,
		Newspaper,
		Plus,
		Vote
	} from '@lucide/svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import StatBar from '#lib/components/common/StatBar.svelte';
	import NewsPanel from '#lib/components/news/NewsPanel.svelte';
	import InstitutionsCard from '#lib/components/world/InstitutionsCard.svelte';
	import PollCurve from '#lib/components/world/PollCurve.svelte';
	import { partyColor } from '#lib/components/world/party-color.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import { isOpen, setOpen } from './sections.svelte.ts';
	import Tile from './Tile.svelte';

	/**
	 * Onglet La France (D-02, B-19, refonte B-21, audit) : partis en course aux
	 * intentions de vote (classement), contexte national à plat, presse du trimestre
	 * en coupures, institutions en tableau. Sans dépliant :
	 * programme et adhésion, archives de presse et réformes s'ouvrent dans une fiche.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const view = $derived(session.snapshot.view);
	const latest = $derived(view?.news[0] ?? null);

	type Chosen =
		{ kind: 'party'; id: string } | { kind: 'institution'; id: string } | { kind: 'news' } | null;
	let chosen = $state<Chosen>(null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function open(next: NonNullable<Chosen>): void {
		chosen = next;
		sheet?.show();
	}

	// La coupure de l'en-tête ouvre les actualités (P3-13) : demande posée par la coque.
	$effect(() => {
		if (sheet && isOpen('press', false)) {
			setOpen('press', false);
			open({ kind: 'news' });
		}
	});

	/** Couleur d'identité du parti, la même que sur la courbe (audit visuel global). */
	const partyIds = $derived(view ? view.world.polls.parties.map((party) => party.id) : []);
	const partyTheme = (party: { id: string }): string => partyColor(partyIds, party.id);

	/** Partis du plus haut au plus bas dans les intentions de vote (classement lisible). */
	const ranked = $derived(view ? [...view.world.parties].sort((a, b) => b.share - a.share) : []);
	const reformable = (parameter: { pending: string | null }): boolean =>
		view?.world.institutions.adoptionPercent !== null && !parameter.pending;

	const chosenId = $derived(chosen && 'id' in chosen ? chosen.id : null);
	const chosenParty = $derived(
		chosen?.kind === 'party'
			? (view?.world.parties.find((party) => party.id === chosenId) ?? null)
			: null
	);
	const chosenInstitution = $derived(
		chosen?.kind === 'institution'
			? (view?.world.institutions.parameters.find((entry) => entry.parameterId === chosenId) ??
					null)
			: null
	);
	const sheetLook = $derived.by(() => {
		if (chosenParty)
			return {
				theme: partyTheme(chosenParty),
				icon: null,
				initials: chosenParty.acronym.slice(0, 3),
				price: `${chosenParty.share} %`,
				mark: chosenParty.member ? 'Votre parti' : chosenParty.governing ? 'Au gouvernement' : null,
				kicker: chosenParty.family,
				title: `${chosenParty.name} (${chosenParty.acronym})`,
				sub: chosenParty.description
			};
		if (chosenInstitution)
			return {
				theme: 'var(--color-cat-institution)',
				icon: Gavel,
				initials: null,
				price: null,
				mark: chosenInstitution.pending ? 'Réforme en cours' : null,
				kicker: 'Institution',
				title: chosenInstitution.label,
				sub: chosenInstitution.currentDescription
			};
		return {
			theme: 'var(--color-cat-media)',
			icon: Newspaper,
			initials: null,
			price: null,
			mark: null,
			kicker: 'La presse',
			title: 'Actualités',
			sub: 'Les vingt derniers trimestres de presse ; les plus anciens restent au journal.'
		};
	});
</script>

{#snippet join(party: NonNullable<typeof chosenParty>)}
	{@const world = view!.world}
	{#if !party.member && world.joinActionId && (party.joinPlanned || !world.leave)}
		{@const step = { kind: 'action', id: world.joinActionId, target: party.id } as const}
		<ProcedureButton
			label="Adhérer au parti"
			icon={Plus}
			ariaLabel="Adhérer au {party.name}"
			subject="adhésion au {party.name}"
			signed={party.joinPlanned}
			addable={party.joinable}
			reason={party.joinReason}
			onsign={() => session.controller.addStep(step)}
			oncancel={() => session.controller.cancelStep(step)}
		/>
	{/if}
{/snippet}

{#if view}
	{@const world = view.world}
	<div class="@container">
		<div class="tiles">
			<Tile
				id="parties"
				title="Partis et intentions de vote"
				icon={Vote}
				summary={view.sections.parties}
				wide
				bare
			>
				<ul class="rc-rows" aria-label="Intentions de vote">
					{#each ranked as party (party.id)}
						<li data-testid="party-{party.id}" style:--theme={partyTheme(party)}>
							<button
								type="button"
								class="rc-row"
								aria-label="Voir le parti : {party.name}"
								aria-haspopup="dialog"
								data-testid="open-party-{party.id}"
								onclick={() => open({ kind: 'party', id: party.id })}
							>
								<span class="rc-row__swatch rc-row__swatch--tint">{party.acronym.slice(0, 3)}</span>
								<span class="rc-row__main sm:w-[18rem] sm:flex-none">
									<span class="rc-row__title">{party.name}</span>
									<span class="rc-row__sub flex flex-wrap items-center gap-x-2 gap-y-1">
										{party.family}
										{#if party.member}
											<span class="rc-row__tag">Votre parti</span>
										{:else if party.joinPlanned}
											<span class="rc-row__tag">Adhésion signée</span>
										{:else if party.governing}
											<span class="rc-row__tag">Au gouvernement</span>
										{/if}
									</span>
								</span>
								<span class="rc-race__track hidden flex-1 sm:block" aria-hidden="true">
									<span
										class="rc-race__bar"
										style:width="{Math.min(100, party.share * 2)}%"
										style:background={partyTheme(party)}
									></span>
								</span>
								<span class="rc-row__value w-14">{party.share} %</span>
								<ChevronRight class="rc-row__chev size-4" aria-hidden="true" />
							</button>
						</li>
					{/each}
				</ul>
				<p class="text-xs text-muted">
					Barres à l’échelle de 50 %. Un clic ouvre le programme et l’adhésion.
				</p>
			</Tile>

			<Tile
				id="polls"
				title="Intentions de vote depuis 2000"
				icon={ChartLine}
				summary={view.sections.polls}
				wide
			>
				<PollCurve polls={world.polls} />
			</Tile>

			<Tile
				id="conjuncture"
				title="Conjoncture et colère"
				icon={Activity}
				summary={view.sections.conjuncture}
				wide
			>
				{@const crisis = world.crisis}
				<div class="flex flex-col gap-3 text-sm" data-testid="conjuncture">
					{#if crisis.current}
						<div class="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="crisis-current">
							{#key crisis.current.step}
								<span
									class="rc-stamp rc-stamp--land {crisis.current.step === 3
										? 'rc-stamp--positive'
										: 'rc-stamp--danger'}"
								>
									{crisis.current.actLabel}
								</span>
							{/key}
							<p class="min-w-0 flex-1">
								<span class="font-semibold">{crisis.current.label}</span>
								<span class="text-muted">, {crisis.current.since}</span>
							</p>
						</div>
						<ol class="crisis-acts" aria-label="Les trois actes de la crise">
							{#each ['Krach', 'Récession', 'Reprise'] as act, index (act)}
								<li
									class:crisis-acts__done={index + 1 < crisis.current.step}
									class:crisis-acts__now={index + 1 === crisis.current.step}
									aria-current={index + 1 === crisis.current.step ? 'step' : undefined}
								>
									{act}
								</li>
							{/each}
						</ol>
						<p class="text-muted">{crisis.current.description}</p>
					{:else}
						<p data-testid="crisis-outlook" class:text-warning={crisis.outlookLevel !== 'calm'}>
							{crisis.outlook}
						</p>
					{/if}
					<div class="grid gap-4 md:grid-cols-2">
						<div class="flex flex-col gap-1" data-testid="anger">
							<p class="flex items-baseline justify-between gap-2">
								<span>Colère sociale</span>
								<span
									class="font-semibold"
									class:text-warning={crisis.anger.level === 'worry'}
									class:text-danger={crisis.anger.level === 'alarm'}
								>
									{crisis.anger.label}
								</span>
							</p>
							<div class="rc-gauge" style:--v={Math.min(100, crisis.anger.value * 2)}>
								<span
									class="rc-gauge__fill"
									style:--res={crisis.anger.level === 'calm'
										? 'var(--color-muted)'
										: crisis.anger.level === 'worry'
											? 'var(--color-warning)'
											: 'var(--color-danger)'}
								></span>
							</div>
							<p class="text-xs text-muted">
								{crisis.anger.spilling
									? 'La colère profite aux extrêmes, au détriment du gouvernement.'
									: 'Économie et climat social sous la normale nourrissent la colère.'}
							</p>
						</div>
						<div class="flex flex-col gap-1" data-testid="far-right">
							<p class="flex items-baseline justify-between gap-2">
								<span>{crisis.farRight.name}</span>
								<span class="font-semibold tabular-nums">{crisis.farRight.share} %</span>
							</p>
							<p class="text-xs text-muted">
								{crisis.farRight.cordonQuestion
									? 'Au-delà d’un électeur sur cinq : le cordon sanitaire est en question.'
									: 'Le cordon sanitaire tient : aucun accord n’est sur la table.'}
							</p>
						</div>
					</div>
					{#if crisis.past.length > 0}
						<p class="text-xs text-muted" data-testid="crisis-past">
							Crises passées : {crisis.past.map((entry) => entry.text).join(' · ')}
						</p>
					{/if}
				</div>
			</Tile>

			<Tile id="context" title="Contexte national" icon={Flag} summary={view.sections.context} wide>
				<div class="flex flex-col gap-1 text-sm">
					<p>
						Gouvernement conduit par <span class="font-semibold">{world.governingParty}</span>.
					</p>
					<p data-testid="executive">
						Président de la République : <span class="font-semibold">
							{world.executive.president}
						</span>
						· Premier ministre : <span class="font-semibold">{world.executive.primeMinister}</span>
						{#if world.executive.cohabitation}
							<span class="font-semibold text-warning"> · cohabitation</span>
						{/if}
						<span class="text-muted"> · {world.executive.nextPresidential}</span>
					</p>
					<p data-testid="era">
						Époque : <span class="font-semibold">{world.era.label}</span>
						<span class="text-muted">— {world.era.description}</span>
					</p>
				</div>
				<div class="grid gap-4 md:grid-cols-3">
					{#each world.indicators as indicator (indicator.id)}
						<StatBar name={indicator.name} gauge={indicator.gauge} />
					{/each}
				</div>
			</Tile>

			<Tile
				id="press"
				title="La presse du trimestre"
				icon={Newspaper}
				summary={view.sections.press}
				wide
				bare
			>
				{#snippet aside()}
					<button
						type="button"
						class="rc-btn rc-btn--ghost rc-btn--sm"
						data-testid="open-news"
						onclick={() => open({ kind: 'news' })}
					>
						Toutes les actualités<ChevronRight class="size-3.5" aria-hidden="true" />
					</button>
				{/snippet}
				{#if !latest}
					<p class="text-sm text-muted">Pas encore de nouvelles.</p>
				{:else}
					<ul class="flex flex-wrap items-start gap-6 px-1 py-2">
						{#each latest.items.slice(0, 3) as item, index (item.key)}
							<li
								class="rc-press w-[17rem] max-w-full"
								style:rotate={['-0.6deg', '0.8deg', '-1deg'][index]}
							>
								<div class="rc-press__paper flex-wrap">
									<span class="min-w-0">{item.media}</span><span>{item.dateLabel}</span>
								</div>
								<h3 class="rc-press__head !text-lg !leading-[22px]">{keepQuotes(item.title)}</h3>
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
			</Tile>

			<Tile
				id="institutions"
				title="Institutions"
				icon={Gavel}
				summary={view.sections.institutions}
				wide
				bare
			>
				<table class="rc-table" data-testid="institutions-table">
					<thead>
						<tr>
							<th scope="col">Institution</th>
							<th scope="col">Régime en vigueur</th>
							<th scope="col"><span class="sr-only">Ouvrir</span></th>
						</tr>
					</thead>
					<tbody>
						{#each world.institutions.parameters as parameter (parameter.parameterId)}
							<tr
								data-testid="institution-card-{parameter.parameterId}"
								data-open
								onclick={(event) => {
									if (!(event.target as HTMLElement).closest('button'))
										open({ kind: 'institution', id: parameter.parameterId });
								}}
							>
								<th scope="row">
									{parameter.label}
								</th>
								<td>
									{parameter.currentLabel}
									{#if parameter.pending}
										<span class="rc-row__tag ml-2 align-middle">Réforme en cours</span>
									{/if}
								</td>
								<td class="num">
									<button
										type="button"
										class="rc-btn rc-btn--secondary rc-btn--sm"
										aria-label="{reformable(parameter)
											? 'Réformer'
											: 'Voir'} l’institution : {parameter.label}"
										data-testid="open-institution-{parameter.parameterId}"
										onclick={() => open({ kind: 'institution', id: parameter.parameterId })}
									>
										{reformable(parameter) ? 'Réformer' : ''}<ChevronRight
											class="size-3.5"
											aria-hidden="true"
										/>
									</button>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<p class="text-xs text-muted">
					{world.institutions.adoptionPercent !== null
						? `Vos propositions de réforme : ${world.institutions.adoptionPercent} % de chances d’adoption.`
						: (world.institutions.lockedReason ?? '')}
				</p>
			</Tile>
		</div>
	</div>

	<Sheet
		bind:this={sheet}
		theme={sheetLook.theme}
		icon={sheetLook.icon}
		initials={sheetLook.initials}
		price={sheetLook.price}
		mark={sheetLook.mark}
		kicker={sheetLook.kicker}
		title={sheetLook.title}
		sub={sheetLook.sub}
		testid="france-sheet"
		onclose={() => (chosen = null)}
	>
		{#if chosenParty}
			<div class="flex flex-col gap-2 text-sm" data-testid="party-sheet-{chosenParty.id}">
				<p>Intentions de vote : <b class="tabular-nums">environ {chosenParty.share} %</b></p>
				<p>Direction : <b>{chosenParty.leader}</b></p>
				{#if chosenParty.governing}
					<p class="inline-flex items-center gap-1 font-semibold text-primary">
						<Crown class="size-3.5" aria-hidden="true" /> Au gouvernement
					</p>
				{/if}
				<h4 class="rc-rubric !mb-0">Positions</h4>
				<ul class="list-disc pl-5">
					{#each chosenParty.positions as position (position)}<li>{position}</li>{/each}
				</ul>
			</div>
		{:else if chosenInstitution}
			<InstitutionsCard
				{session}
				institutions={world.institutions}
				parameterId={chosenInstitution.parameterId}
			/>
		{:else if chosen?.kind === 'news'}
			<NewsPanel {session} />
		{/if}
		{#snippet foot()}
			{#if chosenParty}<span class="mr-auto">{@render join(chosenParty)}</span>{/if}
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}

<style>
	/* Arc en trois actes (B-25) : étapes passées, en cours, à venir. */
	.crisis-acts {
		display: flex;
		gap: 4px;
		font-size: 12px;
	}
	.crisis-acts li {
		flex: 1;
		padding: 2px 8px;
		border-top: 3px solid var(--color-line);
		color: var(--color-muted);
	}
	.crisis-acts__done {
		border-color: var(--color-ink) !important;
	}
	.crisis-acts__now {
		border-color: var(--color-danger) !important;
		color: var(--color-ink) !important;
		font-weight: 600;
	}
</style>
