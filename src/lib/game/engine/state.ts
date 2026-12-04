/**
 * État central de la partie (ARCHITECTURE.md §4.1) — sous-ensemble du prototype.
 *
 * L'état est un objet JSON pur (nombres, chaînes, booléens, tableaux, objets,
 * `null`) : il se sérialise et se recharge sans perte.
 */
import { GAUGE_MAX } from '../content/types.ts';
import type { GameCommand } from './commands.ts';
import type {
	JobSchedule,
	PartyPosture,
	CongressMove,
	ParliamentMove,
	ArticleTone,
	ArticleTopic,
	Content,
	GaugeId,
	IndicatorId,
	PromiseStatus,
	SearchLevel,
	InstitutionsDefinition,
	ResourceId,
	Resources,
	RivalArena,
	RivalStance
} from '../content/types.ts';
import { TURNS_PER_YEAR, type Turn } from './calendar.ts';
import { createRng, nextInt, type RngState } from './random.ts';
import { jobOffered } from './employment.ts';
import { createCalendar, openCampaignsAt } from './career.ts';
import { createCast } from './characters.ts';
import { computePopularity, startingSupports } from './supports.ts';
import { EMPTY_FAMILY, createFamily, type FamilyRecord } from './family.ts';
import { startingAssets } from './origins.ts';
import { applyPoliticalEffect } from './world.ts';
import { gaugeKey } from './effects.ts';
import { createWorld } from './world.ts';
import { startingParameters } from './reforms.ts';
import { createTerritory, territoryEffects, type TerritoryState } from './territory.ts';
import { createCommune, type CommuneState, type MayorDeparture } from './commune.ts';
import { resolveIdentity, type IdentityRequest, type PlayerIdentity } from './identity.ts';
import { initialRivals } from './rivals.ts';
import { startingParliament } from './parliament.ts';

/** Version interne du format de l'état ; la compatibilité des sauvegardes suit `SAVE_VERSION` (persistance). */
export const STATE_SCHEMA_VERSION = 1;

/** Premier tour d'une partie : T1 2000. */
export const START_TURN: Turn = 0;

/** Âge du personnage au début de la partie (GDD §3.1 ; décision du créateur du 1er décembre 2026, B-22). */
export const STARTING_AGE = 30;

export type GamePhase = 'planning' | 'decision' | 'ended';

/** Période d'adhésion à un parti, conservée pour le bilan et les événements. */
export interface Affiliation {
	readonly partyId: string;
	/** Trimestre de l'adhésion. */
	readonly fromTurn: Turn;
	/** Trimestre du départ, `null` pour l'adhésion en cours. */
	readonly toTurn: Turn | null;
}

export interface PlayerState {
	/** Prénom, nom et accord choisis ou tirés à la création (B-07, D-09). */
	readonly identity: PlayerIdentity;
	/** Trimestre de naissance ; l'âge en est toujours dérivé. */
	readonly birthTurn: Turn;
	/** Santé, entier de 0 à 100 ; 0 signifie le décès. */
	readonly health: number;
	/** Stress, entier de 0 à 100. */
	readonly stress: number;
	/** Exposition médiatique, entier de 0 à 100 (P3-01). */
	readonly exposure: number;
	/** Préparation de la défense, entier de 0 à 100 (P3-01). */
	readonly defense: number;
	/** Inéligible jusqu'à ce trimestre exclu, `null` sinon (P3-01). */
	readonly ineligibleUntil: Turn | null;
	/** Train de vie en cours (`lifestyle.*`, P3-02). */
	readonly lifestyle: string;
	/** Parti du joueur, `null` s'il n'est pas encarté. */
	readonly partyId: string | null;
	/** Historique des adhésions, dans l'ordre ; seule la dernière peut être en cours. */
	readonly affiliations: readonly Affiliation[];
	/** Soutien de chaque groupe envers le joueur, de 0 à 100 (public : sondages). */
	readonly supports: Readonly<Record<string, number>>;
	/** Popularité : synthèse pondérée des soutiens électoraux, toujours recalculée. */
	readonly popularity: number;
	/** Origine sociale et engagement choisies à la création (P2-08). */
	readonly origin: string;
	readonly engagement: string;
	/** Territoire d'origine : région choisie, département et commune tirés (P3-16). */
	readonly territory: TerritoryState;
	readonly family: FamilyState;
	/** Base militante active, en nombre de personnes (P3-19). */
	readonly activists: number;
	/** Carrière dans le parti (P3-34), `null` sans adhésion. */
	readonly partyCareer: PartyCareer | null;
	/** Ambition de départ (P3-38), `null` si aucune n'a été choisie. */
	readonly ambition: {
		readonly ambitionId: string;
		/** Trimestre où l'objectif a été atteint, sinon `null`. */
		readonly achievedTurn: Turn | null;
		/** Trimestre où l'ambition a été trahie, sinon `null`. */
		readonly betrayedTurn: Turn | null;
	} | null;
	/**
	 * Emplois tenus (B-10), dans l'ordre de prise : au plus un en cours ou à venir.
	 * Conservés une fois terminés, pour le parcours.
	 */
	readonly jobs: readonly JobRecord[];
	/** Déménagements (B-35), dans l'ordre : le dernier dit d'où vient le joueur. */
	readonly moves: readonly MoveRecord[];
}

/**
 * Déménagement (B-35) : aux municipales, le maire vise une ville de l'échelon
 * suivant. Il vit dès lors dans la nouvelle commune ; ses mandats de l'ancienne
 * courent jusqu'au scrutin. Un dauphin peut y être adoubé.
 */
export interface MoveRecord {
	/** Trimestre du déménagement. */
	readonly turn: Turn;
	/** Municipale visée. */
	readonly ballotTurn: Turn;
	readonly from: TerritoryState;
	readonly to: TerritoryState;
	/** Parachuté (pas d'ancrage dans la nouvelle ville) ; faux pour l'Hôtel de Ville depuis un arrondissement. */
	readonly parachute: boolean;
	/** Premier adjoint laissé dans l'ancienne ville, candidat à la succession. */
	readonly dauphinId: string | null;
	readonly dauphinAnointed: boolean;
	/** Issue de l'ancienne mairie pour le dauphin adoubé, `null` avant le scrutin ou sans adoubement. */
	readonly dauphinOutcome: 'elected' | 'beaten' | null;
	/** Part locale du parti du joueur dans l'ancienne commune, en % (chances du dauphin). */
	readonly fromPartyPercent: number;
}

/**
 * Emploi du joueur (B-10, D-05) : pris au trimestre qui suit la signature
 * (`startTurn`), quitté à la fin de `endTurn` (dernier trimestre travaillé). Un
 * emploi interrompu avant d'avoir commencé n'est pas conservé.
 */
export interface JobRecord {
	readonly jobId: string;
	readonly schedule: JobSchedule;
	readonly startTurn: Turn;
	readonly endTurn: Turn | null;
	readonly endReason: 'resigned' | 'government' | null;
}

export type PartyRank = 'member' | 'cadre' | 'leader';

/**
 * Carrière partisane (P3-34) : statut (militant, cadre, chef), prochain congrès
 * du parti, candidature à la direction en préparation et délai après une défaite.
 */
export interface PartyCareer {
	readonly rank: PartyRank;
	readonly rankSince: Turn;
	/** Trimestre du prochain congrès (tenu à la fin de ce trimestre). */
	readonly nextCongressTurn: Turn;
	/** Candidature à la direction pour le prochain congrès, sinon `null`. */
	readonly bid: { readonly posture: PartyPosture; readonly rallies: number } | null;
	/** Premier congrès où une nouvelle candidature est possible après une défaite. */
	readonly retryTurn: Turn | null;
	/**
	 * Courants du parti (B-36) : poids de chacun (somme 100), rejoués au vote des
	 * motions de chaque congrès. Le plus lourd tient la direction.
	 */
	readonly currents: Readonly<Record<PartyPosture, number>>;
	/** Courant du joueur : la dernière motion signée ou la ligne de sa candidature. */
	readonly current: PartyPosture | null;
	/** Geste du congrès en cours (synthèse, retrait, ouverture), remis à zéro au congrès. */
	readonly congressMove: Exclude<CongressMove, PartyPosture> | null;
}

/** Liens familiaux du joueur : identifiants de personnages (P2-08). */
export interface FamilyState {
	readonly partnerId: string | null;
	readonly childrenIds: readonly string[];
	readonly parentIds: readonly string[];
	readonly siblingIds: readonly string[];
	/** Ex-partenaires (séparation) et partenaires décédés. */
	readonly formerPartnerIds: readonly string[];
}

export type CharacterStatus = 'active' | 'retired' | 'dead';

/**
 * Personnage nommé (GDD §6.1, P2-04) : modèle commun aux membres de la
 * distribution initiale, aux dirigeants de parti et aux successeurs générés.
 * Un personnage parti reste dans l'état : textes figés, souvenirs et bilan le citent.
 */
export interface Character {
	/**
	 * Identifiant de la distribution (`cast.x`) pour un personnage initial, sinon
	 * `character.N`, N étant le rang de création (personnages jamais supprimés).
	 */
	readonly id: string;
	readonly name: string;
	/** Fonction affichée après le nom (successeurs générés), sinon `null`. */
	readonly epithet: string | null;
	readonly birthTurn: Turn;
	readonly partyId: string | null;
	/** Étiquettes de rôle (`journalist`, `party_leader`…) utilisées par les événements. */
	readonly tags: readonly string[];
	/** Fonction transmise au successeur à son départ ; `null` : pas de remplacement. */
	readonly renewal: string | null;
	/** Compétence générale, de 0 à 100, visible sur le CV d'un candidat (P2-05). */
	readonly competence: number;
	/** Traits réels : jamais exposés tels quels au joueur. */
	readonly traits: readonly string[];
	/** Traits connus du joueur (publics dès le départ, cachés une fois révélés). */
	readonly knownTraits: readonly string[];
	readonly status: CharacterStatus;
	/** Trimestre de départ (retraite ou décès), `null` tant qu'il est actif. */
	readonly leftTurn: Turn | null;
	/** Personnage auquel il succède, le cas échéant. */
	readonly successorOf: string | null;
}

/** Souvenir d'un acte important du joueur, gardé par un personnage. */
export interface Memory {
	readonly turn: Turn;
	/** Texte déjà résolu, en français. */
	readonly text: string;
	/** Sens de la variation d'attitude associée. */
	readonly tone: 'positive' | 'negative';
}

/** Relation orientée : attitude d'un personnage envers le joueur et ses souvenirs. */
/** Proximité d'une liste partenaire (B-15, D-01). */
export type MergeProximity = 'natural' | 'compatible' | 'against_nature' | 'unthinkable';

/** Fusion tentée par le joueur entre les deux tours (B-15) : liste sollicitée et réponse. */
export interface MergeAttempt {
	/** Candidature sollicitée au procès-verbal. */
	readonly partnerId: string;
	readonly partyId: string | null;
	readonly proximity: MergeProximity;
	/** Le parti du joueur interdisait l'alliance : passer outre est sanctionné. */
	readonly forbidden: boolean;
	readonly accepted: boolean;
}

export interface Relationship {
	/** Trimestre de la première rencontre. */
	readonly metTurn: Turn;
	/** Attitude envers le joueur, de -100 à 100 (cachée : seule une tendance est montrée). */
	readonly attitude: number;
	/** Souvenirs, du plus ancien au plus récent, en nombre borné. */
	readonly memories: readonly Memory[];
}

/** Variation concernant un personnage, produite par un effet ou une rencontre. */
export type PeopleChange =
	| { readonly kind: 'met'; readonly characterId: string }
	| { readonly kind: 'relation'; readonly characterId: string; readonly delta: number }
	| { readonly kind: 'revealed'; readonly characterId: string; readonly traitId: string };

/** Vieillissement des personnages à la frontière du trimestre. */
export interface CharactersRecord {
	readonly departures: readonly {
		readonly characterId: string;
		readonly reason: 'death' | 'retirement';
	}[];
	readonly arrivals: readonly { readonly characterId: string; readonly successorOf: string }[];
}

export interface PartyState {
	/** Force électorale relative, entière, dans les bornes de l'équilibrage. */
	readonly strength: number;
	/**
	 * Tendance de fond (B-23) vers laquelle la force revient : elle dérive avec
	 * l'usure du pouvoir, les vagues d'époque et les secousses.
	 */
	readonly trend: number;
	/** Personnage à la tête du parti. */
	readonly leaderId: string;
}

/** Acte d'une grande crise (B-25). */
export type CrisisAct = 'crash' | 'recession' | 'recovery';

/** Grande crise en cours (B-25). */
export interface ActiveCrisis {
	readonly crisisId: string;
	readonly startTurn: Turn;
	readonly act: CrisisAct;
	/** Trimestres restants de l'acte (récession ou reprise ; au krach, récession prévue). */
	readonly turnsLeft: number;
	/** Colère attisée par les cartes (`steerCrisis`), ajoutée à l'indice tant que dure la crise. */
	readonly stoked: number;
	/** Points de tendance reportés par la colère pendant la crise, par parti (gains positifs). */
	readonly swing: Readonly<Record<string, number>>;
}

/** Grandes crises de la partie (B-25). */
export interface CrisesState {
	readonly current: ActiveCrisis | null;
	/** Crises passées ou en cours, dans l'ordre (`endTurn` nul tant qu'elle dure). */
	readonly history: readonly {
		readonly crisisId: string;
		readonly startTurn: Turn;
		readonly endTurn: Turn | null;
	}[];
	/** Début du risque courant (ouverture ou fin du répit), sinon `null` : aucun risque. */
	readonly riskSince: Turn | null;
	/** Fin du répit après le dernier krach : pas de risque avant ce trimestre. */
	readonly calmUntil: Turn;
	/** Effet cliquet : points ajoutés à la force de référence de chaque parti. */
	readonly ratchet: Readonly<Record<string, number>>;
}

/** Vote du joueur sur un texte (B-37). */
export type BillVote = 'for' | 'against' | 'abstain';

/** Texte de loi en discussion à l'Assemblée (B-37). */
export interface BillState {
	readonly billId: string;
	readonly tabledTurn: Turn;
	/** Trimestre du vote : le scrutin se tient à la fin de ce trimestre. */
	readonly voteTurn: Turn;
	/** Engagé au 49.3 : adopté sans vote, une motion de censure suit. */
	readonly forced: boolean;
	/** Obstruction de l'opposition : le vote a déjà reculé d'un trimestre. */
	readonly obstructed: boolean;
	readonly playerVote: BillVote | null;
}

/** Motion de censure déposée (B-37), votée à la fin de son trimestre. */
export interface CensureState {
	readonly turn: Turn;
	/** Après un 49.3, déposée par l'opposition, ou par le joueur. */
	readonly cause: 'forced' | 'opposition' | 'player';
	readonly playerVote: 'censure' | 'spare' | null;
	/** Défense du Premier ministre joueur. */
	readonly defense: 'combat' | 'concessions' | 'threaten' | null;
}

/** Scrutin public à l'Assemblée (B-37). */
export interface ParliamentVoteRecord {
	readonly turn: Turn;
	readonly kind: 'bill' | 'forced' | 'rejected' | 'censure' | 'confidence';
	readonly billId: string | null;
	/** Texte adopté, censure votée, confiance accordée. */
	readonly passed: boolean;
	/** Voix pour (texte, censure, confiance) ; la majorité absolue est la moitié des sièges plus un. */
	readonly votes: number;
	readonly playerVote: BillVote | 'censure' | 'spare' | null;
	/** La voix du joueur (et de ceux qu'il entraîne) a fait basculer le scrutin. */
	readonly decisive: boolean;
}

/** Passage du joueur à Matignon (B-37), gardé pour le bilan. */
export interface MatignonRecord {
	readonly since: Turn;
	readonly until: Turn | null;
	readonly adopted: number;
	readonly forced: number;
	readonly censuresSurvived: number;
	readonly confidenceWon: number;
	readonly end: MandateEndReason | null;
}

/**
 * Parlement (B-37) : cohésion de la majorité, texte en discussion, motion de
 * censure, question de confiance, dissolution et passages à Matignon.
 */
export interface ParliamentState {
	/** Cohésion de la majorité gouvernementale, de 0 à 100. */
	readonly cohesion: number;
	readonly nextBillTurn: Turn;
	readonly bill: BillState | null;
	readonly censure: CensureState | null;
	/** Question de confiance posée, votée à la fin de ce trimestre. */
	readonly confidenceTurn: Turn | null;
	/** Premier trimestre où une nouvelle question de confiance peut être posée. */
	readonly nextConfidenceTurn: Turn;
	/** Dissolution prononcée, en attente des législatives anticipées. */
	readonly dissolution: { readonly turn: Turn; readonly byPlayer: boolean } | null;
	/** Derniers scrutins publics, du plus ancien au plus récent. */
	readonly votes: readonly ParliamentVoteRecord[];
	/** Textes déjà inscrits, pioche sans remise jusqu'à épuisement. */
	readonly usedBills: readonly string[];
	/** Passages du joueur à Matignon, du plus ancien au plus récent. */
	readonly matignon: readonly MatignonRecord[];
}

/** Relevé des intentions de vote d'un trimestre (B-23). */
export interface PollEntry {
	readonly turn: Turn;
	/** Parti au gouvernement à ce relevé. */
	readonly governingPartyId: string;
	readonly shares: Readonly<Record<string, number>>;
}

/** Contexte national abstrait (ARCHITECTURE.md §4.2) : indicateurs et partis. */
export interface WorldState {
	readonly indicators: { readonly [K in IndicatorId]: number };
	/** États des partis du catalogue, par identifiant. */
	readonly parties: Readonly<Record<string, PartyState>>;
	readonly governingPartyId: string;
	/** Trimestre d'arrivée au pouvoir du parti qui gouverne, pour l'usure (B-23). */
	readonly governingSince: Turn;
	/** Vagues d'époque déjà déclenchées et leur trimestre de départ (B-23). */
	readonly waves: Readonly<Record<string, Turn>>;
	/** Grandes crises (B-25) : crise en cours, passées, risque et marches laissées. */
	readonly crises: CrisesState;
	/**
	 * Intentions de vote nationales à chaque trimestre (B-23), en % entiers par
	 * parti, de la plus ancienne à la plus récente : la courbe de La France.
	 */
	readonly polls: readonly PollEntry[];
	/**
	 * Président de la République (P3-35), personnage du monde réélu ou remplacé
	 * à chaque échéance ; il nomme le Premier ministre dans la majorité.
	 */
	readonly president: {
		readonly characterId: string;
		readonly partyId: string;
		readonly electedTurn: Turn;
		readonly termEndTurn: Turn;
	};
	/** Médias du catalogue, par identifiant (P3-03). */
	readonly media: Readonly<Record<string, MediaState>>;
	/** Mémoire anti-répétition du fil de presse (P3-15). */
	readonly press: PressMemory;
	/**
	 * Commune du joueur (B-32) : couleur politique, maire sortant, dernières
	 * municipales et succession ; absente si le catalogue n'en décrit pas.
	 */
	readonly commune?: CommuneState | undefined;
	/**
	 * Rivaux incarnés (B-33), révélés et passés, dans l'ordre d'apparition ;
	 * absents si le catalogue n'en décrit pas.
	 */
	readonly rivals?: readonly Rival[] | undefined;
	/** Parlement et Matignon (B-37) ; absent si le catalogue n'en décrit pas. */
	readonly parliament?: ParliamentState | undefined;
}

/**
 * Mémoire du fil de presse (P3-15) : pioche sans remise des titres et délai
 * thématique des articles consacrés au joueur.
 */
export interface PressMemory {
	/**
	 * Par pool (`headlinePoolKey` : sujet, tonalité, précision, famille de
	 * média), titres parus depuis son dernier recyclage, du plus ancien au plus
	 * récent : un titre n'y revient qu'une fois le pool épuisé.
	 */
	readonly usedHeadlines: Readonly<Record<string, readonly string[]>>;
	/**
	 * Angles (`sujet:précision`) des derniers articles consacrés au joueur, du
	 * plus ancien au plus récent ; une chaîne vide marque un sujet passé sous silence.
	 */
	readonly recentAngles: readonly string[];
}

/** Média envers le joueur (P3-03) : relation et dernière interview accordée. */
export interface MediaState {
	/** Relation envers le joueur, de -100 à 100 ; revient vers celle du catalogue. */
	readonly relation: number;
	/** Trimestre de la dernière interview, `null` si aucune. */
	readonly interviewTurn: Turn | null;
}

export type MandateEndReason =
	| 'term'
	| 'resigned'
	| 'government_change'
	| 'replaced'
	| 'removed'
	/** Gouvernement renversé par une censure ou une confiance refusée (B-37). */
	| 'censured';

/** Exemplaire de mandat exercé par le joueur (définition `mandate.*`, instance `term.N`). */
export interface MandateInstance {
	/** `term.N`, N étant le rang d'attribution (jamais réutilisé). */
	readonly instanceId: string;
	readonly mandateId: string;
	/** Trimestre d'entrée en fonction : le mandat produit à partir de ce trimestre. */
	readonly startTurn: Turn;
	readonly access: 'election' | 'nomination';
	readonly status: 'active' | 'ended';
	/** Trimestre de fin, `null` tant que le mandat est en cours. */
	readonly endTurn: Turn | null;
	readonly endReason: MandateEndReason | null;
	/**
	 * Siège d'assemblée (P3-29) : majorité (liste victorieuse) ou opposition ;
	 * `null` hors scrutin de liste.
	 */
	readonly side: 'majority' | 'opposition' | null;
	/** Portefeuille d'un ministre (P3-35), sinon `null`. */
	readonly portfolio: string | null;
	/**
	 * Commune d'un mandat local (B-35) : son nom et sa taille, qui fixe les
	 * revenus, le cabinet et la stature ; absent hors mandat municipal.
	 */
	readonly town?: { readonly name: string; readonly sizeId: string } | undefined;
}

export interface BallotShare {
	readonly partyId: string;
	/** Part des suffrages, en % entier (le total vaut 100). */
	readonly percent: number;
}

/** Échéance électorale (instance `ballot.N`) ; le scrutin a lieu à la fin de son trimestre. */
export interface Ballot {
	readonly ballotId: string;
	readonly electionId: string;
	readonly turn: Turn;
	/** Dernier trimestre où une candidature peut être déposée (P2-03). */
	readonly filingClosesTurn: Turn;
	readonly early: boolean;
	readonly status: 'scheduled' | 'held' | 'cancelled';
	/** Parts triées par ordre décroissant, une fois le scrutin tenu. */
	readonly shares: readonly BallotShare[] | null;
	readonly winnerPartyId: string | null;
	/** Motif d'annulation (élection anticipée), sinon `null`. */
	readonly cancelReason: string | null;
	/**
	 * Grands partis de ce scrutin (B-32), figés à l'ouverture de la campagne
	 * (part nationale d'au moins `bigPartyMinPercent`), `null` avant.
	 */
	readonly bigParties: readonly string[] | null;
	/**
	 * Procès-verbal du scrutin sur le territoire du joueur (P3-29), établi au
	 * vote, avec ou sans candidature du joueur ; `null` avant le vote.
	 */
	readonly report: BallotReport | null;
}

/** Issue d'une candidature ou d'une liste au procès-verbal (P3-29). */
export type ContestantStatus =
	/** Élue au premier tour, ou arrivée en tête au second. */
	| 'won'
	/** Battue au dernier tour auquel elle a pris part. */
	| 'lost'
	/** Qualifiée, en attente du second tour (décision du joueur). */
	| 'qualified'
	/** Fusionnée dans une autre liste entre les deux tours. */
	| 'merged'
	/** Retirée entre les deux tours. */
	| 'withdrawn'
	/** Sous le seuil de maintien, éliminée au premier tour. */
	| 'eliminated';

/** Candidature ou liste d'un procès-verbal (P3-29). */
export interface BallotContestant {
	/** `c.N`, rang de création dans le procès-verbal. */
	readonly contestantId: string;
	/** Parti de l'étiquette, `null` pour une candidature sans étiquette. */
	readonly partyId: string | null;
	/** Tête de liste ou candidat nommé ; `null` pour le joueur ou une tête anonyme. */
	readonly leaderId: string | null;
	/** Conduite par le joueur. */
	readonly player: boolean;
	/** Candidature dissidente (joueur sans investiture de son parti). */
	readonly dissident: boolean;
	/** Part des suffrages exprimés au premier tour, en ‰ (total 1000). */
	readonly firstRound: number;
	/** Part au second tour, en ‰ (total 1000 entre les présents) ; `null` sinon. */
	readonly secondRound: number | null;
	/** Sièges obtenus (1 pour l'élu d'un scrutin uninominal). */
	readonly seats: number;
	readonly status: ContestantStatus;
	/** Liste d'accueil d'une fusion, sinon `null`. */
	readonly mergedInto: string | null;
}

/** Procès-verbal d'un scrutin (P3-29), commun à toutes les vues. */
export interface BallotReport {
	/** Lieu du scrutin : commune, région, circonscription ou département. */
	readonly place: string;
	/** Mode effectif : liste, uninominal, ou liste/majoritaire des sénatoriales. */
	readonly system: 'list' | 'single' | 'senate_list' | 'senate_majority';
	/** Sièges à pourvoir. */
	readonly seats: number;
	/** Participation, en % des inscrits. */
	readonly turnout: number;
	readonly contestants: readonly BallotContestant[];
	/** `runoff_pending` : premier tour connu, second tour suspendu à la décision du joueur. */
	readonly stage: 'runoff_pending' | 'final';
	/** Un second tour a eu (ou aura) lieu. */
	readonly secondRound: boolean;
	/** Candidature ou liste victorieuse, `null` tant que le second tour attend. */
	readonly winnerId: string | null;
	/** Liste ou candidature où figure le joueur, `null` s'il n'est pas candidat. */
	readonly playerContestantId: string | null;
	/** Rang du joueur sur sa liste (1 : tête de liste ou candidat). */
	readonly playerRank: number | null;
	/** Le joueur est élu ; `null` s'il n'est pas candidat ou tant que le second tour attend. */
	readonly playerElected: boolean | null;
}

export type CampaignStatus = 'running' | 'won' | 'lost' | 'disqualified' | 'withdrawn';

/** Proposition d'entrée au gouvernement (P3-35), offerte à la frontière. */
export interface AppointmentOffer {
	readonly mandateId: string;
	/** Portefeuille d'un ministère, `null` pour un secrétariat d'État. */
	readonly portfolio: string | null;
	readonly offeredTurn: Turn;
	/** Remaniement (le joueur est déjà au gouvernement) plutôt que formation. */
	readonly reshuffle: boolean;
}

/**
 * Demande d'investiture nationale (P3-30, instance `investiture.N`) : tranchée
 * une seule fois à la frontière du trimestre de la demande ; accordée, elle
 * vaut candidature sous l'étiquette ; refusée, elle ouvre le choix entre
 * renoncer et une candidature dissidente.
 */
export interface InvestitureRequest {
	readonly requestId: string;
	readonly ballotId: string;
	readonly electionId: string;
	readonly partyId: string;
	readonly requestedTurn: Turn;
	/** `joined` : après un refus, rattaché à la liste du parti sans en être la tête. */
	readonly status: 'pending' | 'granted' | 'refused' | 'dissident' | 'renounced' | 'joined';
	readonly resolvedTurn: Turn | null;
	/** Motifs publics de la décision (facteurs défavorables), rédigés. */
	readonly reasons: readonly string[];
}

/** Candidature du joueur à une échéance (instance `campaign.N`, P2-03). */
export interface Campaign {
	readonly campaignId: string;
	readonly ballotId: string;
	readonly electionId: string;
	readonly declaredTurn: Turn;
	/** Parti du joueur à la déclaration, `null` pour une candidature indépendante. */
	readonly partyId: string | null;
	/** Investi par son parti (soutien suffisant de l'appareil) ; sinon dissident ou indépendant. */
	readonly invested: boolean;
	/** Préparation accumulée (actions de campagne et temps écoulé). */
	readonly preparation: number;
	/**
	 * Avance personnelle versée à cette campagne (P3-23), en centimes : rendue
	 * à l'argent personnel après le scrutin si le score le permet, perdue sinon.
	 */
	readonly advanceCents: number;
	/**
	 * Adversaire principal nommé (P2-06), attribué à la frontière qui suit la
	 * déclaration et remplacé s'il quitte la vie publique avant le scrutin.
	 */
	readonly opponentId: string | null;
	readonly status: CampaignStatus;
	/** Score du joueur face à l'adversaire principal, en %, une fois le scrutin tenu. */
	readonly playerPercent: number | null;
	/** Motif d'une disqualification, sinon `null`. */
	readonly reason: string | null;
	/** Tête de liste (ou candidat) ou colistier sur la liste d'un parti (P3-29). */
	readonly role: 'head' | 'colistier';
	/** Rang sur la liste, fixé à la déclaration (1 pour une tête de liste). */
	readonly listRank: number;
	/** Trimestre où le résultat est connu (fin du second tour), `null` en campagne. */
	readonly resultTurn: Turn | null;
}

export type StaffLeaveReason = 'resigned' | 'dismissed' | 'poached' | 'retired' | 'died';

/** Collaborateur sur un poste clé (P2-05) ; un départ est conservé pour l'historique. */
export interface StaffMember {
	readonly characterId: string;
	readonly postId: string;
	/** Trimestre d'embauche : la production commence au trimestre suivant. */
	readonly hiredTurn: Turn;
	/** Mission persistante, modifiable hors tour. */
	readonly missionId: string;
	readonly status: 'active' | 'left';
	readonly leftTurn: Turn | null;
	readonly leaveReason: StaffLeaveReason | null;
	/** Salaire convenu par trimestre (P3-20), en centimes de budget politique. */
	readonly salaryCents: number;
	/** Prime d'arrivée restant due, payée avec le premier salaire (P3-20). */
	readonly bonusDueCents: number;
	/** Progression en cours vers le prochain point de compétence, en dixièmes (P3-21). */
	readonly progressTenths: number;
	/** Compétence à l'embauche ou à la dernière demande d'augmentation (P3-21). */
	readonly reviewedCompetence: number;
	/** Trimestre du dernier accord ou de la dernière demande d'augmentation (P3-21). */
	readonly reviewTurn: Turn;
}

/** Candidat présélectionné pour un poste vacant, avec le profil qui l'a fait proposer. */
export interface ShortlistEntry {
	readonly characterId: string;
	readonly profileId: string;
	/** Entretiens approfondis déjà menés (P3-20). */
	readonly interviews: number;
	/**
	 * Vérification du dossier (P3-21) : traits cachés signalés par les
	 * références, peut-être à tort ; `null` tant que rien n'a été vérifié.
	 */
	readonly hints: readonly string[] | null;
	/**
	 * Contre-proposition après un premier refus (P3-33) : salaire qu'il
	 * accepterait, valable jusqu'au trimestre indiqué inclus ; sinon `null`.
	 */
	readonly counterOffer: { readonly salaryCents: number; readonly untilTurn: Turn } | null;
}

/** Recherche de candidats commandée, en attente de son échéance (P3-21). */
export interface RecruitmentSearch {
	readonly postId: string;
	readonly level: SearchLevel;
	/** Trait public exigé, ou `null`. */
	readonly trait: string | null;
	readonly orderedTurn: Turn;
	/** Frontière à laquelle le résultat arrive (une seule résolution). */
	readonly dueTurn: Turn;
}

/** Issue d'une recherche à son échéance (P3-21). */
export interface SearchOutcomeRecord {
	readonly postId: string;
	readonly level: SearchLevel;
	readonly trait: string | null;
	/** `cancelled` : poste pourvu ou fermé entre-temps. */
	readonly outcome: 'found' | 'failed' | 'cancelled';
	readonly candidates: readonly string[];
	/** Part du prix rendue au budget politique. */
	readonly refundCents: number;
}

/** Production d'un collaborateur au trimestre résolu. */
export interface StaffProductionRecord {
	readonly characterId: string;
	readonly missionId: string;
	/** `unpaid` : salaire impayé faute de budget, aucune production. */
	readonly status: 'active' | 'unpaid';
	readonly changes: readonly ResourceChange[];
	readonly politics: readonly PoliticalChange[];
	readonly stress: number;
}

/** Entourage à la fin du trimestre : salaires, production, départs et présélections. */
export interface StaffRecord {
	/** Salaires payés sur le budget politique (la part couverte par le crédit en est exclue). */
	readonly payroll: readonly ResourceChange[];
	/** Salaires payés sur le crédit collaborateurs des mandats (B-08), en centimes. */
	readonly creditUsedCents: number;
	readonly production: readonly StaffProductionRecord[];
	readonly departures: readonly {
		readonly characterId: string;
		readonly postId: string;
		readonly reason: StaffLeaveReason;
	}[];
	/** Postes pour lesquels une nouvelle présélection a été proposée. */
	readonly shortlisted: readonly string[];
	/** Recherches arrivées à échéance (P3-21). */
	readonly searches: readonly SearchOutcomeRecord[];
	/** Compétence gagnée en poste ce trimestre (P3-21). */
	readonly progress: readonly {
		readonly characterId: string;
		readonly from: number;
		readonly to: number;
	}[];
	/** Demandes d'augmentation adressées ce trimestre (P3-21). */
	readonly raiseRequests: readonly string[];
	/** Candidats partis faute de réponse à leur contre-proposition (P3-33). */
	readonly counterLapsed: readonly string[];
}

/** Règles du cumul en vigueur, copiées du catalogue (modifiables par réforme, P3-05). */
export interface InstitutionsState extends InstitutionsDefinition {
	/** Mandats à détenir pour en obtenir un autre, par définition (copie de `requires`). */
	readonly prerequisites: Readonly<Record<string, readonly string[]>>;
	/** Niveau en vigueur de chaque paramètre institutionnel (P3-05). */
	readonly parameters: Readonly<Record<string, string>>;
	/** Réformes proposées ou décidées, dans l'ordre (`reform.N`, jamais supprimées). */
	readonly reforms: readonly ReformRecord[];
}

/**
 * Réforme institutionnelle (P3-05) : proposée par le joueur (votée à la
 * frontière du trimestre) ou décidée par le gouvernement ; adoptée, elle entre
 * en vigueur au 1er janvier suivant et persiste.
 */
export interface ReformRecord {
	readonly reformId: string;
	readonly parameterId: string;
	readonly levelId: string;
	/** Niveau en vigueur au moment de la proposition. */
	readonly fromLevelId: string;
	readonly origin: 'player' | 'government';
	readonly proposedTurn: Turn;
	readonly status: 'proposed' | 'rejected' | 'scheduled' | 'enacted';
	/** Chance d'adoption au vote (proposition du joueur), `null` sinon. */
	readonly adoptionPercent: number | null;
	/** Trimestre d'entrée en vigueur (1er janvier), une fois adoptée. */
	readonly activationTurn: Turn | null;
}

/** Réformes à la frontière : votes, réformes du gouvernement, entrées en vigueur (P3-05). */
export interface InstitutionsRecord {
	readonly changes: readonly ResourceChange[];
	readonly gauges: readonly GaugeChange[];
	readonly politics: readonly PoliticalChange[];
}

/** Variation politique produite par un effet (journal). */
export type PoliticalChange =
	| { readonly kind: 'indicator'; readonly indicator: IndicatorId; readonly delta: number }
	| { readonly kind: 'partyStrength'; readonly partyId: string; readonly delta: number }
	| { readonly kind: 'joined'; readonly partyId: string }
	| { readonly kind: 'left'; readonly partyId: string }
	| { readonly kind: 'support'; readonly groupId: string; readonly delta: number }
	| { readonly kind: 'mandateStarted'; readonly instanceId: string; readonly mandateId: string }
	| {
			readonly kind: 'mandateEnded';
			readonly instanceId: string;
			readonly mandateId: string;
			readonly reason: MandateEndReason;
	  }
	| {
			readonly kind: 'candidacy';
			readonly campaignId: string;
			readonly ballotId: string;
			readonly invested: boolean;
	  }
	| { readonly kind: 'preparation'; readonly delta: number }
	/** Poids sur la grande crise en cours (B-25) : trimestres de récession et colère attisée. */
	| { readonly kind: 'crisis'; readonly turns: number; readonly anger: number }
	/** Avance personnelle versée à une campagne (P3-23). */
	| { readonly kind: 'campaignAdvance'; readonly campaignId: string; readonly cents: number }
	/** Poids gagné pour succéder au maire en cours de mandat (B-32). */
	| { readonly kind: 'successorClaim'; readonly delta: number }
	/** Déménagement (B-35) : de l'ancienne commune vers la ville visée. */
	| {
			readonly kind: 'moved';
			readonly from: string;
			readonly to: string;
			readonly sizeId: string;
			readonly parachute: boolean;
	  }
	/** Dauphin (B-35) : adoubé, puis élu ou battu dans l'ancienne ville. */
	| {
			readonly kind: 'dauphin';
			readonly characterId: string;
			readonly town: string;
			readonly outcome: 'anointed' | 'elected' | 'beaten';
	  }
	/**
	 * Départ du maire en cours de mandat (B-32) : le conseil élit le joueur
	 * (`successorId` nul) ou le premier adjoint ; scores comparés.
	 */
	| {
			readonly kind: 'mayorSuccession';
			readonly departedId: string;
			readonly reason: MayorDeparture;
			readonly successorId: string | null;
			readonly playerScore: number | null;
			readonly rivalScore: number;
	  }
	/** Place de colistier renégociée : rang avant et après (inchangé après un raté). */
	| {
			readonly kind: 'listRank';
			readonly campaignId: string;
			readonly from: number;
			readonly to: number;
	  }
	| { readonly kind: 'hired'; readonly characterId: string; readonly postId: string }
	/** Candidat qui décline l'offre (P3-20) : il quitte la présélection. */
	| {
			readonly kind: 'hireRefused';
			readonly characterId: string;
			readonly postId: string;
			/** Salaire de la contre-proposition (P3-33), `null` quand le candidat s'en va. */
			readonly counterCents: number | null;
	  }
	/** Entretien approfondi avec un candidat (P3-20). */
	| { readonly kind: 'interviewed'; readonly characterId: string; readonly postId: string }
	/** Recherche de candidats commandée (P3-21). */
	| {
			readonly kind: 'searchOrdered';
			readonly postId: string;
			readonly level: SearchLevel;
			readonly dueTurn: Turn;
	  }
	/** Dossier du candidat vérifié (P3-21). */
	| { readonly kind: 'vetted'; readonly characterId: string; readonly postId: string }
	/** Augmentation accordée (P3-21). */
	| {
			readonly kind: 'raiseGranted';
			readonly characterId: string;
			readonly salaryCents: number;
	  }
	| {
			readonly kind: 'familyJoined';
			readonly characterId: string;
			readonly relation: 'partner' | 'child';
	  }
	| { readonly kind: 'separated'; readonly characterId: string }
	| {
			readonly kind: 'staffLeft';
			readonly characterId: string;
			readonly postId: string;
			readonly reason: StaffLeaveReason;
	  }
	/** Investiture demandée, accordée, refusée, puis dissidence ou renoncement (P3-30). */
	| {
			readonly kind: 'investiture';
			readonly requestId: string;
			readonly ballotId: string;
			readonly status: InvestitureRequest['status'];
	  }
	/** Proposition d'entrée au gouvernement, acceptée ou déclinée (P3-35). */
	| {
			readonly kind: 'appointment';
			readonly mandateId: string;
			readonly portfolio: string | null;
			readonly status: 'offered' | 'accepted' | 'declined';
	  }
	/** Statut dans le parti (P3-34) : promotion, congrès gagné ou perdu, chef renversé. */
	| {
			readonly kind: 'partyRank';
			readonly partyId: string;
			readonly rank: PartyRank;
			readonly reason:
				'promotion' | 'congress_won' | 'congress_lost' | 'ousted' | 'confirmed' | 'withdrew';
	  }
	/** Candidature à la direction déclarée ou renforcée (P3-34). */
	| { readonly kind: 'partyBid'; readonly posture: PartyPosture; readonly rallies: number }
	/** Geste du congrès (B-36) : motion signée, synthèse, retrait, ouverture. */
	| { readonly kind: 'congressMove'; readonly move: CongressMove }
	/** Geste au Parlement ou à Matignon (B-37). */
	| { readonly kind: 'parliamentMove'; readonly move: ParliamentMove }
	/** Cohésion de la majorité (B-37). */
	| { readonly kind: 'cohesion'; readonly delta: number }
	/** Scrutin à l'Assemblée (B-37). */
	| { readonly kind: 'parliamentVote'; readonly vote: ParliamentVoteRecord }
	/** Texte inscrit, motion déposée (B-37). */
	| { readonly kind: 'billTabled'; readonly billId: string; readonly voteTurn: Turn }
	| { readonly kind: 'censureFiled'; readonly cause: CensureState['cause']; readonly turn: Turn }
	/** Gouvernement renversé (B-37) : censure ou confiance refusée ; dissolution ou nouveau gouvernement. */
	| {
			readonly kind: 'governmentFell';
			readonly reason: 'censure' | 'confidence';
			readonly dissolved: boolean;
	  }
	/** Vote des motions au congrès (B-36) : courant arrivé en tête et sort de la motion du joueur. */
	| {
			readonly kind: 'congressVote';
			readonly partyId: string;
			readonly winner: PartyPosture;
			readonly playerCurrent: PartyPosture | null;
			readonly weights: Readonly<Record<PartyPosture, number>>;
	  }
	/** Second tour tranché après la décision du joueur (P3-29), fusion tentée comprise (B-15). */
	| {
			readonly kind: 'runoff';
			readonly campaignId: string;
			readonly decision: 'maintain' | 'merge' | 'withdraw';
			readonly status: Exclude<CampaignStatus, 'running'>;
			readonly playerPercent: number | null;
			readonly merge: MergeAttempt | null;
	  }
	| {
			readonly kind: 'earlyElection';
			readonly ballotId: string;
			readonly electionId: string;
			readonly turn: Turn;
	  }
	/** Acte douteux inscrit au registre des faits (P3-01). */
	| { readonly kind: 'fact'; readonly factId: string; readonly offenseId: string }
	/** Étape d'une promesse du registre (P3-04). */
	| {
			readonly kind: 'promise';
			readonly pledgeId: string;
			readonly promiseId: string;
			readonly change: PromiseChange;
	  }
	| {
			readonly kind: 'promiseProgress';
			readonly pledgeId: string;
			readonly promiseId: string;
			readonly delta: number;
	  }
	/** Relation d'un média envers le joueur (P3-03). */
	| { readonly kind: 'mediaRelation'; readonly mediaId: string; readonly delta: number }
	/** Interview accordée, publiée à la frontière du trimestre (P3-03). */
	| { readonly kind: 'interview'; readonly mediaId: string }
	/** Étape d'une réforme institutionnelle (P3-05). */
	| {
			readonly kind: 'reform';
			readonly reformId: string;
			readonly parameterId: string;
			readonly levelId: string;
			readonly origin: 'player' | 'government';
			readonly change: 'proposed' | 'adopted' | 'rejected' | 'enacted';
	  }
	| RivalChange;

/**
 * Rival (B-33) : révélé, poste gagné ou perdu, trait ou dossier découvert,
 * pacte, humiliation, ralliement, trahison, sortie. `detail` : trait, dossier,
 * archétype ou motif de sortie selon le cas ; `value` : variation de poids.
 */
export type RivalChangeKind =
	| 'revealed'
	| 'trait'
	| 'dossier'
	| 'pact'
	| 'pactRefused'
	| 'humiliated'
	| 'backfire'
	| 'rallied'
	| 'rallyRefused'
	| 'clout'
	| 'ally'
	| 'betrayed'
	| 'converted'
	| 'defeated'
	| 'won'
	| 'manoeuvre'
	/** Scandales offensifs (B-34) : fuite, fuite remontée, affaire inventée, démentie, rival blanchi. */
	| 'leaked'
	| 'leakTraced'
	| 'fabricated'
	| 'denied'
	| 'vindicated'
	| 'ended';

export interface RivalChange {
	readonly kind: 'rival';
	readonly characterId: string;
	readonly arena: RivalArena;
	readonly change: RivalChangeKind;
	readonly detail: string | null;
	readonly value: number;
}

/** Motif de sortie d'un rival (B-33) ; `scandal` : démission après une fuite (B-34). */
export type RivalExit =
	'beaten' | 'retired' | 'dead' | 'left' | 'promoted' | 'replaced' | 'scandal';

/**
 * Rival incarné (B-33) : un personnage par arène (commune, circonscription,
 * parti), révélé quand son ambition croise celle du joueur. Archétype, poste
 * réel, poids (0-100), dossiers cachés, camp, pacte, défaites face au joueur.
 */
export interface Rival {
	readonly characterId: string;
	readonly arena: RivalArena;
	readonly archetypeId: string;
	/** Tient le poste réel de l'arène (maire, député de la circonscription, numéro 2 du parti). */
	readonly holdsPost: boolean;
	readonly stance: RivalStance;
	/** Poids politique, de 0 à 100 : force de l'adversaire, résistance aux cartes. */
	readonly clout: number;
	/** Dossiers cachés, ceux que l'enquête a mis au jour et ceux déjà fuités (B-34). */
	readonly dossiers: readonly {
		readonly dossierId: string;
		readonly known: boolean;
		readonly leaked: boolean;
	}[];
	/** Dernière affaire inventée contre lui (B-34), sinon `null`. */
	readonly lastFabricatedTurn: Turn | null;
	readonly revealedTurn: Turn;
	/** Pacte de non-agression jusqu'à ce trimestre inclus, sinon `null`. */
	readonly pactUntil: Turn | null;
	/** Prochaine manœuvre au plus tôt. */
	readonly nextMoveTurn: Turn;
	/** Défaites face au joueur (scrutins de son arène, congrès). */
	readonly defeats: number;
	readonly status: 'active' | 'ended';
	readonly endTurn: Turn | null;
	readonly endReason: RivalExit | null;
}

/**
 * Étapes d'une promesse : annoncée (`made`), en cours après la victoire
 * (`started`), sans lendemain après une défaite (`lapsed`), amendée par un
 * compromis, issue (`kept`, `partial`, `abandoned`) ou rappelée en campagne.
 */
export type PromiseChange =
	| 'made'
	| 'started'
	/** Élu sans le mandat qui donne le levier de la promesse (P3-22). */
	| 'limited'
	/** Élu de l'opposition : la promesse devient un combat (playtest 0.3.0). */
	| 'fight'
	| 'lapsed'
	| 'amended'
	| 'kept'
	| 'partial'
	| 'abandoned'
	| 'recalled';

/**
 * Promesse du registre (P3-04, GDD §7.5) : un engagement pris pendant une
 * campagne, réalisé une fois élu ou non, et conservé pour les rappels et le
 * bilan. Jamais supprimée.
 */
export interface PromiseRecord {
	/** `pledge.N`, N étant le rang d'annonce (jamais réutilisé). */
	readonly pledgeId: string;
	/** Promesse type (`promise.*`). */
	readonly promiseId: string;
	/** Campagne pendant laquelle l'engagement a été pris. */
	readonly campaignId: string;
	readonly announcedTurn: Turn;
	/**
	 * `announced` pendant la campagne (et après une défaite, close), `in_progress`
	 * une fois élu, puis l'issue : tenue, partiellement tenue ou abandonnée.
	 */
	readonly status: PromiseStatus;
	/** Avancement de la réalisation, de 0 à 100. */
	readonly progress: number;
	/** Compromis accepté : la promesse ne sera au mieux que partiellement tenue. */
	readonly amended: boolean;
	/**
	 * Levier institutionnel obtenu à l'élection (P3-22) : sans lui, la promesse
	 * ne sera au mieux que partiellement tenue. `false` tant qu'elle est annoncée.
	 */
	readonly leverHeld: boolean;
	/**
	 * Combat d'opposition (playtest 0.3.0) : élu de l'opposition municipale sans
	 * le levier, la promesse se mène depuis l'opposition, tenable, effets réduits.
	 */
	readonly fight: boolean;
	/** Trimestre à la fin duquel l'issue est constatée (en cours seulement), sinon `null`. */
	readonly dueTurn: Turn | null;
	/** Trimestre de l'issue, ou de la défaite pour une promesse sans lendemain. */
	readonly closedTurn: Turn | null;
	/** Nombre de rappels pendant les campagnes suivantes. */
	readonly recalls: number;
	readonly lastRecalledTurn: Turn | null;
}

/** Promesses à la frontière : réalisations, issues, rappels et leurs effets (P3-04). */
export interface PromisesRecord {
	readonly changes: readonly ResourceChange[];
	readonly gauges: readonly GaugeChange[];
	/** Étapes des promesses, puis variations de soutiens. */
	readonly politics: readonly PoliticalChange[];
}

/**
 * Fait du registre (P3-01) : acte douteux daté, avec ses protagonistes et sa
 * gravité. Justice, presse et bilan s'appuient sur ce même registre ; un fait
 * n'est jamais supprimé. Il ne dit rien d'une enquête ni d'une culpabilité
 * établie : ce sont des états distincts (ARCHITECTURE.md §8.4).
 */
/** Prêt bancaire du joueur (B-09). */
export interface Loan {
	/** `loan.N`, N étant le rang de souscription (jamais réutilisé). */
	readonly loanId: string;
	readonly kind: 'campaign' | 'personal';
	/** Démarche qui l'a souscrit. */
	readonly actionId: string;
	/** Candidature financée (prêt de campagne), sinon `null`. */
	readonly campaignId: string | null;
	readonly takenTurn: Turn;
	/** Montant versé, en centimes. */
	readonly principalCents: number;
	/** Reste dû, intérêts, frais et pénalités compris. */
	readonly balanceCents: number;
	/** Échéance trimestrielle, prélevée sur l'argent personnel ; 0 en attente du remboursement public. */
	readonly installmentCents: number;
	/** Taux trimestriel, en points de base. */
	readonly rateBasisPoints: number;
	readonly status: 'awaiting_refund' | 'repaying' | 'repaid';
	/** Échéances impayées depuis la souscription ou la dernière saisie. */
	readonly defaults: number;
	readonly closedTurn: Turn | null;
}

/** Financement politique du joueur (B-09) : prêts et rallonges du parti. */
export interface FinanceState {
	readonly loans: readonly Loan[];
	readonly nextLoanNumber: number;
	/** Trimestre de la dernière rallonge accordée, sinon `null`. */
	readonly lastTopUpTurn: Turn | null;
}

/** Financement du trimestre (B-09) : dotation, reversement, prêts. */
export interface FinanceRecord {
	/** Parti du joueur pendant le trimestre, sinon `null`. */
	readonly partyId: string | null;
	/** Dotation du parti versée au budget politique. */
	readonly grantCents: number;
	/** Part des indemnités reversée au parti, prélevée sur l'argent personnel. */
	readonly rebateCents: number;
	/** Échéances, intérêts et défauts, prêt par prêt. */
	readonly loans: readonly {
		readonly loanId: string;
		readonly interestCents: number;
		readonly paidCents: number;
		readonly defaulted: boolean;
		readonly penaltyCents: number;
	}[];
	/** Remboursements publics de campagne affectés à un prêt. */
	readonly refunds: readonly { readonly loanId: string; readonly cents: number }[];
	/** Biens saisis après des défauts répétés. */
	readonly seized: readonly {
		readonly loanId: string;
		readonly instanceId: string;
		readonly upgradeId: string;
		readonly proceedsCents: number;
	}[];
}

export interface Fact {
	/** `fact.N`, N étant le rang d'inscription (jamais réutilisé). */
	readonly factId: string;
	readonly offenseId: string;
	readonly turn: Turn;
	/** Gravité de 1 à 3. */
	readonly severity: number;
	/** Fonds détournés, en centimes (statistique de bilan, pas une monnaie). */
	readonly divertedCents: number;
	/** Auteur : `null` pour le joueur, sinon un personnage (le joueur est alors complice). */
	readonly authorId: string | null;
	/** Autres protagonistes (donateur, bénéficiaire…), sans le joueur. */
	readonly accompliceIds: readonly string[];
	/** Événement dont le choix a produit le fait. */
	readonly eventId: string;
	/** Personnage visé par une dénonciation calomnieuse (B-34), sinon absent. */
	readonly victimId?: string | undefined;
}

/**
 * Étape d'un dossier judiciaire (P3-01) : enquête après la révélation, mise en
 * examen dans l'attente du procès, appel après une première condamnation du
 * joueur, puis clôture. Une enquête n'établit aucune culpabilité.
 */
export type CaseStage = 'investigation' | 'indicted' | 'appeal' | 'closed';

export type CaseOutcome = 'dismissed' | 'acquitted' | 'convicted';

export interface Sentence {
	/** Amende prononcée, en centimes (prélevée dans la limite de l'argent personnel). */
	readonly fineCents: number;
	/** Inéligibilité, en trimestres (0 : aucune). */
	readonly ineligibilityTurns: number;
	readonly prison: 'none' | 'suspended' | 'firm';
}

/** Dossier judiciaire ouvert par la révélation d'un fait (instance `case.N`). */
export interface LegalCase {
	readonly caseId: string;
	readonly factId: string;
	/** Personne poursuivie : `null` pour le joueur, sinon l'auteur du fait. */
	readonly defendantId: string | null;
	/** Trimestre de la révélation. */
	readonly openedTurn: Turn;
	readonly stage: CaseStage;
	/** Trimestre à la fin duquel l'étape en cours se conclut, `null` une fois clos. */
	readonly dueTurn: Turn | null;
	readonly outcome: CaseOutcome | null;
	readonly closedTurn: Turn | null;
	/** Peine définitive, en cas de condamnation. */
	readonly sentence: Sentence | null;
}

/** Réévaluation des actifs patrimoniaux à la frontière (P3-02). */
export interface WealthRecord {
	/** Variation totale de la valeur des actifs, en centimes. */
	readonly valueChange: number;
	/** Exemplaires dont la valeur est tombée à zéro (faillite, sinistre). */
	readonly failed: readonly string[];
}

export type CaseEventKind =
	'revealed' | 'dismissed' | 'indicted' | 'appealed' | 'acquitted' | 'convicted';

/** Justice à la frontière du trimestre : étapes franchies et conséquences. */
export interface JusticeRecord {
	readonly cases: readonly { readonly caseId: string; readonly kind: CaseEventKind }[];
	readonly changes: readonly ResourceChange[];
	readonly gauges: readonly GaugeChange[];
	readonly politics: readonly PoliticalChange[];
}

/**
 * Article du fil de presse (P3-03) : un média, un sujet, une tonalité et un
 * titre du catalogue, avec ses effets sur les groupes de lecteurs.
 */
export interface Article {
	readonly mediaId: string;
	readonly topic: ArticleTopic;
	readonly tone: ArticleTone;
	readonly headlineId: string;
	/** Sujet : dossier (`case.N`), promesse (`pledge.N`), candidature (`campaign.N`), média, ou `null`. */
	readonly subjectId: string | null;
	/** Précision du sujet (`revealed`, `kept`, `won`…), `null` sinon. */
	readonly detail: string | null;
	/** Variations de soutien des groupes qui lisent le média. */
	readonly supports: readonly { readonly groupId: string; readonly delta: number }[];
	/** Exposition ajoutée par l'article. */
	readonly exposure: number;
}

/** Fil de presse à la frontière du trimestre (P3-03). */
export interface PressRecord {
	readonly articles: readonly Article[];
	/** Retour des relations vers leur référence. */
	readonly relations: readonly { readonly mediaId: string; readonly delta: number }[];
}

/** Échéances résolues à la fin du trimestre (étape 5 de l'ordre de tour). */
export interface DeadlinesRecord {
	/** Mandats arrivés à leur terme, puis scrutins tenus, dans l'ordre. */
	readonly mandates: readonly PoliticalChange[];
	readonly ballots: readonly {
		readonly ballotId: string;
		readonly electionId: string;
		readonly winnerPartyId: string;
		readonly governingBefore: string;
		readonly governingAfter: string;
	}[];
	/** Rencontres et rivalités avec les adversaires nommés. */
	readonly people: readonly PeopleChange[];
	/** Campagnes du joueur jugées à ces scrutins. */
	readonly campaigns: readonly {
		readonly campaignId: string;
		readonly opponentId: string | null;
		readonly status: Exclude<CampaignStatus, 'running'>;
		readonly playerPercent: number | null;
		readonly reason: string | null;
		/** Avance personnelle de la campagne et sort (P3-23), `null` sans avance. */
		readonly advance: { readonly cents: number; readonly repaid: boolean } | null;
	}[];
	/** Campagnes du joueur qualifiées pour un second tour qui attend sa décision (P3-29). */
	readonly runoffs: readonly string[];
	/** Demandes d'investiture tranchées à cette frontière (P3-30). */
	readonly investitures: readonly { readonly requestId: string; readonly granted: boolean }[];
}

export interface LeaderChange {
	readonly partyId: string;
	readonly previousLeaderId: string;
	readonly leaderId: string;
	readonly reason: 'retirement' | 'internal_vote' | 'death';
}

/** Évolution autonome du monde à la frontière du trimestre. */
export interface WorldRecord {
	readonly indicators: readonly { readonly indicator: IndicatorId; readonly delta: number }[];
	readonly parties: readonly { readonly partyId: string; readonly delta: number }[];
	readonly leaderChanges: readonly LeaderChange[];
	/** Vagues d'époque déclenchées à ce trimestre (B-23). */
	readonly waves: readonly string[];
	/** Secousses de ce trimestre (B-23) : parti frappé et voisins qui récupèrent ses électeurs. */
	readonly shocks: readonly {
		readonly shockId: string;
		readonly partyId: string;
		readonly beneficiaries: readonly string[];
	}[];
	/** Acte de grande crise ouvert à ce trimestre (B-25), sinon `null`. */
	readonly crisis: {
		readonly crisisId: string;
		readonly change: CrisisAct | 'end';
	} | null;
	/** Points de tendance reportés par la colère à ce trimestre (B-25), par parti. */
	readonly anger: readonly { readonly partyId: string; readonly delta: number }[];
	/** Présidentielle de ce trimestre (P3-35), sinon `null`. */
	readonly president: {
		readonly previousId: string;
		readonly presidentId: string;
		readonly partyId: string;
		readonly reelected: boolean;
	} | null;
}

export interface ResourceChange {
	readonly resource: ResourceId;
	/** Variation nette (coûts et effets), non nulle. */
	readonly delta: number;
}

export interface GaugeChange {
	readonly gauge: GaugeId;
	/** Variation réelle, après maintien dans les bornes, non nulle. */
	readonly delta: number;
}

/** Exemplaire possédé d'une amélioration (instance d'une définition du catalogue). */
export interface OwnedUpgrade {
	/** Identifiant d'instance stable, tiré du compteur `nextInstanceNumber`. */
	readonly instanceId: string;
	/** Identifiant de la définition, par exemple `organization.volunteer`. */
	readonly upgradeId: string;
	/** Trimestre d'achat ; l'exemplaire produit à partir du trimestre suivant. */
	readonly acquiredTurn: Turn;
	/** Valeur de marché d'un actif patrimonial, en centimes (P3-02) ; `null` pour les autres. */
	readonly valueCents: number | null;
}

/** Étape du plan exécutée pendant un trimestre, avec ses variations réelles. */
export interface StepRecord {
	readonly kind: 'action' | 'purchase';
	/** Identifiant de l'action ou de l'amélioration. */
	readonly id: string;
	/** Instance créée par un achat, `null` pour une action. */
	readonly instanceId: string | null;
	readonly changes: readonly ResourceChange[];
	/** Variations de santé et de stress dues à l'étape. */
	readonly gauges: readonly GaugeChange[];
	/** Cible choisie dans le plan (parti), sinon `null`. */
	readonly target: string | null;
	readonly politics: readonly PoliticalChange[];
	/** Budget politique payé sur l'argent personnel (B-09, D-04), 0 sinon. */
	readonly pocketCents: number;
	/** Fait de financement occulte inscrit par ce complément, sinon `null`. */
	readonly factId: string | null;
	/** Issue contrastée de l'activité (B-24) : coup de chance, raté, ou `null` (normale). */
	readonly outcome: 'lucky' | 'flop' | null;
}

/**
 * Production d'une définition d'amélioration au trimestre résolu : les
 * exemplaires sont regroupés pour garder le journal compact (ARCHITECTURE.md §15.3).
 */
export interface ProducerRecord {
	readonly upgradeId: string;
	/** Nombre d'exemplaires qui ont payé leurs charges et produit. */
	readonly active: number;
	/**
	 * Nombre d'exemplaires suspendus faute de trésorerie (ni charge prélevée ni
	 * production). Les charges étant payées dans l'ordre d'acquisition, ce sont
	 * les plus récents qui le sont.
	 */
	readonly suspended: number;
	/** Variation nette cumulée des exemplaires actifs. */
	readonly changes: readonly ResourceChange[];
}

export interface EconomyRecord {
	/**
	 * Train de vie du trimestre : dépense prélevée, ou impayée (repli sur un train
	 * de vie moins cher que l'argent personnel couvre, sinon le plus sobre).
	 */
	readonly lifestyle: {
		readonly lifestyleId: string;
		readonly costCents: number;
		readonly unpaid: boolean;
		/** Train de vie réellement vécu ce trimestre. */
		readonly livedId: string;
		/** Montant réellement prélevé, en centimes. */
		readonly paidCents: number;
	};
	readonly producers: readonly ProducerRecord[];
	/** Variation nette de l'économie (charges et production). */
	readonly changes: readonly ResourceChange[];
}

export type DeathCause = 'health_failure' | 'natural_causes';

/** Origine identifiable d'une variation de santé ou de stress (ARCHITECTURE.md §8.2). */
export type WellbeingSource =
	'workload' | 'rest' | 'comfort' | 'recovery' | 'high_stress' | 'calm' | 'ageing';

export interface WellbeingContribution {
	readonly source: WellbeingSource;
	readonly gauge: GaugeId;
	readonly delta: number;
}

/** Santé et stress à la frontière du trimestre. */
export interface WellbeingRecord {
	readonly contributions: readonly WellbeingContribution[];
	readonly deathCause: DeathCause | null;
}

/** Occurrence d'un événement, avec ses acteurs figés à la création. */
export interface EventInstance {
	/** Identifiant d'instance, tiré du compteur `nextInstanceNumber` (`event.N`). */
	readonly instanceId: string;
	readonly eventId: string;
	/** Trimestre de création. */
	readonly turn: Turn;
	/** Acteurs par rôle : identifiants de la distribution. */
	readonly actors: Readonly<Record<string, string>>;
}

/** Suite différée en attente de son trimestre. */
export interface ScheduledEvent {
	readonly eventId: string;
	readonly dueTurn: Turn;
	/** Instance dont un choix a programmé la suite. */
	readonly sourceInstanceId: string;
	/** Acteurs transmis, réutilisés pour les rôles de même nom. */
	readonly actors: Readonly<Record<string, string>>;
}

export interface EventOccurrence {
	readonly count: number;
	readonly lastTurn: Turn;
}

export interface EventsState {
	/** Événements bloquants en attente de choix, dans l'ordre de présentation. */
	readonly pending: readonly EventInstance[];
	/** Suites différées, dans l'ordre de programmation. */
	readonly scheduled: readonly ScheduledEvent[];
	/** Occurrences créées par définition : unicité et délai de réapparition. */
	readonly occurrences: Readonly<Record<string, EventOccurrence>>;
}

/** Devenir d'un événement à la frontière du trimestre. */
export interface EventRecord {
	readonly eventId: string;
	/** `null` pour une suite annulée avant création. */
	readonly instanceId: string | null;
	/** `queued` : bloquant en attente ; `applied` : informatif appliqué ; `cancelled` : suite devenue impossible. */
	readonly outcome: 'queued' | 'applied' | 'cancelled';
	readonly actors: Readonly<Record<string, string>>;
	readonly changes: readonly ResourceChange[];
	readonly gauges: readonly GaugeChange[];
	readonly politics: readonly PoliticalChange[];
	readonly people: readonly PeopleChange[];
	/** Motif d'annulation, en français. */
	readonly reason: string | null;
}

export interface HistoryEntry {
	readonly type: 'turn.resolved';
	/** Trimestre résolu (T), le journal étant produit au passage vers T+1. */
	readonly turn: Turn;
	/** Étapes du plan (actions et achats), dans l'ordre d'exécution. */
	readonly steps: readonly StepRecord[];
	/** Charges et production des améliorations actives au trimestre T. */
	readonly economy: EconomyRecord;
	/** Revenus et stress des mandats exercés au trimestre T. */
	readonly mandates: { readonly changes: readonly ResourceChange[]; readonly stress: number };
	/** Entourage : salaires et missions du trimestre T, départs et présélections à la frontière. */
	readonly staff: StaffRecord | null;
	/** Famille à la frontière : héritage, dépenses, disponibilité, `null` après un décès. */
	readonly family: FamilyRecord | null;
	/** Charge de travail, récupération, vieillissement et éventuel décès. */
	readonly wellbeing: WellbeingRecord;
	/** Vieillissement, départs et successions, `null` si la carrière s'est terminée avant. */
	readonly characters: CharactersRecord | null;
	/** Évolution autonome du monde, `null` si la carrière s'est terminée avant. */
	readonly world: WorldRecord | null;
	/** Retour des soutiens vers leur référence, `null` si la carrière s'est terminée avant. */
	readonly supports: readonly { readonly groupId: string; readonly delta: number }[] | null;
	/** Échéances (fins de mandat, scrutins), `null` si la carrière s'est terminée avant. */
	readonly deadlines: DeadlinesRecord | null;
	/** Retour de l'exposition vers sa référence, `null` si la carrière s'est terminée avant. */
	readonly exposure: number | null;
	/** Dossiers judiciaires, `null` si la carrière s'est terminée avant. */
	readonly justice: JusticeRecord | null;
	/** Réévaluation des actifs, `null` si la carrière s'est terminée avant. */
	readonly wealth: WealthRecord | null;
	/** Promesses (réalisation, issues, rappels), `null` si la carrière s'est terminée avant. */
	readonly promises: PromisesRecord | null;
	/** Fil de presse du trimestre, `null` si la carrière s'est terminée avant. */
	readonly press: PressRecord | null;
	/** Réformes institutionnelles, `null` si la carrière s'est terminée avant. */
	readonly institutions: InstitutionsRecord | null;
	/** Base militante (arrivées, départs, cotisations), `null` si la carrière s'est terminée avant. */
	readonly activists: ActivistsRecord | null;
	/** Financement politique du trimestre (B-09). */
	readonly finance: FinanceRecord;
	/** Salaire de l'emploi exercé pendant T (B-10), `null` sans emploi. */
	readonly employment: EmploymentRecord | null;
	/** Rivaux à la frontière (B-33) : révélations, scrutins, sorties, manœuvres ; `null` après une fin. */
	readonly rivals?: readonly RivalChange[] | null | undefined;
	/** Événements créés (ou suites annulées) au passage à T+1. */
	readonly events: readonly EventRecord[];
	/** Situation à l'issue du trimestre, pour les tendances du tableau de bord (P3-08). */
	readonly snapshot: QuarterSnapshot;
	/** Soutien de chaque groupe à l'issue du trimestre : ligne « Soutiens » de la note (playtest 0.3.0). */
	readonly supportSnapshot: Readonly<Record<string, number>>;
}

/** Salaire d'un trimestre travaillé (B-10) et fait d'emploi fictif éventuel. */
export interface EmploymentRecord {
	readonly jobId: string;
	readonly schedule: JobSchedule;
	readonly salaryCents: number;
	/** Fait d'emploi fictif inscrit ce trimestre (emploi de complaisance), sinon `null`. */
	readonly factId: string | null;
}

/** Ressources et jauges principales à la fin d'un trimestre (P3-08). */
export interface QuarterSnapshot extends Resources {
	readonly popularity: number;
	readonly health: number;
	readonly stress: number;
	readonly exposure: number;
	/** Base militante (P3-19). */
	readonly activists: number;
}

/** Évolution de la base militante à la frontière (P3-19). */
export interface ActivistsRecord {
	/** Sympathisants qui s'engagent (notoriété × soutien militant, dans la capacité d'accueil). */
	readonly arrivals: number;
	/** Recrues après un scrutin disputé. */
	readonly recruits: number;
	/** Départs (usure, mécontentement, manque de place). */
	readonly departures: number;
	/** Effectif après la frontière. */
	readonly total: number;
	readonly capacity: number;
	/** Palier avant et après (identifiants du catalogue). */
	readonly tierBefore: string;
	readonly tierAfter: string;
	/** Cotisations reçues et frais logistiques payés (budget politique), en centimes. */
	readonly duesCents: number;
	readonly upkeepCents: number;
}

/** Choix appliqué pour un événement bloquant, exactement une fois. */
export interface ChoiceRecord {
	readonly type: 'event.resolved';
	/** Trimestre pendant lequel le choix a été fait. */
	readonly turn: Turn;
	readonly instanceId: string;
	readonly eventId: string;
	readonly choiceId: string;
	readonly changes: readonly ResourceChange[];
	readonly gauges: readonly GaugeChange[];
	readonly politics: readonly PoliticalChange[];
	readonly people: readonly PeopleChange[];
	readonly scheduled: ScheduledEvent | null;
	/** Événements en attente annulés parce que devenus impossibles. */
	readonly cancelled: readonly { readonly instanceId: string; readonly reason: string }[];
	readonly deathCause: DeathCause | null;
}

export type JournalEntry = HistoryEntry | ChoiceRecord;

export type EndState =
	| {
			/** Trimestre au cours duquel la carrière s'est terminée. */
			readonly turn: Turn;
			readonly reason: 'death';
			readonly cause: DeathCause;
	  }
	/** Condamnation définitive à de la prison ferme (P3-01). */
	| { readonly turn: Turn; readonly reason: 'prison'; readonly caseId: string }
	/** Retraite choisie (P3-37) : le joueur quitte la vie politique. */
	| { readonly turn: Turn; readonly reason: 'retirement' };

export interface GameState {
	readonly schemaVersion: typeof STATE_SCHEMA_VERSION;
	readonly turn: Turn;
	readonly rng: RngState;
	readonly phase: GamePhase;
	readonly player: PlayerState;
	/** Influence, budget politique et liquidités personnelles, jamais fusionnés. */
	readonly resources: Resources;
	/** Améliorations possédées, dans l'ordre d'acquisition. */
	readonly upgrades: readonly OwnedUpgrade[];
	/** Prochain numéro d'instance (identifiants déterministes, jamais réutilisés). */
	readonly nextInstanceNumber: number;
	readonly events: EventsState;
	readonly world: WorldState;
	/** Personnages nommés, par identifiant (jamais supprimés). */
	readonly characters: Readonly<Record<string, Character>>;
	/** Relations des personnages rencontrés envers le joueur. */
	readonly relationships: Readonly<Record<string, Relationship>>;
	/** Mandats du joueur, en cours et passés, dans l'ordre d'attribution. */
	readonly mandates: readonly MandateInstance[];
	/** Calendrier électoral : échéances tenues, annulées et à venir, dans l'ordre de création. */
	readonly ballots: readonly Ballot[];
	/** Candidatures du joueur, en cours et passées, dans l'ordre de déclaration. */
	readonly campaigns: readonly Campaign[];
	/** Demandes d'investiture nationale, dans l'ordre (P3-30). */
	readonly investitures: readonly InvestitureRequest[];
	/** Proposition d'entrée au gouvernement en attente de réponse (P3-35), sinon `null`. */
	readonly appointment: AppointmentOffer | null;
	readonly institutions: InstitutionsState;
	/** Entourage : collaborateurs en poste et partis, dans l'ordre d'embauche. */
	readonly staff: readonly StaffMember[];
	/** Présélections ouvertes, par poste vacant. */
	readonly shortlists: Readonly<Record<string, readonly ShortlistEntry[]>>;
	/** Recherches de candidats en cours, une par poste au plus (P3-21). */
	readonly searches: readonly RecruitmentSearch[];
	/** Registre des faits, dans l'ordre d'inscription (P3-01). */
	readonly facts: readonly Fact[];
	/** Dossiers judiciaires, dans l'ordre d'ouverture (P3-01). */
	readonly cases: readonly LegalCase[];
	/** Registre des promesses, dans l'ordre d'annonce (P3-04). */
	readonly promises: readonly PromiseRecord[];
	/** Financement politique : prêts et rallonges (B-09). */
	readonly finance: FinanceState;
	/** Journal : trimestres résolus et choix, dans l'ordre chronologique. */
	readonly history: readonly JournalEntry[];
	readonly end: EndState | null;
	/**
	 * Journal de rejeu (B-27) : configuration de départ et commandes réussies, dans
	 * l'ordre. `createGame(config)` puis ces commandes redonnent exactement cet état
	 * (même version des règles et du catalogue) ; le classement en ligne rejoue ainsi
	 * une partie pour en calculer lui-même le score.
	 */
	readonly replay: ReplayLog;
}

/** Configuration et commandes d'une partie, de quoi la rejouer à l'identique (B-27). */
export interface ReplayLog {
	readonly config: NewGameConfig;
	readonly commands: readonly GameCommand[];
}

export interface NewGameConfig {
	/**
	 * Seed explicite. Le navigateur la tire de `crypto.getRandomValues` à sa
	 * frontière ; les tests et le simulateur la fournissent.
	 */
	readonly seed: string;
	/** Origine et engagement choisies (P2-08) ; à défaut, le profil par défaut du catalogue. */
	readonly origin?: string;
	readonly engagement?: string;
	/** Région d'origine (P3-16) ; à défaut, celle du profil par défaut. */
	readonly region?: string;
	/** Ambition de départ (P3-38), facultative. */
	readonly ambition?: string;
	/** Prénom, nom et accord (B-07) ; ce qui manque est tiré depuis la seed. */
	readonly identity?: IdentityRequest;
	/**
	 * Situation professionnelle de départ (B-22) : mi-temps ou plein temps sur le
	 * poste tiré par `startingJobOffer` ; absente, le personnage est sans emploi.
	 */
	readonly startingJob?: 'half' | 'full';
}

/**
 * Nouvelle partie. Avec `startingJob`, le poste tiré par `startingJobOffer`
 * est exercé dès le premier trimestre, sans préavis (B-22).
 */
export function createGame(config: NewGameConfig, content: Content): GameState {
	const base = createBaseGame(config, content);
	if (!config.startingJob) return base;
	const jobId = drawStartingJob(config.seed, base, content);
	if (!jobId) return base;
	return {
		...base,
		player: {
			...base.player,
			jobs: [
				{
					jobId,
					schedule: config.startingJob,
					startTurn: START_TURN,
					endTurn: null,
					endReason: null
				}
			]
		}
	};
}

/** Copie de la configuration, champs absents omis (état sérialisable et comparable). */
function replayConfig(config: NewGameConfig): NewGameConfig {
	const identity = config.identity
		? {
				...(config.identity.firstName !== undefined
					? { firstName: config.identity.firstName }
					: {}),
				...(config.identity.lastName !== undefined ? { lastName: config.identity.lastName } : {}),
				...(config.identity.gender !== undefined ? { gender: config.identity.gender } : {})
			}
		: undefined;
	return {
		seed: config.seed,
		...(config.origin !== undefined ? { origin: config.origin } : {}),
		...(config.engagement !== undefined ? { engagement: config.engagement } : {}),
		...(config.region !== undefined ? { region: config.region } : {}),
		...(config.ambition !== undefined ? { ambition: config.ambition } : {}),
		...(identity ? { identity } : {}),
		...(config.startingJob !== undefined ? { startingJob: config.startingJob } : {})
	};
}

/**
 * Poste proposé à la création (B-22) : tiré sur un PRNG dérivé de la seed
 * (`seed#emploi`) parmi les offres faites au personnage de départ (origine,
 * terrain d’engagement), emplois de complaisance exclus. Le même tirage sert à
 * l'affichage et au lancement ; il ne décale aucun autre tirage.
 */
export function startingJobOffer(config: NewGameConfig, content: Content): string | null {
	return drawStartingJob(config.seed, createBaseGame(config, content), content);
}

function drawStartingJob(seed: string, state: GameState, content: Content): string | null {
	const offers = content.jobIds.filter((id) => {
		const job = content.jobs[id]!;
		return !job.sinecure && jobOffered(job, state);
	});
	if (offers.length === 0) return null;
	const draw = nextInt(createRng(`${seed}#emploi`), 0, offers.length - 1);
	return offers[draw.value]!;
}

function createBaseGame(config: NewGameConfig, content: Content): GameState {
	const originId = config.origin ?? content.defaultProfile.origin;
	const engagementId = config.engagement ?? content.defaultProfile.engagement;
	const regionId = config.region ?? content.defaultProfile.region;
	const origin = content.origins[originId];
	const engagement = content.engagements[engagementId];
	if (!origin) throw new Error(`Origine inconnue : ${originId}`);
	if (!engagement) throw new Error(`Terrain d’engagement inconnu : ${engagementId}`);
	// Territoire tiré sur un PRNG dérivé : aucun autre tirage n'en est décalé.
	const territory = createTerritory(config.seed, regionId, content);

	// Paysage initial fixe ; seuls les dirigeants sont tirés (GDD §8.1).
	const created = createWorld(createRng(config.seed), START_TURN, content);
	const cast = createCast(created.characters, created.rng, START_TURN, content);
	// Commune (B-32) : couleur et maire sortant, sur un PRNG dérivé de la seed.
	const commune = createCommune(
		config.seed,
		territory,
		created.world,
		cast.characters,
		START_TURN,
		content
	);
	// Parlement (B-37) : majorité de départ, premier texte à venir.
	const parliament = startingParliament(START_TURN, content);
	const world = {
		...created,
		world: {
			...(commune ? { ...created.world, commune: commune.commune } : created.world),
			...(parliament ? { parliament } : {})
		}
	};
	const castCharacters = commune?.characters ?? cast.characters;

	// Profil : effets de l'origine puis de le terrain d’engagement, dans cet ordre.
	let player: PlayerState = {
		identity: resolveIdentity(config.seed, config.identity, content),
		birthTurn: START_TURN - STARTING_AGE * TURNS_PER_YEAR,
		health: content.balance.wellbeing.startingHealth,
		stress: content.balance.wellbeing.startingStress,
		exposure: content.justice.baseExposure,
		activists: content.balance.activists.start,
		defense: 0,
		ineligibleUntil: null,
		// Train de vie naturel de l'origine (B-13).
		lifestyle: origin.lasting.naturalLifestyle,
		partyCareer: null,
		ambition:
			config.ambition && content.ambitions[config.ambition]
				? { ambitionId: config.ambition, achievedTurn: null, betrayedTurn: null }
				: null,
		partyId: null,
		affiliations: [],
		supports: startingSupports(content),
		popularity: computePopularity(startingSupports(content), content),
		origin: originId,
		engagement: engagementId,
		territory,
		family: EMPTY_FAMILY,
		jobs: [],
		moves: []
	};
	const resources: Record<ResourceId, number> = { ...content.balance.startingResources };
	for (const effect of [
		...origin.effects,
		...engagement.effects,
		...territoryEffects(territory, originId, content)
	]) {
		if (effect.op === 'addResource') {
			resources[effect.resource] = Math.max(0, resources[effect.resource] + effect.value);
		} else if (effect.op === 'addStat') {
			const key = gaugeKey(effect.stat);
			// Santé et stress d'au moins 1 au départ (règle de l'alpha) ; autres jauges dès 0.
			const floor = key === 'health' || key === 'stress' ? 1 : 0;
			player = {
				...player,
				[key]: Math.min(GAUGE_MAX, Math.max(floor, player[key] + effect.value))
			};
		} else if (effect.op === 'addSupport') {
			player = applyPoliticalEffect(effect, player, world.world, START_TURN, null, content).player;
		}
	}

	// Famille d'origine : parents et fratrie générés.
	const family = createFamily(
		originId,
		{ player, characters: castCharacters, relationships: {} },
		START_TURN,
		cast.rng,
		content
	);
	const assets = startingAssets(originId, 1, START_TURN, content);
	// Campagnes déjà ouvertes au départ (B-32) : grands partis figés, maire qui raccroche ou non.
	const opened = openCampaignsAt(
		createCalendar(START_TURN, content),
		world.world,
		family.parts.characters,
		START_TURN,
		config.seed,
		content
	);
	// Rivaux (B-33) : le maire sortant est le rival local, visible d'emblée.
	const rivals = initialRivals(
		opened.world,
		family.parts.characters,
		family.parts.relationships,
		config.seed,
		START_TURN,
		content
	);
	return {
		schemaVersion: STATE_SCHEMA_VERSION,
		turn: START_TURN,
		rng: family.rng,
		phase: 'planning',
		player: family.parts.player,
		resources,
		// Biens de départ de l'origine (B-13), qui produisent dès le premier trimestre.
		upgrades: assets,
		nextInstanceNumber: assets.length + 1,
		events: { pending: [], scheduled: [], occurrences: {} },
		world: rivals.world,
		characters: family.parts.characters,
		relationships: rivals.relationships,
		mandates: [],
		ballots: opened.ballots,
		campaigns: [],
		investitures: [],
		appointment: null,
		staff: [],
		shortlists: {},
		searches: [],
		institutions: {
			incompatibilities: content.institutions.incompatibilities.map(
				([left, right]) => [left, right] as const
			),
			maxMandates: content.institutions.maxMandates,
			prerequisites: Object.fromEntries(
				content.mandateIds.flatMap((id) => {
					const requires = content.mandates[id]?.requires ?? [];
					return requires.length > 0 ? [[id, [...requires]]] : [];
				})
			),
			parameters: startingParameters(content),
			reforms: []
		},
		facts: [],
		cases: [],
		promises: [],
		finance: { loans: [], nextLoanNumber: 1, lastTopUpTurn: null },
		history: [],
		replay: { config: replayConfig(config), commands: [] },
		end: null
	};
}
