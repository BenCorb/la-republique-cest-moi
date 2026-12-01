/**
 * Contrôleur de partie (ARCHITECTURE.md §2, §5, §10) : seul point d'entrée de
 * l'interface vers le moteur et la sauvegarde. TypeScript pur, dépendances
 * injectées (stockage, horloge d'affichage, source de seed) : testable sans
 * navigateur.
 *
 * Règles :
 *   - le brouillon de plan n'appartient qu'à l'interface ; il n'est jamais
 *     présenté comme validé et peut être perdu au rechargement ; après un
 *     trimestre, manuel ou accéléré, il est reporté selon la règle du moteur
 *     (`carryOverPlan` : seules les actions épinglées restent, P3-11) ;
 *   - le plan reste toujours valide (P3-11) : un ajout impossible est refusé
 *     avec son motif ; après chaque changement (report, réordonnancement,
 *     commande hors tour), les étapes devenues impossibles sont retirées
 *     (`prunePlan`), signalées par une notice groupée et une ligne du journal
 *     de la session (non sauvegardée, comme le brouillon) ;
 *   - chaque transition réussie est sauvegardée aussitôt (nouvelle partie, tour,
 *     choix, fin) ; tant que la sauvegarde a échoué, aucune transition suivante
 *     n'est permise, sauf si le joueur choisit explicitement de continuer sans
 *     sauvegarde ;
 *   - une sauvegarde existante n'est jamais remplacée sans confirmation ;
 *   - un changement de sauvegarde par un autre onglet bloque les transitions
 *     jusqu'à rechargement.
 */
import type { Content, Gender } from '../content/types.ts';
import {
	RULES_VERSION,
	agreeDeep,
	assignMissionCommand,
	carryOverPlan,
	chooseEventCommand,
	isProcedure,
	pinnableAction,
	previewPlan,
	prunePlan,
	commitTurn,
	createGame,
	formatTurn,
	startingJobOffer,
	suggestIdentity,
	transition,
	type GameCommand,
	type GameState,
	type IdentityRequest,
	type PlayerIdentity,
	type PlanRemoval,
	type PlanStep
} from '../engine/index.ts';
import {
	createEnvelope,
	exportRawSave,
	exportSave,
	importSave,
	readRefusedSaveText,
	readSave,
	writeSave,
	type ExportedSave,
	type KeyValueStorage,
	type SaveEnvelope,
	type SaveError,
	type WriteError
} from '../persistence/index.ts';
import {
	LEADERBOARD_PROTOCOL,
	checkPseudonym,
	decodeChallenge,
	rankableAmbition,
	recordReplay,
	recordScore,
	type ChallengeReading,
	type RecordSubmission
} from '../leaderboard/index.ts';
import { formatSavedAt } from './format.ts';
import { pocketOffer } from './view/agenda.ts';
import {
	creationOptions,
	projectView,
	startingJobView,
	type PlanAdjustment,
	type PlayerView,
	type StartingJobView
} from './view-model.ts';

export interface ControllerDependencies {
	readonly content: Content;
	/** `null` si le navigateur n'offre pas de stockage utilisable. */
	readonly storage: KeyValueStorage | null;
	/** Horodatage ISO des sauvegardes (métadonnée d'affichage). */
	readonly now: () => string;
	/** Seed d'une nouvelle carrière (tirée par le navigateur à sa frontière). */
	readonly newSeed: () => string;
	/** Version du jeu (package.json) : codes de défi et classement en ligne (B-27). */
	readonly gameVersion?: string;
}

/** Record publiable d'une partie (B-27) : objectif atteint, en nombre de trimestres. */
export interface PublishableRecord {
	readonly quarters: number;
	/** Objectif, accordé au personnage. */
	readonly ambition: string;
	readonly ambitionId: string;
	/** Code du défi : même graine, même profil, même objectif. */
	readonly challenge: string;
}

export type SaveStatus =
	| { readonly kind: 'saved'; readonly savedAt: string }
	| { readonly kind: 'failed'; readonly error: WriteError }
	| { readonly kind: 'unavailable' }
	| { readonly kind: 'conflict' };

export interface ExistingSave {
	readonly dateLabel: string;
	readonly savedAtLabel: string;
	readonly ended: boolean;
	/** Copie précédente utilisée parce que la sauvegarde courante est endommagée. */
	readonly fromBackup: boolean;
}

export interface HomeInfo {
	readonly existing: ExistingSave | null;
	/** Sauvegarde présente mais inutilisable (jamais effacée sans confirmation). */
	readonly unreadable: SaveError | null;
	readonly storageAvailable: boolean;
}

export interface PendingImport {
	readonly dateLabel: string;
	readonly savedAtLabel: string;
}

export interface Notice {
	readonly level: 'error' | 'warning' | 'info';
	readonly text: string;
	readonly details: readonly string[];
	/**
	 * Payer de sa poche (B-09, D-04) : étape refusée faute de budget politique,
	 * possible en complétant sur l'argent personnel ; montant et avertissement.
	 */
	readonly pocket?: { readonly step: PlanStep; readonly label: string; readonly warning: string };
}

export interface ControllerSnapshot {
	readonly screen: 'home' | 'game';
	readonly home: HomeInfo;
	readonly view: PlayerView | null;
	readonly plan: readonly PlanStep[];
	readonly saveStatus: SaveStatus | null;
	/** Vrai si une transition (tour, choix) est permise maintenant. */
	readonly canAct: boolean;
	readonly continuingUnsaved: boolean;
	readonly pendingImport: PendingImport | null;
	readonly notice: Notice | null;
	/**
	 * Résultat du dernier choix à présenter dans la fenêtre de décision (P3-14).
	 * État de session : une reprise ne le rouvre pas (pas de rejeu).
	 */
	readonly outcomeOpen: boolean;
	/** Note de cabinet à présenter après un trimestre (P3-14), ou aucune. */
	readonly note: 'quarter' | null;
}

export type StartResult = 'started' | 'needs_confirmation' | 'failed';

type Listener = (snapshot: ControllerSnapshot) => void;

export class GameController {
	private readonly deps: ControllerDependencies;
	private state: GameState | null = null;
	private plan: PlanStep[] = [];
	/** Retraits automatiques du plan pendant la session (journal, P3-11). */
	private adjustments: PlanAdjustment[] = [];
	private screen: 'home' | 'game' = 'home';
	private saveStatus: SaveStatus | null = null;
	private continuingUnsaved = false;
	private home: HomeInfo;
	private loaded: SaveEnvelope | null = null;
	private pendingImport: SaveEnvelope | null = null;
	private notice: Notice | null = null;
	/** Instance dont le résultat est affiché (session seulement, P3-14). */
	private outcomeFor: string | null = null;
	/** Note de cabinet ouverte (session seulement, P3-14). */
	private note: 'quarter' | null = null;
	private readonly listeners = new Set<Listener>();
	private cachedSnapshot: ControllerSnapshot | null = null;
	/** Seed de la carrière en cours de création (B-07), `null` hors création. */
	private creationSeed: string | null = null;

	constructor(deps: ControllerDependencies) {
		this.deps = deps;
		this.home = this.readHome();
	}

	// -- Abonnement ---------------------------------------------------------

	subscribe(listener: Listener): () => void {
		this.listeners.add(listener);
		listener(this.snapshot());
		return () => this.listeners.delete(listener);
	}

	snapshot(): ControllerSnapshot {
		if (this.cachedSnapshot) return this.cachedSnapshot;
		const { content } = this.deps;
		this.cachedSnapshot = {
			screen: this.screen,
			home: this.home,
			view: this.state ? projectView(this.state, this.plan, content, this.adjustments) : null,
			plan: [...this.plan],
			saveStatus: this.saveStatus,
			canAct: this.canAct(),
			continuingUnsaved: this.continuingUnsaved,
			pendingImport: this.pendingImport
				? {
						dateLabel: formatTurn(this.pendingImport.state.turn),
						savedAtLabel: formatSavedAt(this.pendingImport.savedAt)
					}
				: null,
			// Accords (B-07) : les motifs du moteur repris dans un avis.
			notice:
				this.notice && this.state
					? agreeDeep(this.notice, this.state.player.identity.gender)
					: this.notice,
			outcomeOpen: this.outcomeFor !== null,
			note: this.note
		};
		return this.cachedSnapshot;
	}

	private changed(): void {
		this.cachedSnapshot = null;
		const snapshot = this.snapshot();
		for (const listener of this.listeners) listener(snapshot);
	}

	// -- Accueil ------------------------------------------------------------

	private readHome(): HomeInfo {
		const { storage, content } = this.deps;
		this.loaded = null;
		if (!storage) return { existing: null, unreadable: null, storageAvailable: false };
		const outcome = readSave(storage, content);
		if (outcome.status === 'empty')
			return { existing: null, unreadable: null, storageAvailable: true };
		if (outcome.status === 'error') {
			return { existing: null, unreadable: outcome.error, storageAvailable: true };
		}
		this.loaded = outcome.envelope;
		return {
			existing: {
				dateLabel: formatTurn(outcome.envelope.state.turn),
				savedAtLabel: formatSavedAt(outcome.envelope.savedAt),
				ended: outcome.envelope.state.end !== null,
				fromBackup: outcome.source === 'backup'
			},
			unreadable: outcome.currentError,
			storageAvailable: true
		};
	}

	/** Reprend la sauvegarde existante. */
	resume(): boolean {
		this.home = this.readHome();
		if (!this.loaded) {
			this.notice = { level: 'error', text: 'Aucune sauvegarde à reprendre.', details: [] };
			this.changed();
			return false;
		}
		this.enterGame(this.loaded.state, { kind: 'saved', savedAt: this.loaded.savedAt });
		if (this.home.existing?.fromBackup) {
			this.notice = {
				level: 'warning',
				text: 'La dernière sauvegarde était endommagée : la précédente a été reprise. La sauvegarde endommagée n’a pas été effacée.',
				details: this.home.unreadable?.details ?? []
			};
		}
		this.changed();
		return true;
	}

	/**
	 * Nouvelle carrière. Une sauvegarde existante (lisible ou non) n'est remplacée
	 * qu'avec `replaceExisting`, après confirmation du joueur.
	 */
	newCareer(
		options: {
			replaceExisting?: boolean;
			origin?: string;
			engagement?: string;
			region?: string;
			ambition?: string;
			/** Situation professionnelle de départ (B-22) ; absente, sans emploi. */
			startingJob?: 'half' | 'full';
			/** Seed imposée : graine saisie à la création (B-22) ou partie rejouée (P3-42). */
			seed?: string;
			/** Prénom, nom et accord (B-07) ; ce qui manque est tiré depuis la seed. */
			identity?: IdentityRequest;
		} = {}
	): StartResult {
		this.home = this.readHome();
		const hasExisting = this.home.existing !== null || this.home.unreadable !== null;
		if (hasExisting && !options.replaceExisting) return 'needs_confirmation';
		const state = createGame(
			{
				// Seed de la création : le nom proposé à l'écran est celui que tirerait la partie.
				seed: options.seed ?? this.creationSeed ?? this.deps.newSeed(),
				...(options.identity ? { identity: options.identity } : {}),
				...(options.origin ? { origin: options.origin } : {}),
				...(options.engagement ? { engagement: options.engagement } : {}),
				...(options.region ? { region: options.region } : {}),
				...(options.ambition ? { ambition: options.ambition } : {}),
				...(options.startingJob ? { startingJob: options.startingJob } : {})
			},
			this.deps.content
		);
		this.creationSeed = null;
		this.enterGame(state, null);
		this.persist({ overwriteUnreadable: options.replaceExisting === true });
		this.changed();
		return this.saveStatus?.kind === 'failed' ? 'failed' : 'started';
	}

	/**
	 * Nom proposé à la création (B-07) : tirage `attempt` sur la seed de la
	 * création, fixée à la première demande et reprise au lancement.
	 */
	suggestIdentity(attempt: number, gender: Gender | null): PlayerIdentity {
		this.creationSeed ??= this.deps.newSeed();
		return suggestIdentity(this.creationSeed, attempt, gender, this.deps.content);
	}

	/**
	 * Poste de départ proposé à la création (B-22) : tiré sur la graine saisie,
	 * sinon sur la seed de la création, celle que reprendra le lancement.
	 */
	startingJobOffer(choices: {
		seed?: string;
		origin: string;
		engagement: string;
		region: string;
	}): StartingJobView | null {
		const seed = choices.seed ?? (this.creationSeed ??= this.deps.newSeed());
		const jobId = startingJobOffer(
			{
				seed,
				origin: choices.origin,
				engagement: choices.engagement,
				region: choices.region
			},
			this.deps.content
		);
		return jobId ? startingJobView(jobId, this.deps.content) : null;
	}

	/** Origines et engagements proposées à la création d'une carrière. */
	creationOptions(): ReturnType<typeof creationOptions> {
		return creationOptions(this.deps.content);
	}

	/** Retour à l'accueil ; le brouillon de plan non validé est abandonné. */
	leave(): void {
		this.state = null;
		this.plan = [];
		this.adjustments = [];
		this.screen = 'home';
		this.saveStatus = null;
		this.continuingUnsaved = false;
		this.notice = null;
		this.outcomeFor = null;
		this.note = null;
		this.home = this.readHome();
		this.changed();
	}

	private enterGame(state: GameState, status: SaveStatus | null): void {
		this.state = state;
		this.plan = [];
		this.adjustments = [];
		this.screen = 'game';
		this.continuingUnsaved = false;
		this.notice = null;
		this.outcomeFor = null;
		this.note = null;
		this.saveStatus = this.deps.storage ? status : { kind: 'unavailable' };
	}

	// -- Plan ---------------------------------------------------------------

	/**
	 * Ajoute une étape (ponctuelle, P3-11) : une activité en fin de plan, une
	 * démarche (B-05) après les démarches déjà signées, qui restent en tête du plan
	 * comme dans l'ordre de résolution. Une étape déjà impossible est refusée avec
	 * son motif, sans être ajoutée.
	 */
	addStep(step: PlanStep): boolean {
		if (!this.state || this.state.phase !== 'planning') return false;
		const { content } = this.deps;
		const position = isProcedure(step, content)
			? this.plan.filter((entry) => isProcedure(entry, content)).length
			: this.plan.length;
		const next = [...this.plan.slice(0, position), step, ...this.plan.slice(position)];
		const preview = previewPlan(this.state, { steps: next }, content);
		const issue = preview.steps[position]?.issues[0];
		if (issue) {
			this.notice = {
				level: 'warning',
				text: `« ${this.stepLabel(step)} » n’a pas été ajoutée au plan.`,
				details: [issue.message],
				...this.pocketOffer(step, issue.code)
			};
			this.changed();
			return false;
		}
		this.plan = next;
		this.notice = null;
		this.changed();
		return true;
	}

	/** Ajoute l'étape proposée par l'avis, complétée sur l'argent personnel (B-09). */
	addFromPocket(): boolean {
		const offer = this.notice?.pocket;
		return offer ? this.addStep(offer.step) : false;
	}

	/** Complément possible sur l'argent personnel d'une étape refusée faute de budget (D-04). */
	private pocketOffer(step: PlanStep, code: string): Pick<Notice, 'pocket'> {
		if (code !== 'insufficient_resource' || !this.state) return {};
		const offer = pocketOffer(this.state, this.plan, step, this.deps.content);
		return offer ? { pocket: offer } : {};
	}

	removeStep(index: number): void {
		this.plan = this.plan.filter((_step, position) => position !== index);
		// Annuler une démarche (adhésion, vente…) peut rendre impossible une activité.
		const removed = this.settlePlan();
		if (removed.length > 0) this.notice = this.adjustedNotice(removed);
		this.changed();
	}

	/** Annule une démarche signée (B-05) : la première étape identique du plan. */
	cancelStep(step: PlanStep): void {
		const target = step.kind === 'action' ? step.target : undefined;
		const index = this.plan.findIndex(
			(entry) =>
				entry.kind === step.kind &&
				entry.id === step.id &&
				(entry.kind === 'action' ? entry.target : undefined) === target
		);
		if (index >= 0) this.removeStep(index);
	}

	moveStep(index: number, offset: -1 | 1): void {
		const target = index + offset;
		if (target < 0 || target >= this.plan.length) return;
		// Les démarches restent en tête du plan, dans l'ordre de signature (B-05).
		const { content } = this.deps;
		if (isProcedure(this.plan[index]!, content) || isProcedure(this.plan[target]!, content)) return;
		const next = [...this.plan];
		[next[index], next[target]] = [next[target]!, next[index]!];
		this.plan = next;
		// Une étape avancée peut épuiser le temps ou les ressources d'une suivante.
		const removed = this.settlePlan();
		if (removed.length > 0) this.notice = this.adjustedNotice(removed);
		this.changed();
	}

	/** Épingle (répète chaque trimestre) ou rend ponctuelle une action du plan (P3-11). */
	togglePin(index: number): void {
		const step = this.plan[index];
		// Ni achat, ni démarche (B-05), ni carte tirée (B-11, rotation, opportunité).
		if (!step || step.kind !== 'action' || !pinnableAction(this.deps.content.actions[step.id]))
			return;
		const base: PlanStep = {
			kind: 'action',
			id: step.id,
			...(step.target === undefined ? {} : { target: step.target }),
			// Le complément de poche (B-09) reste attaché à l'étape de ce trimestre.
			...(step.fromPocket ? { fromPocket: true as const } : {})
		};
		this.plan = this.plan.map((entry, position) =>
			position === index ? (step.pinned ? base : { ...base, pinned: true }) : entry
		);
		this.changed();
	}

	clearPlan(): void {
		this.plan = [];
		this.changed();
	}

	// -- Transitions --------------------------------------------------------

	private canAct(): boolean {
		if (!this.state || this.state.phase === 'ended') return false;
		const status = this.saveStatus;
		if (!status || status.kind === 'conflict') return false;
		return status.kind !== 'failed' || this.continuingUnsaved;
	}

	commitTurn(): boolean {
		const turn = this.state?.turn;
		const done = this.run(commitTurn({ steps: this.plan }), true);
		// Note de cabinet après chaque trimestre manuel, sauf fin de carrière (bilan).
		if (done && this.state && this.state.turn !== turn && this.state.phase !== 'ended') {
			this.outcomeFor = null;
			this.note = 'quarter';
			this.changed();
		}
		return done;
	}

	/** Ferme le résultat du choix (« Continuer » ou « Décision suivante »). */
	dismissOutcome(): void {
		if (this.outcomeFor === null) return;
		this.outcomeFor = null;
		this.changed();
	}

	/** Rouvre la note du dernier trimestre (date de l'en-tête). */
	openQuarterNote(): void {
		if (!this.state) return;
		this.note = 'quarter';
		this.changed();
	}

	/** Ferme la note de cabinet. */
	dismissNote(): void {
		if (this.note === null) return;
		this.note = null;
		this.changed();
	}

	/** Libellé lisible d'une étape (notice des étapes retirées du plan). */
	private stepLabel(step: PlanStep): string {
		const { content } = this.deps;
		return step.kind === 'action'
			? (content.actions[step.id]?.label ?? step.id)
			: `Achat : ${content.upgrades[step.id]?.label ?? step.id}`;
	}

	private adjustedNotice(removed: readonly PlanRemoval[]): Notice | null {
		if (removed.length === 0) return null;
		return {
			level: 'info',
			text: 'Plan ajusté :',
			details: removed.map((removal) => this.removalText(removal))
		};
	}

	private removalText(removal: PlanRemoval): string {
		return `${this.stepLabel(removal.step)} retiré — ${removal.reason}`;
	}

	/** Consigne les retraits automatiques au journal de la session (trimestre en cours). */
	private recordRemovals(removed: readonly PlanRemoval[]): void {
		if (!this.state || removed.length === 0) return;
		const turn = this.state.turn;
		const lines = removed.map((removal) => this.removalText(removal));
		const last = this.adjustments.at(-1);
		this.adjustments =
			last?.turn === turn
				? [...this.adjustments.slice(0, -1), { turn, lines: [...last.lines, ...lines] }]
				: [...this.adjustments, { turn, lines }];
	}

	/** Nettoie le brouillon après un changement d'état ou d'ordre (P3-11). */
	private settlePlan(): readonly PlanRemoval[] {
		if (!this.state || this.state.phase !== 'planning') return [];
		const pruned = prunePlan(this.state, { steps: this.plan }, this.deps.content);
		this.plan = [...pruned.plan.steps];
		this.recordRemovals(pruned.removed);
		return pruned.removed;
	}

	/** Report du plan après une transition (même règle que le moteur d'accélération). */
	private carryPlan(): readonly PlanRemoval[] {
		if (!this.state || this.state.phase === 'ended') {
			this.plan = [];
			return [];
		}
		const carried = carryOverPlan(this.state, { steps: this.plan }, this.deps.content);
		this.plan = [...carried.plan.steps];
		this.recordRemovals(carried.removed);
		return carried.removed;
	}

	/** Change la mission d'un collaborateur (commande hors tour, sauvegardée aussitôt). */
	assignMission(characterId: string, missionId: string): boolean {
		return this.run(assignMissionCommand(characterId, missionId), false);
	}

	/** Répond à la décision en tête de file ; `target` : liste sollicitée par une fusion (B-15). */
	choose(choiceId: string, target?: string): boolean {
		const instanceId = this.state?.events.pending[0]?.instanceId;
		if (!instanceId) return false;
		const done = this.run(chooseEventCommand(instanceId, choiceId, target), true);
		// Résultat présenté dans la même fenêtre (P3-14), une seule fois.
		if (done) {
			this.outcomeFor = instanceId;
			this.changed();
		}
		return done;
	}

	private run(command: GameCommand, clearsPlan: boolean): boolean {
		if (!this.state) return false;
		if (!this.canAct()) {
			this.notice = {
				level: 'error',
				text:
					this.saveStatus?.kind === 'conflict'
						? 'La partie a été modifiée dans un autre onglet : rechargez-la avant de continuer.'
						: 'La dernière étape n’est pas sauvegardée : réessayez, exportez ou continuez sans sauvegarde.',
				details: []
			};
			this.changed();
			return false;
		}
		const result = transition(this.state, command, this.deps.content);
		if (!result.ok) {
			this.notice = {
				level: 'error',
				text: result.error.message,
				details: result.error.issues.map((issue) => issue.message)
			};
			this.changed();
			return false;
		}
		this.state = result.state;
		this.notice = this.adjustedNotice(clearsPlan ? this.carryPlan() : this.settlePlan());
		this.persist();
		this.changed();
		return true;
	}

	// -- Sauvegarde ---------------------------------------------------------

	private persist(options: { overwriteUnreadable?: boolean } = {}): void {
		const { storage, content, now } = this.deps;
		if (!this.state || !storage) return;
		if (this.saveStatus?.kind === 'conflict') return;
		const savedAt = now();
		const result = writeSave(
			storage,
			createEnvelope(this.state, content, savedAt),
			content,
			options
		);
		if (result.ok) {
			this.saveStatus = { kind: 'saved', savedAt };
			this.continuingUnsaved = false;
		} else {
			this.saveStatus = { kind: 'failed', error: result.error };
		}
	}

	retrySave(): boolean {
		if (this.saveStatus?.kind !== 'failed') return false;
		this.persist();
		this.changed();
		// `persist` modifie le statut : relecture explicite, hors de l'analyse de flux.
		const status = this.saveStatus as SaveStatus | null;
		return status?.kind === 'saved';
	}

	/** Décision explicite : continuer malgré l'échec de sauvegarde. */
	continueWithoutSaving(): void {
		if (this.saveStatus?.kind === 'failed') {
			this.continuingUnsaved = true;
			this.changed();
		}
	}

	/** Un autre onglet a modifié la sauvegarde : plus aucune écriture ni transition. */
	markExternalChange(): void {
		if (this.screen !== 'game' || !this.deps.storage) return;
		this.saveStatus = { kind: 'conflict' };
		this.changed();
	}

	/** Recharge la partie depuis le stockage (après un conflit d'onglets). */
	reload(): boolean {
		this.leave();
		return this.resume();
	}

	// -- Défis et classement (B-27) -----------------------------------------

	private get gameVersion(): string {
		return this.deps.gameVersion ?? '0.0.0';
	}

	/** Record de la partie en cours, si son objectif est atteint et se classe. */
	publishableRecord(): PublishableRecord | null {
		if (!this.state) return null;
		const score = recordScore(this.state, this.deps.content, this.gameVersion);
		if (!score) return null;
		const label = this.deps.content.ambitions[score.ambition]?.label ?? score.ambition;
		return {
			quarters: score.quarters,
			ambition: agreeDeep(label, this.state.player.identity.gender),
			ambitionId: score.ambition,
			challenge: score.challenge
		};
	}

	/**
	 * Envoi au classement : pseudonyme contrôlé, rejeu sans prénom ni nom, versions
	 * des règles et du catalogue. Erreur lisible si le pseudonyme est refusé.
	 */
	recordSubmission(
		pseudonym: string
	): { ok: true; submission: RecordSubmission } | { ok: false; message: string } {
		const checked = checkPseudonym(pseudonym);
		if (!checked.ok) return checked;
		const replay = this.state ? recordReplay(this.state, this.deps.content) : null;
		if (!replay) return { ok: false, message: 'Cette partie n’a pas de record à publier.' };
		return {
			ok: true,
			submission: {
				protocol: LEADERBOARD_PROTOCOL,
				pseudonym: checked.value,
				gameVersion: this.gameVersion,
				rulesVersion: RULES_VERSION,
				contentVersion: this.deps.content.version,
				replay
			}
		};
	}

	/** Objectif qui se classe en nombre de trimestres (pas « mains propres »). */
	isRankable(ambitionId: string): boolean {
		return rankableAmbition(ambitionId, this.deps.content);
	}

	/** Lecture d'un code de défi reçu par lien (`?defi=…`). */
	readChallenge(code: string): ChallengeReading {
		return decodeChallenge(code, this.deps.content, this.gameVersion);
	}

	exportCurrent(): ExportedSave | null {
		if (!this.state) return null;
		return exportSave(createEnvelope(this.state, this.deps.content, this.deps.now()));
	}

	/**
	 * Exporte, telle qu'elle est stockée, la sauvegarde refusée à l'accueil
	 * (version précédente de la beta, préversion, illisible) : lecture seule,
	 * le stockage n'est pas modifié (décision 0002).
	 */
	exportRefused(): ExportedSave | null {
		const { storage, content } = this.deps;
		if (!storage) return null;
		const text = readRefusedSaveText(storage, content);
		return text === null ? null : exportRawSave(text);
	}

	// -- Import -------------------------------------------------------------

	/** Valide un fichier importé ; demande confirmation si une partie existe. */
	importFile(text: string): 'imported' | 'needs_confirmation' | 'invalid' {
		const result = importSave(text, this.deps.content);
		if (!result.ok) {
			this.notice = { level: 'error', text: result.error.message, details: result.error.details };
			this.changed();
			return 'invalid';
		}
		this.pendingImport = result.envelope;
		const hasExisting =
			this.state !== null || this.home.existing !== null || this.home.unreadable !== null;
		if (hasExisting) {
			this.changed();
			return 'needs_confirmation';
		}
		this.confirmImport();
		return 'imported';
	}

	confirmImport(): void {
		const envelope = this.pendingImport;
		if (!envelope) return;
		this.pendingImport = null;
		this.enterGame(envelope.state, null);
		this.persist({ overwriteUnreadable: true });
		this.changed();
	}

	cancelImport(): void {
		this.pendingImport = null;
		this.changed();
	}

	dismissNotice(): void {
		this.notice = null;
		this.changed();
	}
}
