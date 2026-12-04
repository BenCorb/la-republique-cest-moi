import type {
	ActionDefinition,
	ActionFamilyDefinition,
	Content,
	Effect,
	Gender
} from '../content/types.ts';
import { RESOURCE_IDS } from '../content/types.ts';
import type { EffectRange, GameState, PlanStep } from '../engine/index.ts';
import {
	agreeDeep,
	fullName,
	accelerationAlerts,
	activistTier,
	agendaDraw,
	agendaThemeOf,
	ageAt,
	describePendingEvent,
	effectRange,
	effectiveContent,
	eraReached,
	familyFormats,
	familySpentThisYear,
	fieldworkEffects,
	forecastAction,
	forecastRange,
	forecastReaders,
	hasOriginBonus,
	hasOutcomes,
	negotiates,
	leverContext,
	leveredAction,
	originAction,
	originReading,
	formatTurn,
	isProcedure,
	pinnableAction,
	previewPlan
} from '../engine/index.ts';
import type { GaugeDescription } from './format.ts';
import {
	RESOURCE_NAMES,
	describeHealth,
	describeStress,
	formatMoney,
	formatRange,
	formatResource,
	formatResourceShort
} from './format.ts';
import type {
	ActionFormatView,
	ActionGroupView,
	AgendaView,
	CatalogItemView,
	PlanStepView,
	PlanView,
	UpgradeView
} from './view/agenda.ts';
import {
	addability,
	agendaTargets,
	buildAgenda,
	groupActions,
	mandateGroup
} from './view/agenda.ts';
import type { CareerView } from './view/career.ts';
import { placementOffer } from './view/candidacy.ts';
import { ballotReportView, buildCareer } from './view/career.ts';
import type { FirstStepsView, TerritoryView } from './view/creation.ts';
import { buildCommune, type CommuneView } from './view/commune.ts';
import { buildRelocation, type RelocationView } from './view/relocation.ts';
import { buildParliament, type ParliamentView } from './view/parliament.ts';
import { buildFirstSteps, buildTerritory, originBonusText } from './view/creation.ts';
import { colistierNote, leverNote, listOutcomeNote, outcomeNote } from './view/levers.ts';
import {
	forecastChip,
	forecastNote,
	lastTime,
	unreadResources,
	unreadTotalChip,
	unreadTotalText
} from './view/forecast.ts';
import type { ArenaView, BadgedTab, FixedLineView, SectionId, TabBadgeView } from './view/shell.ts';
export type {
	ArenaSummaries,
	ArenaView,
	BadgedTab,
	FixedLineView,
	SectionId,
	TabBadgeView
} from './view/shell.ts';
export type { ArenaId, ElectoralArena } from './view/shared.ts';
export type { Gender } from '../content/types.ts';
export type { PlayerIdentity } from '../engine/index.ts';
export { agree, validateSeed } from '../engine/index.ts';
import {
	buildFixedLines,
	buildSectionSummaries,
	buildArenas,
	buildTabBadges,
	fixedBalance
} from './view/shell.ts';
import type { TrendView } from './view/dashboard.ts';
import { buildTrends } from './view/dashboard.ts';
import type { EntourageView } from './view/entourage.ts';
import { buildEntourage } from './view/entourage.ts';
import type { DecisionView } from './view/events.ts';
import { buildMergeChoice, mergeChoiceId } from './view/merges.ts';
import { buildAdvice, touchedBy } from './view/events.ts';
import type { JournalTurnView, PlanAdjustment } from './view/journal.ts';
import { buildJournal, targetLabel } from './view/journal.ts';
import type { JusticeView } from './view/justice.ts';
import { buildJustice } from './view/justice.ts';
import type { SummaryView } from './view/legacy.ts';
import { ambitionText, buildSummary } from './view/legacy.ts';
import type { PressItemView } from './view/media.ts';
import { buildMedia, buildNews, buildPress } from './view/media.ts';
import type { OutcomeView, QuarterNoteView } from './view/note.ts';
import { buildOutcome, buildQuarterNote } from './view/note.ts';
import type { ActivistsView, OrganisationGroupView, ProducerView } from './view/organisation.ts';
import { buildActivists, buildOrganisation } from './view/organisation.ts';
import type { PersonView } from './view/people.ts';
import { buildPeople } from './view/people.ts';
import type { RivalsView } from './view/rivals.ts';
import { buildRivals } from './view/rivals.ts';
import type { Alert, ChipView, ResourceView } from './view/shared.ts';
import {
	ACTION_FORMAT_LABELS,
	FAMILY_LABELS,
	amountChips,
	amounts,
	describeEffect,
	describeFamily,
	effectChip,
	electionName,
	textChip,
	upgradeLabel
} from './view/shared.ts';
import type { SupportsView } from './view/supports.ts';
import { buildSupports } from './view/supports.ts';
import type { WealthView } from './view/wealth.ts';
import { buildWealth } from './view/wealth.ts';
import type { EmploymentView } from './view/employment.ts';
import { buildEmployment } from './view/employment.ts';
import type { WorldView } from './view/world.ts';
import { buildWorld } from './view/world.ts';

export type {
	ActionFormatView,
	ActionGroupView,
	AgendaCardView,
	AgendaTargetView,
	AgendaThemeView,
	AgendaView,
	CatalogItemView,
	PlanStepView,
	PlanView,
	UpgradeView
} from './view/agenda.ts';
export type {
	AdvanceOfferView,
	BallotReportRowView,
	BallotReportView,
	BallotView,
	CampaignView,
	CareerView,
	MandateView,
	PartyCareerView
} from './view/career.ts';
export { ballotReportView } from './view/career.ts';
export type { CandidacyTicketView, PlacementOfferView, TicketStatus } from './view/candidacy.ts';
export type { CommuneForceView, CommunePartyView, CommuneView } from './view/commune.ts';
export type { RelocationOfferView, RelocationView } from './view/relocation.ts';
export type {
	BillView,
	CensureView,
	MatignonView,
	ParliamentTone,
	ParliamentView,
	ParliamentVoteView
} from './view/parliament.ts';
export type {
	CareerChoices,
	FirstStepView,
	FirstStepsView,
	ProfileOptionView,
	RegionOptionView,
	StartingJobView,
	StartingScheduleView,
	TerritoryView
} from './view/creation.ts';
export { buildTerritory, creationOptions, engagementOf, startingJobView } from './view/creation.ts';
export type { TrendView } from './view/dashboard.ts';
export type {
	CandidateView,
	EntourageView,
	HireOfferView,
	PostSearchView,
	PostView,
	SearchOptionView,
	StaffPersonView
} from './view/entourage.ts';
export type { AdviceView, ChoiceView, DecisionView, TouchedView } from './view/events.ts';
export type { MergeChoiceView, MergeFactorView, MergePartnerView } from './view/merges.ts';
export type { JournalLine, JournalTurnView, PlanAdjustment } from './view/journal.ts';
export type { CaseView, FactView, JusticeView } from './view/justice.ts';
export type { LogbookEntry, SummaryView } from './view/legacy.ts';
export type { MediaActionView, MediaOutletView, MediaView, PressItemView } from './view/media.ts';
export type {
	NoteChartView,
	NoteHighlightView,
	NoteMilestoneView,
	NoteVariationView,
	OutcomeView,
	PlayedCardView,
	QuarterNoteView
} from './view/note.ts';
export type {
	ActivistLeverView,
	ActivistsView,
	OrganisationGroupView,
	ProducerView
} from './view/organisation.ts';
export type { PersonView } from './view/people.ts';
export type {
	FormerRivalView,
	RivalActionView,
	RivalCardView,
	RivalSlotView,
	RivalsView
} from './view/rivals.ts';
export type {
	PledgeView,
	PromiseCampaignView,
	PromiseOfferView,
	PromisesView
} from './view/promises.ts';
export type { Alert, ChipSense, ChipView, ResourceView } from './view/shared.ts';
export {
	ACTION_FORMAT_LABELS,
	PARTY_POSTURE_LABELS,
	PARTY_RANK_LABELS,
	PROMISE_STATUS_LABELS,
	articleTitle,
	mediaRelationLabel,
	ofWord
} from './view/shared.ts';
export type { SupportGroupView, SupportsView } from './view/supports.ts';
export type { AssetView, WealthView } from './view/wealth.ts';
export type {
	CurrentJobView,
	EmploymentStepView,
	EmploymentView,
	JobOfferView,
	JobOptionView
} from './view/employment.ts';
export type {
	IndicatorView,
	InstitutionParameterView,
	InstitutionsView,
	PartyView,
	PollCurveView,
	ReformOptionView,
	WorldView
} from './view/world.ts';

export interface PlayerView {
	/** Revenus et charges certains du trimestre, hors actions (« Fixe ce trimestre », D-02). */
	readonly fixed: readonly FixedLineView[];
	/** Solde par ressource du « Fixe ce trimestre » (B-21). */
	readonly fixedBalance: readonly ChipView[];
	/** Ligne de résumé de chaque section des onglets (D-02). */
	readonly sections: Readonly<Record<SectionId, string>>;
	/** Pastilles d'alerte des onglets fixes (B-19), `null` quand rien ne presse. */
	readonly tabBadges: Readonly<Record<BadgedTab, TabBadgeView | null>>;
	/** Onglets d'arène ouverts, dans l'ordre de la navigation (chantier B-30). */
	readonly arenas: readonly ArenaView[];
	/** Tendances des derniers trimestres (P3-08), vides en début de carrière. */
	readonly trends: readonly TrendView[];
	/** Résultat du dernier choix d'événement (P3-14), `null` avant le premier. */
	readonly lastOutcome: OutcomeView | null;
	/** Note de cabinet du dernier trimestre résolu (P3-14), `null` avant le premier. */
	readonly quarterNote: QuarterNoteView | null;
	readonly territory: TerritoryView;
	/** Ma commune (B-32) : couleur, maire sortant, rapport de forces ; `null` sans commune. */
	readonly commune: CommuneView | null;
	/** Déménagement (B-35) : villes proposées, ancienne ville et dauphin. */
	readonly relocation: RelocationView | null;
	/** Parlement et Matignon (B-37) : majorité, texte, censure, scrutins, passages à Matignon. */
	readonly parliament: ParliamentView | null;
	readonly dateLabel: string;
	readonly age: number;
	readonly phase: GameState['phase'];
	readonly resources: readonly ResourceView[];
	readonly health: GaugeDescription;
	readonly stress: GaugeDescription;
	/** Exposition médiatique, risque judiciaire et registre des faits (P3-01). */
	readonly justice: JusticeView;
	readonly plan: PlanView;
	/** Activités de l'agenda (sans cible, hors démarches). */
	readonly actions: readonly CatalogItemView[];
	/** Actions de l'agenda regroupées par catégorie du catalogue ; groupes vides omis. */
	readonly actionGroups: readonly ActionGroupView[];
	/**
	 * Agenda en cartes (B-11, D-02) : sept thèmes au plus, cinq cartes par thème
	 * (classiques, contexte, rotation seedée), emplacements libres ; thème vide omis.
	 */
	readonly agenda: AgendaView;
	/**
	 * Démarches sans cible (B-05, D-02 : motions, dons, train de vie, démission de
	 * Matignon), par thème du catalogue, signées depuis leur fiche ; hors retraite.
	 */
	readonly procedureGroups: readonly ActionGroupView[];
	readonly upgrades: readonly UpgradeView[];
	/** Patrimoine personnel (P3-02). */
	readonly wealth: WealthView;
	/** Emploi (B-10) : emploi en cours, démission, offres selon le parcours. */
	readonly employment: EmploymentView;
	readonly producers: readonly ProducerView[];
	readonly organisation: readonly OrganisationGroupView[];
	/** Base militante (P3-19). */
	readonly activists: ActivistsView;
	readonly decision: DecisionView | null;
	readonly journal: readonly JournalTurnView[];
	/** Fil de presse : articles des derniers trimestres, du plus récent au plus ancien. */
	readonly press: readonly PressItemView[];
	/** Écran Actualités (P3-08) : articles regroupés par trimestre, du plus récent au plus ancien. */
	readonly news: readonly {
		readonly key: string;
		readonly label: string;
		readonly items: readonly PressItemView[];
	}[];
	readonly alerts: readonly Alert[];
	readonly summary: SummaryView | null;
	readonly world: WorldView;
	/** Personnages rencontrés : actifs d'abord, puis par date de rencontre. */
	readonly people: readonly PersonView[];
	/** Rivaux incarnés (B-33) : un emplacement par arène, puis les anciens rivaux. */
	readonly rivals: RivalsView;
	/** Premiers pas guidés (P3-40), sans aucun effet de jeu. */
	readonly firstSteps: FirstStepsView;
	/** Profil du personnage : origine, engagement et situation familiale. */
	readonly profile: {
		/** Prénom et nom du joueur (B-07). */
		readonly name: string;
		readonly gender: Gender;
		readonly origin: string;
		readonly engagement: string;
		readonly family: string;
		/** Ambition de départ et son état (P3-38), sinon `null`. */
		readonly ambition: string | null;
	};
	readonly career: CareerView;
	readonly supports: SupportsView;
	readonly entourage: EntourageView;
}

/** Action de retraite du catalogue (P3-37) : celle dont un effet clôt la carrière. */
function isRetirement(id: string, content: Content): boolean {
	return content.actions[id]?.effects.some((effect) => effect.op === 'retire') === true;
}

/** Bouton « Se retirer de la vie politique » (D-08) : action, annonce, possibilité. */
function retirementView(
	state: GameState,
	plan: readonly PlanStep[],
	content: Content
): PlanView['retirement'] {
	const actionId = content.actionIds.find((id) => isRetirement(id, content));
	if (!actionId) return null;
	const index = plan.findIndex((step) => step.kind === 'action' && step.id === actionId);
	if (index >= 0) return { actionId, planIndex: index, addable: false, reason: null };
	const { addable, reason } = addability(state, plan, { kind: 'action', id: actionId }, content);
	return { actionId, planIndex: null, addable, reason };
}

export function projectView(
	state: GameState,
	plan: readonly PlanStep[],
	catalog: Content,
	adjustments: readonly PlanAdjustment[] = []
): PlayerView {
	// Règles en vigueur (P3-05) : sondages, presse et justice affichés selon les institutions.
	const content = effectiveContent(catalog, state.institutions.parameters);
	const preview = previewPlan(state, { steps: plan }, content);
	const steps: PlanStepView[] = preview.steps.map((step) => {
		const upgrade = step.kind === 'purchase' && step.id ? content.upgrades[step.id] : undefined;
		const target = step.target ? ` : ${targetLabel(step.target, state, content)}` : '';
		return {
			index: step.index,
			kind: step.kind ?? 'action',
			label: `${step.label ?? step.id ?? 'Étape inconnue'}${step.label ? target : ''}`,
			timeCost: step.timeCost,
			details: [
				...amounts(step.costs, -1),
				...step.effects.map((range, position) => {
					const forecast = step.forecasts[position] ?? null;
					if (forecast) return forecastChip(range, forecast, content).text;
					return describeEffect(
						range.kind === 'affiliation' && range.party === 'target'
							? { ...range, party: step.target }
							: range,
						content
					);
				})
			],
			chips: [
				...amountChips(step.costs, -1),
				// Fourchettes (B-12) : chiffrées si un titulaire les lit, sinon la direction seule.
				...step.effects.map((range, position) =>
					forecastChip(
						range.kind === 'affiliation' && range.party === 'target'
							? { ...range, party: step.target }
							: range,
						step.forecasts[position] ?? null,
						content
					)
				)
			],
			issues: step.issues.map((issue) => issue.message),
			note:
				step.pocketCents > 0
					? `${formatMoney(step.pocketCents)} payés de votre poche, hors des règles du financement politique.`
					: upgrade
						? 'Actif à partir du trimestre prochain.'
						: null,
			pinned: (() => {
				const source = plan[step.index];
				return source?.kind === 'action' && source.pinned === true;
			})(),
			procedure: (() => {
				const source = plan[step.index];
				return source !== undefined && isProcedure(source, content);
			})(),
			...(() => {
				const definition =
					(step.kind ?? 'action') === 'action' && step.id ? content.actions[step.id] : undefined;
				const source = plan[step.index];
				return {
					category: definition?.category ?? null,
					theme: agendaThemeOf(definition, content),
					pinnable:
						source?.kind === 'action' &&
						!isProcedure(source, content) &&
						pinnableAction(definition),
					contextual: definition?.card === 'context',
					icon: definition?.icon ?? null,
					group: mandateGroup(definition?.requires, content)?.label ?? null
				};
			})()
		};
	});

	// Prévision par l'entourage (B-12) : titulaires en poste au début du trimestre.
	const readers = forecastReaders(state.staff, state.characters, content);
	// Origine (B-13) : lecture d'une grandeur sans collaborateur et bonus d'un thème.
	const reading = originReading(state.player.origin, content);
	// Leviers de progression (B-24) : gains et pertes déjà multipliés sur les cartes.
	const levers = leverContext(state, content);
	const lived = (action: ActionDefinition): ActionDefinition =>
		leveredAction(originAction(action, state.player.origin, content), levers, content);
	/**
	 * Pastilles d'effet d'une action. Le bonus de terrain du palier militant (P3-19)
	 * s'additionne à la pastille de la même ressource (une seule pastille par
	 * grandeur) ; un bonus sans pastille correspondante garde la sienne.
	 */
	const effectChipsOf = (catalogAction: ActionDefinition, bonus: readonly Effect[] = []) => {
		const action = lived(catalogAction);
		const forecasts = forecastAction(action, readers, content, reading);
		const pending = [...bonus];
		const chips = action.effects.map((effect, position) => {
			const forecast = forecasts[position] ?? null;
			const range = forecast ? forecastRange(effect, forecast) : effectRange(effect);
			const index =
				range.kind === 'resource'
					? pending.findIndex(
							(extra) => extra.op === 'addResource' && extra.resource === range.resource
						)
					: -1;
			if (index < 0) return forecastChip(range, forecast, content);
			const extra = pending.splice(index, 1)[0] as Extract<Effect, { op: 'addResource' }>;
			const shift = <T extends { min: number; max: number }>(value: T): T => ({
				...value,
				min: value.min + extra.value,
				max: value.max + extra.value
			});
			const chip = forecastChip(
				shift(range as Extract<EffectRange, { kind: 'resource' }>),
				forecast ? shift(forecast) : null,
				content
			);
			return {
				...chip,
				text: `${chip.text}, dont base militante : ${describeEffect(effectRange(extra), content)}`
			};
		});
		return [
			...chips,
			...pending.map((effect) => ({
				...effectChip(effectRange(effect), content),
				text: `Base militante : ${describeEffect(effectRange(effect), content)}`
			}))
		];
	};
	// Totaux du plan : une ressource dont une part n'est lue par personne n'est pas chiffrée.
	const unread = unreadResources(preview.steps);
	const totalText = (id: (typeof RESOURCE_IDS)[number], short = false): string => {
		const { min, max } = preview.resourceChanges[id];
		return unread.has(id)
			? unreadTotalText(id, min, max, content, short)
			: formatRange(id, min, max, short);
	};

	const planned = (kind: PlanStep['kind'], id: string): number =>
		plan.filter((step) => step.kind === kind && step.id === id).length;

	// Famille à l'échelle (P3-23) : formats, ligne hors de portée seulement si tous le sont.
	const familyRow = (family: ActionFamilyDefinition, modest: ActionDefinition) => {
		const formats = familyFormats(family.id, content).map((format): ActionFormatView => {
			const add = addability(state, plan, { kind: 'action', id: format.id }, content);
			return {
				id: format.id,
				format: ACTION_FORMAT_LABELS[format.scale!.format],
				label: format.label,
				timeCost: format.timeCost,
				costChips: amountChips(format.costs, -1),
				effectChips: effectChipsOf(format),
				planned: planned('action', format.id),
				...add
			};
		});
		const spent = family.annualCap
			? familySpentThisYear(family.id, state.history, state.turn, content)
			: 0;
		return {
			label: family.label,
			description: `${family.description} ${modest.description}`,
			formats,
			planned: formats.reduce((total, format) => total + format.planned, 0),
			outOfReach: formats.every((format) => format.outOfReach),
			familyNote: family.annualCap
				? `Plafond annuel : ${formatResource(family.annualCap.resource, family.annualCap.amount)} (${formatResource(family.annualCap.resource, spent)} déjà versés cette année)`
				: null
		};
	};

	// Carte ciblée (B-11) : ajoutable si une cible l'est ; hors de portée si sa condition manque.
	const NO_TARGET: Readonly<Record<string, string>> = {
		media: 'Aucun média ne vous reçoit pour le moment.',
		search: 'Aucun poste à pourvoir sans recherche en cours.',
		candidate: 'Aucun candidat à rencontrer : lancez d’abord une recherche.',
		city: 'On ne change de ville qu’aux municipales, dans l’année qui les précède.'
	};
	const targetedRow = (id: string) => {
		const targets = agendaTargets(id, state, plan, content, targetSources);
		const reachable = addability(state, plan, { kind: 'action', id, target: '' }, content);
		const open = targets.find((target) => target.addable);
		return {
			targets,
			addable: open !== undefined,
			reason: open
				? null
				: reachable.outOfReach
					? (content.actions[id]?.unavailableReason ?? reachable.reason)
					: (targets.find((target) => target.reason)?.reason ??
						(targets.length === 0 ? (NO_TARGET[content.actions[id]?.target ?? ''] ?? null) : null)),
			outOfReach: reachable.outOfReach
		};
	};

	// Les actions ciblées se planifient depuis les onglets Politique et La France ;
	// les démarches (B-05) depuis leur fiche, jamais depuis l'agenda.
	const entourage = buildEntourage(state, plan, content);
	const targetSources = { media: buildMedia(state, plan, content), entourage };
	const catalogItems: CatalogItemView[] = content.actionIds.flatMap((id) => {
		const action = content.actions[id]!;
		// Une action d'une époque à venir reste invisible (P3-07). Une action ciblée ne
		// figure à l'agenda que si elle y a sa carte (B-11), cible choisie dans le détail.
		if ((action.target && !action.card) || !eraReached(action.fromEra, state.turn, content))
			return [];
		// La retraite s'annonce depuis la barre du bas (D-08), pas depuis l'agenda.
		if (isRetirement(id, content)) return [];
		// Famille à l'échelle (P3-23) : une seule ligne, portée par le format modeste.
		if (action.scale && action.scale.format !== 'modest') return [];
		const family = action.scale ? content.actionFamilies[action.scale.family] : undefined;
		// Bonus de terrain du palier militant (P3-19), annoncé dans la prévision.
		const bonus = fieldworkEffects(action, state.player.activists, content);
		return {
			kind: 'action',
			id,
			label: action.label,
			description: action.description,
			timeCost: action.timeCost,
			costs: amounts(action.costs, -1),
			effects: effectChipsOf(action).map((chip) => chip.text),
			costChips: amountChips(action.costs, -1),
			effectChips: effectChipsOf(action, bonus),
			fieldBonus:
				bonus.length > 0
					? `Base militante (${activistTier(state.player.activists, content).label}) : ${bonus.map((effect) => describeEffect(effectRange(effect), content)).join(', ')}`
					: action.fieldwork
						? `Action de terrain : bonus à partir du palier « ${content.balance.activists.tiers.find((tier) => tier.fieldMultiplier > 0)?.label ?? 'Noyau'} »`
						: null,
			originBonus: hasOriginBonus(action, state.player.origin, content)
				? originBonusText(state.player.origin, content)
				: null,
			forecastNote: forecastNote(forecastAction(lived(action), readers, content, reading), content),
			leverNote: leverNote(
				originAction(action, state.player.origin, content),
				levers,
				state,
				content
			),
			colistierNote: colistierNote(lived(action), state, content),
			outcomeNote: negotiates(action)
				? listOutcomeNote(content)
				: hasOutcomes(forecastAction(lived(action), readers, content, reading))
					? outcomeNote(content)
					: null,
			lastTime: lastTime(
				family ? familyFormats(family.id, content).map((format) => format.id) : [id],
				state,
				content
			),
			category: action.category ?? null,
			planned: planned('action', id),
			...(action.target
				? targetedRow(id)
				: addability(state, plan, { kind: 'action', id }, content)),
			...(family ? familyRow(family, action) : {})
		} satisfies CatalogItemView;
	});
	const procedureItem = (item: CatalogItemView): boolean =>
		content.actions[item.id]?.procedure === true;
	const actions = catalogItems.filter((item) => !procedureItem(item));
	const procedures = catalogItems.filter(procedureItem);

	const upgradeView = (id: string): UpgradeView => {
		const upgrade = content.upgrades[id]!;
		return {
			kind: 'purchase',
			id,
			label: upgradeLabel(id, state, content, false),
			description: upgrade.description,
			family: FAMILY_LABELS[upgrade.family] ?? upgrade.family,
			treasury: RESOURCE_NAMES[upgrade.treasury],
			timeCost: upgrade.timeCost,
			costs: amounts(upgrade.price, -1),
			upkeep: amounts(upgrade.upkeep, -1),
			effects: amounts(upgrade.production, 1),
			costChips: amountChips(upgrade.price, -1),
			effectChips: amountChips(upgrade.production, 1),
			activists: upgrade.activists
				? `Base militante : + ${upgrade.activists.capacity} places d’accueil${upgrade.activists.retentionPercent > 0 ? `, usure réduite de ${upgrade.activists.retentionPercent} point${upgrade.activists.retentionPercent > 1 ? 's' : ''} par trimestre` : ''}, à partir du trimestre suivant l’achat`
				: null,
			category: null,
			owned: state.upgrades.filter((owned) => owned.upgradeId === id).length,
			maxOwned: upgrade.maxOwned,
			planned: planned('purchase', id),
			...addability(state, plan, { kind: 'purchase', id }, content)
		};
	};
	const current = (id: string): boolean =>
		eraReached(content.upgrades[id]?.fromEra, state.turn, content);
	const upgrades = content.upgradeIds
		.filter((id) => !content.upgrades[id]?.asset && current(id))
		.map(upgradeView);
	const assetOffers = content.upgradeIds
		.filter((id) => content.upgrades[id]?.asset && current(id))
		.map((id) => {
			const view = upgradeView(id);
			const asset = content.upgrades[id]!.asset!;
			const effects = [
				asset.annualYieldPercent > 0
					? `Revenu : ${asset.annualYieldPercent} % de la valeur par an`
					: 'Aucun revenu',
				`Valeur : tendance ${asset.annualGrowthPercent >= 0 ? '+' : ''}${asset.annualGrowthPercent} % par an, aléa ± ${asset.volatilityPercent} % par trimestre`,
				...(asset.failurePerMille > 0 ? ['Risque de perte totale'] : []),
				...(asset.stressPerTurn < 0 ? [`Stress ${asset.stressPerTurn} par trimestre`] : []),
				`Revente : ${asset.salePercent} % de la valeur`
			];
			return { ...view, effects, effectChips: effects.map((text) => textChip(text)) };
		});

	// Organisation seulement : les actifs patrimoniaux ont leur écran (P3-02).
	const producers: ProducerView[] = preview.producers
		.filter((producer) => !content.upgrades[producer.upgradeId]?.asset)
		.map((producer) => ({
			instanceId: producer.instanceId,
			upgradeId: producer.upgradeId,
			label: upgradeLabel(producer.upgradeId, state, content, true),
			status: producer.status,
			statusLabel:
				producer.status === 'active'
					? 'Actif ce trimestre'
					: producer.status === 'pending'
						? 'Actif à partir du trimestre prochain'
						: 'Suspendu : charges non couvertes',
			upkeep: amounts(producer.upkeep, -1),
			production: amounts(producer.production, 1)
		}));

	const pending = describePendingEvent(state, content);
	/** Effets déclarés d'un choix au catalogue (piste UI 7 : seulement ce qu'il touche). */
	const choiceEffects = (eventId: string, choiceId: string): readonly Effect[] => {
		const event = content.events[eventId];
		if (!event || !('choices' in event)) return [];
		return event.choices.find((entry) => entry.id === choiceId)?.effects ?? [];
	};
	const decision: DecisionView | null = pending
		? {
				instanceId: pending.instanceId,
				title: pending.title,
				text: pending.text,
				category: pending.category,
				remaining: pending.remaining,
				choices: pending.choices.map((choice) => ({
					id: choice.id,
					label: choice.label,
					hints: choice.hints,
					costs: amounts(choice.costs, -1),
					available: choice.available,
					reason: choice.reason,
					touched: touchedBy(choiceEffects(pending.eventId, choice.id), content)
				})),
				advice: buildAdvice(state, pending.instanceId, pending.eventId, content),
				appointment:
					pending.eventId === content.balance.government.appointmentEvent && state.appointment
						? state.appointment.mandateId === 'mandate.prime_minister'
							? 'Matignon : le président vous propose de former le gouvernement.'
							: state.appointment.portfolio
								? `Portefeuille proposé : ${content.portfolios[state.appointment.portfolio]?.title ?? state.appointment.portfolio}.`
								: 'Fonction proposée : un secrétariat d’État, première marche du gouvernement.'
						: null,
				report:
					pending.eventId === content.balance.elections.contests.runoffEvent
						? (state.ballots
								.filter((ballot) => ballot.report?.stage === 'runoff_pending')
								.map((ballot) => ballotReportView(ballot, state, content))[0] ?? null)
						: null,
				merge:
					pending.eventId === content.balance.elections.contests.runoffEvent
						? buildMergeChoice(state, mergeChoiceId(content.events[pending.eventId]), content)
						: null,
				placement: placementOffer(pending.eventId, state, content)
			}
		: null;

	const health = describeHealth(state.player.health);
	const stress = describeStress(state.player.stress);
	const alerts: Alert[] = [];
	if (decision) alerts.push({ level: 'danger', text: `Décision attendue : ${decision.title}` });
	if (state.phase === 'planning') {
		for (const warning of preview.warnings)
			alerts.push({ level: 'warning', text: warning.message });
		// Alertes du moteur qui interrompent aussi l'accélération (P2-09) ; échéances et
		// santé sont présentées plus bas, de façon plus complète.
		for (const alert of accelerationAlerts(state, { steps: plan }, content)) {
			if (alert.kind === 'finance' || alert.id.startsWith('staff_left:')) {
				alerts.push({ level: 'warning', text: alert.message });
			} else if (alert.kind === 'justice') {
				alerts.push({ level: 'warning', text: alert.message });
			} else if (alert.kind === 'career' || alert.kind === 'staff') {
				alerts.push({ level: 'info', text: alert.message });
			}
		}
	}
	const lead = content.balance.elections.alertLeadTurns;
	for (const ballot of state.ballots) {
		const left = ballot.turn - state.turn;
		if (ballot.status !== 'scheduled' || left < 0 || state.phase === 'ended') continue;
		const label = electionName(ballot.electionId, state, content);
		const candidate = state.campaigns.some(
			(campaign) => campaign.status === 'running' && campaign.ballotId === ballot.ballotId
		);
		const filingLeft = ballot.filingClosesTurn - state.turn;
		// Les candidatures ferment avant le scrutin : l'alerte suit la plus proche des deux échéances.
		// Niveaux (retour du créateur, P3-13) : « à traiter » seulement quand il faut agir ce
		// trimestre — dernier dépôt de candidature, ou scrutin où vous êtes candidat en fin de
		// trimestre ; le reste du calendrier reste une information.
		if (!candidate && filingLeft >= 0 && filingLeft <= lead) {
			alerts.push({
				level: filingLeft === 0 ? 'warning' : 'info',
				text:
					filingLeft === 0
						? `${label} : dernier trimestre pour déposer une candidature.`
						: `${label} : candidatures closes au ${formatTurn(ballot.filingClosesTurn)}.`
			});
			continue;
		}
		if (left > lead) continue;
		alerts.push({
			level: candidate && left === 0 ? 'warning' : 'info',
			text:
				left === 0
					? `${label} à la fin de ce trimestre.`
					: `${label} au ${formatTurn(ballot.turn)}, dans ${left} trimestre${left > 1 ? 's' : ''}.`
		});
	}
	if (health.tone === 'danger' || health.tone === 'warning') {
		alerts.push({
			level: health.tone,
			text: `Santé ${health.label.toLowerCase()} : pensez au repos.`
		});
	}

	const fixed = buildFixedLines(state, content);
	const view: Omit<PlayerView, 'sections' | 'tabBadges' | 'arenas'> = {
		fixed,
		fixedBalance: fixedBalance(fixed),
		trends: buildTrends(state),
		lastOutcome: buildOutcome(state, content),
		quarterNote: buildQuarterNote(state, content, adjustments),
		territory: buildTerritory(state, content),
		commune: buildCommune(state, content),
		dateLabel: formatTurn(state.end ? state.end.turn : state.turn),
		age: ageAt(state.player.birthTurn, state.end ? state.end.turn : state.turn),
		phase: state.phase,
		resources: RESOURCE_IDS.map((id) => ({
			id,
			name: RESOURCE_NAMES[id],
			value: formatResource(id, state.resources[id]),
			shortValue: formatResourceShort(id, state.resources[id]),
			forecast: totalText(id),
			shortForecast: totalText(id, true),
			forecastUnread: unread.has(id),
			trend: Math.sign(preview.resourceChanges[id].min + preview.resourceChanges[id].max) as
				-1 | 0 | 1
		})),
		health,
		stress,
		justice: buildJustice(state, content),
		plan: {
			steps: steps.filter((step) => !step.procedure),
			procedures: steps.filter((step) => step.procedure),
			pinnedCount: steps.filter((step) => step.pinned).length,
			retiring: plan.some((step) => step.kind === 'action' && isRetirement(step.id, content)),
			retirement: retirementView(state, plan, content),
			adjustments: adjustments.find((entry) => entry.turn === state.turn)?.lines ?? [],
			timeAvailable: preview.timeAvailable,
			timeReserved: preview.timeReserved,
			timeEmployed: preview.timeEmployed,
			timeUsed: preview.timeUsed,
			timeRemaining: preview.timeRemaining,
			valid: preview.valid,
			issues: preview.issues.filter((issue) => issue.index === null).map((issue) => issue.message),
			warnings: preview.warnings.map((warning) => warning.message),
			changes: RESOURCE_IDS.map((id) => ({
				name: RESOURCE_NAMES[id],
				text: totalText(id)
			})),
			changeChips: RESOURCE_IDS.map((id) =>
				unread.has(id)
					? unreadTotalChip(
							id,
							preview.resourceChanges[id].min,
							preview.resourceChanges[id].max,
							content
						)
					: effectChip(
							{
								kind: 'resource',
								resource: id,
								min: preview.resourceChanges[id].min,
								max: preview.resourceChanges[id].max
							},
							content
						)
			),
			stressAfter: describeStress(preview.wellbeing.stress),
			healthAfter: preview.wellbeing.health,
			rest: {
				points: Math.max(0, preview.timeAvailable - preview.timeUsed),
				stress: -preview.wellbeing.contributions
					.filter((entry) => entry.source === 'rest')
					.reduce((total, entry) => total + entry.delta, 0)
			}
		},
		actions,
		actionGroups: groupActions(actions, content),
		agenda: buildAgenda(agendaDraw(state, content), actions, content),
		procedureGroups: groupActions(procedures, content),
		wealth: buildWealth(state, plan, procedures, assetOffers, content),
		employment: buildEmployment(state, plan, content),
		upgrades,
		producers,
		organisation: buildOrganisation(state, plan, preview, content),
		activists: buildActivists(state, content),
		decision,
		journal: buildJournal(state, content, adjustments),
		press: buildPress(state, content),
		news: buildNews(state, content),
		// Carrière terminée (P3-08) : plus d'alerte de santé ni d'échéance, seulement le bilan.
		alerts: state.end
			? [{ level: 'info', text: 'Carrière terminée : le bilan est présenté au centre de l’écran.' }]
			: alerts,
		summary: buildSummary(state, content),
		world: buildWorld(state, plan, content),
		people: buildPeople(state, content),
		rivals: buildRivals(state, plan, content),
		relocation: buildRelocation(state, plan, content),
		parliament: buildParliament(state, content),
		career: buildCareer(state, plan, content),
		supports: buildSupports(state, content),
		entourage,
		firstSteps: buildFirstSteps(state, content),
		profile: {
			name: fullName(state.player.identity),
			gender: state.player.identity.gender,
			origin: content.origins[state.player.origin]?.label ?? state.player.origin,
			engagement: content.engagements[state.player.engagement]?.label ?? state.player.engagement,
			family: describeFamily(state),
			ambition: ambitionText(state, content)
		}
	};
	// Accords (B-07) : toutes les chaînes de la projection, d'après l'accord choisi.
	return agreeDeep(
		{
			...view,
			sections: buildSectionSummaries(view),
			tabBadges: buildTabBadges(view),
			arenas: buildArenas(view)
		},
		state.player.identity.gender
	);
}
