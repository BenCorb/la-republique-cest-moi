<script lang="ts">
	import {
		ChevronRight,
		FileWarning,
		Handshake,
		Lock,
		Megaphone,
		Newspaper,
		Search,
		Swords,
		UserPlus,
		UserRoundX,
		VenetianMask
	} from '@lucide/svelte';
	import { initialsOf } from '#lib/components/common/avatar-ring.ts';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import TierBadge from '#lib/components/common/TierBadge.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type { PlanStep } from '#lib/game/engine/index.ts';
	import type { RivalActionView, RivalCardView } from '#lib/game/app/view-model.ts';

	/**
	 * Rivaux incarnés (B-33) : trois emplacements, un par arène (commune,
	 * circonscription, parti). Une carte par rival révélé, rouge s'il vous
	 * combat, verte s'il est rallié ; l'emplacement vide dit comment il se
	 * révélera. La fiche montre l'archétype, le poids et l'attitude en niveaux,
	 * traits et dossiers (scellés tant qu'on n'a pas enquêté, barrés une fois
	 * sortis dans la presse) et les six cartes ciblées : enquêter, négocier,
	 * humilier, rallier, fuiter un dossier, inventer un scandale (B-34).
	 */
	interface Props {
		session: GameSession;
		/** Arènes montrées (B-36 : le rival au parti dans Mon parti), toutes par défaut. */
		arenas?: readonly string[] | null;
	}

	let { session, arenas = null }: Props = $props();
	const slots = $derived(
		(session.snapshot.view?.rivals?.slots ?? []).filter(
			(slot) => arenas === null || arenas.includes(slot.arena)
		)
	);
	const rivals = $derived(session.snapshot.view?.rivals ?? null);
	let chosen = $state<string | null>(null);
	const rival = $derived(
		rivals?.slots.find((slot) => slot.rival?.characterId === chosen)?.rival ?? null
	);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	const TONE = {
		good: 'var(--color-positive)',
		neutral: 'var(--color-res-electoral)',
		warning: 'var(--color-warning)',
		danger: 'var(--color-danger)'
	} as const;
	const themeOf = (entry: RivalCardView): string =>
		entry.ally ? 'var(--color-positive)' : 'var(--color-danger)';
	const plannedCount = (entry: RivalCardView): number =>
		entry.actions.filter((action) => action.planned).length;

	function open(id: string): void {
		chosen = id;
		sheet?.show();
	}

	function add(entry: RivalCardView, actionId: string): void {
		session.controller.addStep({ kind: 'action', id: actionId, target: entry.characterId });
	}

	function addStep(step: PlanStep): void {
		session.controller.addStep(step);
	}

	const ICONS = {
		investigate: Search,
		negotiate: Handshake,
		humiliate: Megaphone,
		rally: UserPlus,
		leak: Newspaper,
		fabricate: VenetianMask
	} as const;
	/** Fuite : le dossier qui sortirait, en tête de la description. */
	const hintOf = (action: RivalActionView): string =>
		action.leakTarget
			? `Dossier qui sortira : ${action.leakTarget}. ${action.description}`
			: action.description;
</script>

{#if rivals?.enabled}
	<ul class="rc-hand" aria-label="Rivaux">
		{#each slots as slot (slot.arena)}
			{@const entry = slot.rival}
			<li data-testid="rival-slot-{slot.arena}">
				{#if entry}
					<InfoCard
						theme={themeOf(entry)}
						initials={initialsOf(entry.name)}
						price={entry.party}
						mark={plannedCount(entry) > 0 ? 'Action prévue' : entry.clout}
						kicker={slot.label}
						title={entry.name}
					>
						{entry.post} · {entry.archetype}
						{#snippet foot()}
							<TierBadge
								label={entry.ally ? 'Rallié' : entry.attitude}
								color={entry.ally ? TONE.good : TONE[entry.attitudeTone]}
							/>
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto shrink-0"
								aria-label="Voir le rival : {entry.name}"
								aria-haspopup="dialog"
								data-testid="open-rival-{entry.characterId}"
								onclick={() => open(entry.characterId)}
							>
								<ChevronRight class="size-3.5" aria-hidden="true" />
							</button>
						{/snippet}
					</InfoCard>
				{:else}
					<InfoCard theme="var(--color-muted)" icon={UserRoundX} title={slot.label} slot>
						{slot.hint}
					</InfoCard>
				{/if}
			</li>
		{/each}
	</ul>
	{#if arenas === null && rivals.former.length > 0}
		<p class="text-sm text-muted" data-testid="former-rivals">
			<span class="font-semibold text-ink">Anciens rivaux :</span>
			{rivals.former.map((entry) => `${entry.name} (${entry.outcome})`).join(' ; ')}.
		</p>
	{/if}

	<Sheet
		bind:this={sheet}
		theme={rival ? themeOf(rival) : 'var(--color-danger)'}
		icon={rival ? null : Swords}
		initials={rival ? initialsOf(rival.name) : null}
		kicker={rival ? `${rival.arenaLabel} · ${rival.party}` : null}
		title={rival?.name ?? ''}
		sub={rival ? `${rival.post} · vise ${rival.aim}` : null}
		testid="rival-sheet"
		onclose={() => (chosen = null)}
	>
		{#if rival}
			<div class="flex flex-col gap-4 text-sm" data-testid="rival-sheet-{rival.characterId}">
				<div class="flex flex-col gap-1">
					<p class="font-display text-lg leading-6 font-semibold">{rival.archetype}</p>
					<p class="font-serif text-[15px] leading-6 italic">{rival.archetypeDescription}</p>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<TierBadge label={rival.stanceLabel} color={rival.ally ? TONE.good : TONE.danger} />
					<TierBadge label={rival.clout} color={TONE[rival.cloutTone]} />
					<TierBadge
						label={`Attitude : ${rival.attitude.toLocaleLowerCase('fr')}`}
						color={TONE[rival.attitudeTone]}
					/>
				</div>
				{#if rival.pact}
					<p class="font-semibold text-positive" data-testid="rival-pact">{rival.pact}</p>
				{/if}
				<div class="flex flex-col gap-1.5">
					<h3 class="rc-rubric !mb-0">Ce que vous savez</h3>
					<ul class="flex flex-wrap gap-1.5 text-xs" aria-label="Traits et dossiers">
						{#each rival.knownTraits as trait (trait.label)}
							<li class="rounded-full border border-line bg-surface px-2 py-0.5 font-medium">
								<Tip text={trait.description}>{trait.label}</Tip>
							</li>
						{/each}
						{#each Array.from({ length: rival.unknownTraits }, (_, index) => index) as index (index)}
							<li class="rounded-full border border-dashed border-line px-2 py-0.5 text-muted">
								<Tip text="Trait encore à découvrir">
									?<span class="sr-only"> trait encore à découvrir</span>
								</Tip>
							</li>
						{/each}
						{#each rival.dossiers as dossier (dossier.label)}
							<li
								class="rival-dossier inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-semibold"
								class:rival-dossier--leaked={dossier.leaked}
								data-testid={dossier.leaked ? 'rival-dossier-leaked' : 'rival-dossier'}
							>
								{#if dossier.leaked}
									<Newspaper class="size-3.5" aria-hidden="true" />
								{:else}
									<FileWarning class="size-3.5" aria-hidden="true" />
								{/if}
								<Tip
									text={dossier.leaked
										? `${dossier.description} Déjà sorti dans la presse.`
										: dossier.description}
								>
									{dossier.label}{#if dossier.leaked}<span class="rival-dossier__stamp">
											à la une
										</span>{/if}
								</Tip>
							</li>
						{/each}
						{#each Array.from({ length: rival.unknownDossiers }, (_, index) => index) as index (index)}
							<li
								class="inline-flex items-center gap-1 rounded-sm border border-dashed border-line px-2 py-0.5 text-muted"
							>
								<Lock class="size-3" aria-hidden="true" />
								<Tip text="Un dossier dort quelque part : une enquête le mettra au jour.">
									Dossier scellé
								</Tip>
							</li>
						{/each}
					</ul>
				</div>
				<div class="flex flex-col gap-1.5">
					<h3 class="rc-rubric !mb-0">Agir</h3>
					<ul class="rc-hand" aria-label="Cartes ciblées">
						{#each rival.actions as action (action.actionId)}
							<li data-testid="rival-action-{action.actionId}">
								<InfoCard
									theme={themeOf(rival)}
									icon={ICONS[action.kind]}
									time={action.timeCost > 0 ? action.timeCost : null}
									price={action.costs
										.map((cost) => cost.replace(/^[^−-]*[−-]\s*/u, ''))
										.join(' + ') || null}
									mark={action.planned ? 'Prévu' : action.odds}
									title={action.label}
									dim={!action.addable && !action.planned && !action.pocket}
									hint={hintOf(action)}
								>
									{#snippet foot()}
										{#if action.planned}
											<span class="text-xs font-semibold text-positive">Prévu ce trimestre</span>
										{:else if !action.addable && action.pocket}
											{@const pocket = action.pocket}
											<!-- Seul le budget manque (B-09) : compléter de sa poche, avertissement à côté. -->
											<button
												type="button"
												class="rc-btn rc-btn--secondary rc-btn--sm"
												aria-label="{pocket.label} : {action.label}, {rival.name}"
												data-testid="pocket-rival-{action.actionId}"
												onclick={() => addStep(pocket.step)}
											>
												De ma poche
											</button>
											<Tip text="{pocket.label}. {pocket.warning}" mark="icon">
												<span class="sr-only">Avertissement</span>
											</Tip>
										{:else}
											<button
												type="button"
												class="rc-btn rc-btn--secondary rc-btn--sm"
												disabled={!action.addable}
												aria-label="{action.label} : {rival.name}"
												data-testid="plan-rival-{action.actionId}"
												onclick={() => add(rival, action.actionId)}
											>
												Prévoir
											</button>
											{#if action.reason}
												<Tip text={action.reason} mark="icon">
													<span class="sr-only">Pourquoi ?</span>
												</Tip>
											{/if}
										{/if}
									{/snippet}
								</InfoCard>
							</li>
						{/each}
					</ul>
				</div>
				<p class="text-xs text-muted">{rival.sinceLabel}</p>
			</div>
		{/if}
		{#snippet foot()}
			<button type="button" class="rc-btn rc-btn--secondary ml-auto" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}

<style>
	/* Dossier mis au jour : tampon rouge, la seule touche appuyée du panneau. */
	.rival-dossier {
		color: var(--color-danger);
		border: 1.5px solid var(--color-danger);
		background: color-mix(in oklab, var(--color-danger) 8%, transparent);
	}
	/* Dossier déjà sorti : le tampon pâlit, la mention « à la une » le date. */
	.rival-dossier--leaked {
		color: var(--color-muted);
		border-color: var(--color-line);
		border-style: dashed;
		background: transparent;
	}
	.rival-dossier__stamp {
		margin-left: 0.375rem;
		font-weight: 500;
		font-style: italic;
	}
</style>
