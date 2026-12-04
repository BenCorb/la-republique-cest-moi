<script lang="ts">
	import { tip } from '#lib/components/common/tip.ts';
	import Tip from '#lib/components/common/Tip.svelte';
	import { Check, ChevronLeft, Download, House, LogOut, Play, Undo2, Vote } from '@lucide/svelte';
	import { ballotStatus, nextBallot, shortBallot } from '#lib/components/career/ballot-status.ts';
	import { openBallot } from '#lib/components/career/ballot-sheet.svelte.ts';
	import CalendarDate from '#lib/components/common/CalendarDate.svelte';
	import ResourceIcon from '#lib/components/common/ResourceIcon.svelte';
	import AlertBar from './AlertBar.svelte';
	import type { Alert } from '#lib/game/app/view-model.ts';
	import { downloadExport } from '#lib/game/app/browser.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import { formatSavedAt } from '#lib/game/app/format.ts';
	import type { GameTab } from './tabs.ts';

	/**
	 * Barre du bas (DESIGN.md §3, D-07, D-08) : retraite à gauche, loin de l'avance ;
	 * temps, épinglages, état de sauvegarde ; un seul bouton d'avance, « Trimestre
	 * suivant ».
	 */
	interface Props {
		session: GameSession;
		onTab: (tab: GameTab) => void;
		/** Alertes de la partie, affichées dans la barre (B-21). */
		alerts: readonly Alert[];
	}

	let { session, onTab, alerts }: Props = $props();
	const snapshot = $derived(session.snapshot);
	const view = $derived(snapshot.view);
	const retirement = $derived(view?.plan.retirement ?? null);

	const blockedReason = $derived.by(() => {
		if (!view) return null;
		if (view.phase === 'ended') return 'La carrière est terminée.';
		if (view.phase === 'decision') return 'Une décision attend votre réponse.';
		if (!snapshot.canAct) return 'La dernière étape n’est pas sauvegardée.';
		if (!view.plan.valid) return 'Le plan du trimestre contient des erreurs (voir le carnet).';
		return null;
	});

	const saveText = $derived.by(() => {
		const status = snapshot.saveStatus;
		if (!status) return 'Sauvegarde en attente';
		switch (status.kind) {
			case 'saved':
				return `Sauvegardé le ${formatSavedAt(status.savedAt)}`;
			case 'failed':
				return snapshot.continuingUnsaved
					? 'Partie non sauvegardée (choix explicite)'
					: 'Échec de la sauvegarde';
			case 'unavailable':
				return 'Sauvegarde indisponible dans ce navigateur';
			case 'conflict':
				return 'Modifiée dans un autre onglet';
		}
	});

	/** Rappel : seules les activités épinglées sont répétées au trimestre suivant (P3-11). */
	const repeatText = $derived.by(() => {
		if (!view) return '';
		const total = view.plan.steps.length;
		const signed = view.plan.procedures.length;
		// Démarches signées (B-05) : jamais répétées, comptées à part.
		const procedures =
			signed > 0
				? ` · ${signed} démarche${signed > 1 ? 's' : ''} signée${signed > 1 ? 's' : ''}`
				: '';
		if (total === 0) return `Aucune activité prévue${procedures}`;
		const activities = `${total} activité${total > 1 ? 's' : ''} ce trimestre`;
		const pinned = view.plan.pinnedCount;
		if (pinned === 0) return `${activities}, aucune répétée ensuite${procedures}`;
		if (pinned === total) return `${activities}, toutes répétées ensuite${procedures}`;
		return `${activities}, dont ${pinned} répétée${pinned > 1 ? 's' : ''} ensuite${procedures}`;
	});

	/** Scrutin rappelé dans la barre (B-30) : les élections n'ont plus d'onglet unique. */
	const ballot = $derived(view && view.phase !== 'ended' ? nextBallot(view.career.calendar) : null);
	const ballotText = $derived(
		ballot ? `${shortBallot(ballot)} · ${ballotStatus(ballot).text}` : ''
	);

	let confirmRetire: HTMLDialogElement | undefined = $state();

	/** Annonce confirmée (D-08) : la retraite entre au plan, effet à la fin du trimestre. */
	function announceRetirement(): void {
		confirmRetire?.close();
		if (retirement) session.controller.addStep({ kind: 'action', id: retirement.actionId });
	}

	function cancelRetirement(): void {
		if (retirement?.planIndex !== null && retirement?.planIndex !== undefined) {
			session.controller.removeStep(retirement.planIndex);
		}
	}

	function commit(): void {
		if (session.controller.commitTurn()) onTab('quarter');
	}
</script>

{#if view}
	<!-- Une seule ligne (pistes UI 1, redesign B-21) : retraite à gauche, loin de l'avance ;
	     alertes ; statuts tronqués (texte complet en infobulle et pour le lecteur d'écran) ;
	     les boutons ne passent jamais à la ligne. -->
	<footer class="rc-footbar [&_button]:whitespace-nowrap" data-testid="turn-controls">
		{#if retirement && view.phase !== 'ended'}
			{#if retirement.planIndex !== null}
				<p
					class="flex min-w-0 shrink items-center gap-2 text-sm text-danger"
					data-testid="retirement-announced"
				>
					<span use:tip={'Retraite annoncée : effet à la fin du trimestre.'}>
						Retraite annoncée
					</span>
					<button
						type="button"
						class="rc-btn rc-btn--secondary rc-btn--sm shrink-0"
						disabled={view.phase !== 'planning'}
						onclick={cancelRetirement}
					>
						<Undo2 class="size-[15px]" aria-hidden="true" /> Renoncer
					</button>
				</p>
			{:else}
				<button
					type="button"
					class="rc-btn rc-btn--ghost rc-btn--sm shrink-0"
					disabled={!retirement.addable}
					aria-label="Se retirer de la vie politique"
					onclick={() => confirmRetire?.showModal()}
				>
					<LogOut class="size-[15px]" aria-hidden="true" /> Retraite
				</button>
				{#if !retirement.addable && retirement.reason}<Tip text={retirement.reason} mark="icon">
						<span class="sr-only">Pourquoi ?</span>
					</Tip>{/if}
			{/if}
		{/if}
		<AlertBar {alerts} />
		<div class="flex min-w-0 flex-[1_1_auto] items-center gap-4 overflow-hidden">
			<!-- Le carnet affiche déjà le temps à partir de 1 100 px : rappel seulement en dessous. -->
			<p class="rc-footbar__status shrink-0 tabular-nums min-[1100px]:hidden">
				Temps : <span class="font-semibold text-ink" data-testid="time-used">
					{view.plan.timeUsed}/{view.plan.timeAvailable}
				</span>
			</p>
			{#if ballot}
				<button
					type="button"
					class="rc-footbar__ballot max-w-[15rem] min-w-[7.5rem] {ballotStatus(ballot).tone ===
					'urgent'
						? 'rc-footbar__ballot--urgent'
						: ''}"
					data-testid="footbar-ballot"
					aria-label="Voir le scrutin : {ballotText}"
					use:tip={`${ballot.label} du ${ballot.dateLabel} : ${ballotStatus(ballot).text.toLocaleLowerCase('fr')}`}
					onclick={() => openBallot(ballot.ballotId)}
				>
					<Vote class="size-[15px] shrink-0" aria-hidden="true" />
					<span class="truncate">{ballotText}</span>
				</button>
			{/if}
			{#if blockedReason}
				<!-- Une ligne au plus. Décision en attente : l'alerte « Urgent » le dit déjà dans
				     la barre, le motif reste pour le lecteur d'écran (bouton d'avance). -->
				<p
					class="min-w-0 truncate text-[13px] leading-4 whitespace-nowrap text-warning {view.phase ===
					'decision'
						? 'sr-only'
						: ''}"
					id="advance-blocked"
					use:tip={blockedReason}
				>
					{blockedReason}
				</p>
			{/if}
			<p class="sr-only" data-testid="plan-repeat">{repeatText}</p>
			<p
				class="rc-footbar__status shrink-0 max-[1200px]:sr-only"
				data-testid="save-status"
				aria-live="polite"
				use:tip={saveText}
			>
				{#if snapshot.saveStatus?.kind === 'saved'}
					<Check class="size-[15px] shrink-0 text-positive" aria-hidden="true" />
					<span class="truncate">Sauvegardé</span>
					<span class="sr-only">{saveText}</span>
				{:else}
					<span class="truncate">{saveText}</span>
				{/if}
			</p>
		</div>
		<div class="flex shrink-0 items-center gap-2">
			<button
				type="button"
				class="rc-btn rc-btn--ghost rc-btn--sm"
				onclick={() => session.controller.leave()}
			>
				<House class="size-[15px]" aria-hidden="true" /><span class="max-[1100px]:sr-only">
					Accueil
				</span>
			</button>
			<button
				type="button"
				class="rc-btn rc-btn--secondary rc-btn--sm"
				onclick={() => {
					const exported = session.controller.exportCurrent();
					if (exported) downloadExport(exported);
				}}
			>
				<Download class="size-[15px]" aria-hidden="true" /><span class="max-[1100px]:sr-only">
					Exporter
				</span>
			</button>
			<button
				type="button"
				class="rc-btn rc-btn--primary rc-btn--lg"
				disabled={blockedReason !== null}
				aria-describedby={blockedReason ? 'advance-blocked' : undefined}
				onclick={commit}
			>
				<Play class="size-[18px]" aria-hidden="true" /> Trimestre suivant
			</button>
		</div>
	</footer>
	<dialog
		bind:this={confirmRetire}
		aria-labelledby="retire-title"
		data-testid="retire-dialog"
		class="m-auto max-h-none max-w-none overflow-visible bg-transparent p-0 text-ink backdrop:bg-[rgba(23,30,40,0.55)]"
	>
		<!-- Lettre de démission (B-21) : pièce de dossier, rappel du parcours, deux issues. -->
		<div class="rc-window rc-window--note w-[min(560px,94vw)]">
			<div class="rc-tricolor rc-window__rule" aria-hidden="true"></div>
			<header class="rc-window__head items-center">
				<CalendarDate label={view.dateLabel} />
				<div class="rc-window__titles">
					<p class="rc-label text-muted">Lettre de démission</p>
					<h2 id="retire-title" class="rc-window__title">Quitter la vie politique ?</h2>
				</div>
			</header>
			<div class="rc-window__body">
				<p class="text-[15px] leading-[22px]">
					Vous quittez la scène à {view.age} ans, {view.career.mainFunction
						.charAt(0)
						.toLowerCase()}{view.career.mainFunction.slice(1)}. Votre carrière s’achèvera à la fin
					de ce trimestre : votre plan est encore joué, puis tous vos mandats sont rendus et le
					bilan s’ouvre. Vous pouvez y renoncer tant que le trimestre n’est pas joué.
				</p>
				<dl
					class="mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-md border border-line bg-surface px-4 py-3 text-sm"
				>
					{#each view.resources.filter((resource) => resource.id !== 'politicalBudgetCents') as resource (resource.id)}
						<dt class="contents">
							<ResourceIcon identity={resource.id} size="md" />
							<span>{resource.name}</span>
						</dt>
						<dd class="text-right font-semibold tabular-nums">{resource.value}</dd>
					{/each}
				</dl>
			</div>
			<footer class="rc-window__foot">
				<button type="button" class="rc-btn rc-btn--primary" onclick={() => confirmRetire?.close()}>
					<ChevronLeft class="size-[18px]" aria-hidden="true" /> Rester en politique
				</button>
				<span class="rc-spacer"></span>
				<button type="button" class="rc-btn rc-btn--danger" onclick={announceRetirement}>
					<LogOut class="size-[18px]" aria-hidden="true" /> Annoncer ma retraite
				</button>
			</footer>
		</div>
	</dialog>
{/if}
