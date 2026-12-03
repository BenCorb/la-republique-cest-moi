<script lang="ts">
	import { onMount } from 'svelte';
	import ConfirmDialog from '#lib/components/common/ConfirmDialog.svelte';
	import CareerEnd from '#lib/components/events/CareerEnd.svelte';
	import RecordPanel from '#lib/components/events/RecordPanel.svelte';
	import DecisionDialog from '#lib/components/events/DecisionDialog.svelte';
	import NoteDialog from '#lib/components/events/NoteDialog.svelte';
	import Journal from '#lib/components/journal/Journal.svelte';
	import FranceTab from '#lib/components/tabs/FranceTab.svelte';
	import NetworkTab from '#lib/components/tabs/NetworkTab.svelte';
	import ArenaTab from '#lib/components/tabs/ArenaTab.svelte';
	import PartyTab from '#lib/components/tabs/PartyTab.svelte';
	import PrivateTab from '#lib/components/tabs/PrivateTab.svelte';
	import QuarterTab from '#lib/components/tabs/QuarterTab.svelte';
	import GameLayout from '#lib/components/shell/GameLayout.svelte';
	import GameShell from '#lib/components/shell/GameShell.svelte';
	import HomeScreen from '#lib/components/shell/HomeScreen.svelte';
	import CreationScreen from '#lib/components/shell/CreationScreen.svelte';
	import { isArenaTab, type GameTab, type HomeTab } from '#lib/components/shell/tabs.ts';
	import FirstSteps from '#lib/components/shell/FirstSteps.svelte';
	import {
		browserLeaderboard,
		challengeCodeFromUrl,
		challengeLink,
		copyText,
		downloadFeedback,
		readFirstStepsHidden,
		readPseudonym,
		writeFirstStepsHidden,
		writePseudonym
	} from '#lib/game/app/browser.ts';
	import type { Challenge } from '#lib/game/leaderboard/index.ts';
	import { addToLogbook, readLogbook, removeFromLogbook } from '#lib/game/app/logbook.ts';
	import { createBrowserSession, downloadExport } from '#lib/game/app/browser.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import type {
		CareerChoices,
		Gender,
		PlayerIdentity,
		StartingJobView
	} from '#lib/game/app/view-model.ts';

	/**
	 * Page unique prérendue : l'état de partie n'est lu qu'après montage, côté
	 * client (ARCHITECTURE.md §12). Les onglets ne font pas passer le temps.
	 */
	let session = $state<GameSession | null>(null);
	let tab = $state<GameTab>('quarter');
	let confirmingNewCareer = $state(false);
	/** Écran de création ouvert, et profil choisi en attente de confirmation éventuelle. */
	let creating = $state(false);
	/** Carnet des carrières (P3-41) : archive de ce navigateur, hors sauvegarde. */
	let logbook = $state(readLogbook());
	$effect(() => {
		const entry = snapshot?.view?.summary?.logbook;
		if (entry && !logbook.some((existing) => existing.id === entry.id)) {
			logbook = addToLogbook(entry);
		}
	});

	/** Premiers pas (P3-40) : préférence de ce navigateur. */
	let firstStepsHidden = $state(readFirstStepsHidden());
	function setFirstStepsHidden(hidden: boolean): void {
		firstStepsHidden = hidden;
		writeFirstStepsHidden(hidden);
	}

	let chosenProfile = $state<{
		origin: string;
		engagement: string;
		region: string;
		ambition?: string;
		startingJob?: 'half' | 'full';
		seed?: string;
		identity?: PlayerIdentity;
	} | null>(null);

	/** Classement en ligne et défis (B-27) : le jeu reste jouable sans eux. */
	const leaderboard = browserLeaderboard();
	let homeTab = $state<HomeTab>('logbook');
	let pseudonym = $state(readPseudonym());
	/** Objectif ouvert au classement après une publication. */
	let boardAmbition = $state<string | undefined>(undefined);
	/** Défi relevé depuis un lien `?defi=…`, et son mini-classement. */
	let challenge = $state<Challenge | null>(null);
	let challengeCode = $state<string | null>(null);
	let challengeError = $state<string | null>(null);

	onMount(() => {
		const browser = createBrowserSession();
		session = browser.session;
		const code = challengeCodeFromUrl();
		if (code) {
			const reading = browser.session.controller.readChallenge(code);
			if (reading.ok) {
				challenge = reading.challenge;
				challengeCode = code;
				creating = true;
			} else {
				challengeError = reading.message;
			}
		}
		return browser.dispose;
	});

	function showLeaderboard(ambitionId: string): void {
		boardAmbition = ambitionId;
		challengeCode = null;
		homeTab = 'leaderboard';
		session?.controller.leave();
	}

	const snapshot = $derived(session?.snapshot ?? null);
	/** Arène de l'onglet courant (B-30) ; une arène qui se referme renvoie au Trimestre. */
	const openArena = $derived(snapshot?.view?.arenas.find((arena) => arena.id === tab) ?? null);
	$effect(() => {
		if (isArenaTab(tab) && snapshot?.view && !openArena) tab = 'quarter';
	});

	function startCareer(): void {
		if (session) creating = true;
	}

	/** Nom proposé à la création (B-07), tiré par le contrôleur. */
	function suggestName(attempt: number, gender: Gender | null): PlayerIdentity {
		if (!session) throw new Error('Session absente.');
		return session.controller.suggestIdentity(attempt, gender);
	}

	/** Poste de départ proposé à la création (B-22), tiré par le contrôleur. */
	function offerJob(choices: {
		seed?: string;
		origin: string;
		engagement: string;
		region: string;
	}): StartingJobView | null {
		return session?.controller.startingJobOffer(choices) ?? null;
	}

	function createCareer(choices: CareerChoices): void {
		if (!session) return;
		// Défi (B-27) : le profil imposé prime, quoi que renvoie l'écran.
		chosenProfile = challenge
			? {
					seed: challenge.seed,
					origin: challenge.origin,
					engagement: challenge.engagement,
					region: challenge.region,
					identity: choices.identity,
					...(challenge.ambition ? { ambition: challenge.ambition } : {}),
					...(challenge.startingJob ? { startingJob: challenge.startingJob } : {})
				}
			: {
					origin: choices.origin,
					engagement: choices.engagement,
					region: choices.region,
					identity: choices.identity,
					...(choices.ambition ? { ambition: choices.ambition } : {}),
					...(choices.startingJob ? { startingJob: choices.startingJob } : {}),
					...(choices.seed ? { seed: choices.seed } : {})
				};
		const result = session.controller.newCareer(chosenProfile);
		if (result === 'needs_confirmation') {
			confirmingNewCareer = true;
			return;
		}
		creating = false;
		tab = 'quarter';
	}

	function confirmCareer(): void {
		confirmingNewCareer = false;
		creating = false;
		session?.controller.newCareer({ ...(chosenProfile ?? {}), replaceExisting: true });
		tab = 'quarter';
	}

	/** Rejouer la même partie (P3-42) : même seed, même profil, après confirmation. */
	function replayCareer(
		replay: {
			seed: string;
			origin: string;
			engagement: string;
			region: string;
			ambition: string | null;
			startingJob: 'half' | 'full' | null;
			identity: PlayerIdentity;
		} | null
	): void {
		if (!session || !replay) return;
		chosenProfile = {
			seed: replay.seed,
			identity: replay.identity,
			origin: replay.origin,
			engagement: replay.engagement,
			region: replay.region,
			...(replay.ambition ? { ambition: replay.ambition } : {}),
			...(replay.startingJob ? { startingJob: replay.startingJob } : {})
		};
		const result = session.controller.newCareer(chosenProfile);
		if (result === 'needs_confirmation') {
			confirmingNewCareer = true;
			return;
		}
		tab = 'quarter';
	}

	/** Retour de partie (P3-42) : sauvegarde et note dans un fichier, sans serveur. */
	function exportFeedback(note: string): void {
		const exported = session?.controller.exportCurrent();
		const seed = snapshot?.view?.summary?.replay.seed ?? 'partie';
		if (exported) downloadFeedback(exported, note, seed);
	}

	function exportGame(): void {
		const exported = session?.controller.exportCurrent();
		if (exported) downloadExport(exported);
	}
</script>

{#if !session || !snapshot}
	<GameShell>
		<p class="px-6 py-12 text-center text-muted" role="status">Ouverture du cabinet…</p>
		{#snippet status()}
			<p>Chargement</p>
		{/snippet}
	</GameShell>
{:else if creating}
	{@const options = session.controller.creationOptions()}
	<CreationScreen
		origins={options.origins}
		engagements={options.engagements}
		regions={options.regions}
		ambitions={options.ambitions}
		defaults={options.defaults}
		suggest={suggestName}
		{offerJob}
		{challenge}
		onStart={createCareer}
		onCancel={() => {
			creating = false;
			challenge = null;
		}}
	/>
{:else if snapshot.screen === 'home'}
	<HomeScreen
		{session}
		{firstStepsHidden}
		onShowFirstSteps={() => setFirstStepsHidden(false)}
		{logbook}
		onRemoveLogbook={(id: string | null) => (logbook = removeFromLogbook(id))}
		leaderboard={leaderboard.enabled
			? {
					client: leaderboard,
					pseudonym,
					...(boardAmbition ? { initialAmbition: boardAmbition } : {}),
					challenge: challengeCode,
					onClearChallenge: () => (challengeCode = null)
				}
			: undefined}
		{homeTab}
		onHomeTab={(next: HomeTab) => (homeTab = next)}
		{challengeError}
		onNewCareer={() => {
			challenge = null;
			startCareer();
		}}
		onImport={(text: string) => session?.controller.importFile(text)}
	/>
{:else}
	<GameLayout {session} {tab} onTab={(next: GameTab) => (tab = next)}>
		{#if snapshot.view && !snapshot.view.summary && !firstStepsHidden}
			<FirstSteps
				steps={snapshot.view.firstSteps}
				{tab}
				onTab={(next: GameTab) => (tab = next)}
				onHide={() => setFirstStepsHidden(true)}
			/>
		{/if}
		{#if snapshot.view?.summary && tab !== 'journal'}
			<CareerEnd
				summary={snapshot.view.summary}
				onNewCareer={startCareer}
				onExport={exportGame}
				onJournal={() => (tab = 'journal')}
				onReplay={() => replayCareer(snapshot?.view?.summary?.replay ?? null)}
				onFeedback={(note: string) => exportFeedback(note)}
			>
				{#snippet record()}
					{@const publishable = session?.controller.publishableRecord() ?? null}
					{#if publishable}
						<RecordPanel
							record={publishable}
							client={leaderboard}
							prepare={(name: string) =>
								session?.controller.recordSubmission(name) ?? {
									ok: false,
									message: 'Aucune partie.'
								}}
							link={challengeLink}
							copy={copyText}
							{pseudonym}
							onPseudonym={(name: string) => {
								pseudonym = name;
								writePseudonym(name);
							}}
							onShowLeaderboard={showLeaderboard}
						/>
					{/if}
				{/snippet}
			</CareerEnd>
		{:else if tab === 'quarter'}
			<QuarterTab {session} />
		{:else if openArena?.id === 'party'}
			<PartyTab {session} arena={openArena} />
		{:else if openArena}
			<ArenaTab {session} arena={openArena} onJournal={() => (tab = 'journal')} />
		{:else if tab === 'private'}
			<PrivateTab {session} />
		{:else if tab === 'network'}
			<NetworkTab {session} />
		{:else if tab === 'france'}
			<FranceTab {session} />
		{:else}
			<Journal {session} />
		{/if}
	</GameLayout>

	<!-- Note de cabinet d'abord (P3-14), puis décision et son résultat. -->
	{#if snapshot.note && snapshot.view && !snapshot.view.summary}
		<NoteDialog
			note={snapshot.view.quarterNote}
			decisionPending={snapshot.view.decision !== null}
			onPrepare={() => {
				session?.controller.dismissNote();
				tab = 'quarter';
			}}
			onJournal={() => {
				session?.controller.dismissNote();
				tab = 'journal';
			}}
			onOpenTab={(next: 'france' | 'quarter') => {
				session?.controller.dismissNote();
				tab = next;
			}}
		/>
	{:else if snapshot.view?.decision || (snapshot.outcomeOpen && snapshot.view?.lastOutcome)}
		<DecisionDialog
			decision={snapshot.view.decision}
			dateLabel={snapshot.view.dateLabel}
			outcome={snapshot.outcomeOpen ? snapshot.view.lastOutcome : null}
			disabled={!snapshot.canAct}
			onChoose={(choiceId: string, target?: string) => session?.controller.choose(choiceId, target)}
			onContinue={() => session?.controller.dismissOutcome()}
		/>
	{/if}
{/if}

{#if confirmingNewCareer}
	<ConfirmDialog
		title="Commencer une nouvelle carrière ?"
		message="La sauvegarde actuelle sera remplacée. Exportez-la d’abord si vous souhaitez la conserver."
		confirmLabel="Remplacer et commencer"
		danger
		onConfirm={confirmCareer}
		onCancel={() => (confirmingNewCareer = false)}
	/>
{/if}

{#if snapshot?.pendingImport}
	<ConfirmDialog
		title="Importer cette sauvegarde ?"
		message={`La partie importée (${snapshot.pendingImport.dateLabel}, sauvegardée le ${snapshot.pendingImport.savedAtLabel}) remplacera la partie actuelle.`}
		confirmLabel="Importer"
		danger
		onConfirm={() => {
			session?.controller.confirmImport();
			tab = 'quarter';
		}}
		onCancel={() => session?.controller.cancelImport()}
	/>
{/if}
