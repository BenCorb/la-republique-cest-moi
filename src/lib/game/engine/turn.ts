/**
 * Transition d'état (ARCHITECTURE.md §5) : fonction pure, sans effet sur ses
 * arguments. Une commande rejetée renvoie l'état d'entrée inchangé, PRNG compris.
 *
 * Ordre de résolution d'un trimestre (§5.1) et tâches qui le complètent :
 *   1. validation de la phase et du plan ........................ P1-01, P1-02
 *   2. étapes du plan dans l'ordre (actions, achats) ............ P1-02, P1-03
 *   3. charges puis production des améliorations actives ........ P1-03
 *   4. stress, santé, vieillissement, décès ..................... P1-04
 *      puis vieillissement et départs des personnages ........... P2-04
 *      puis évolution autonome du monde (indicateurs, partis) ... P2-01
 *      puis entourage et famille (départs, héritage, dépenses) .. P2-05, P2-08
 *      puis retour des soutiens vers leur référence ............. P2-07
 *   3 bis. revenus et stress des mandats ......................... P2-02
 *   3 ter. salaires et missions de l'entourage ................... P2-05
 *   5. échéances : fins de mandat, scrutins, calendrier ........... P2-02
 *      puis justice, patrimoine et promesses ...................... P3-01, P3-02, P3-04
 *      puis fil de presse (articles, relations des médias) ........ P3-03
 *      puis réformes institutionnelles (votes, entrée en vigueur) . P3-05
 *   6. passage à T+1 (une seule fois), journal du trimestre T,
 *      suites dues et tirage des événements ......................... P1-01, P1-05
 *   7. phase `decision` si un choix bloquant attend, sinon `planning`  P1-01, P1-05
 *
 * Fin de partie : un décès à l'étape 4 clôt la carrière au trimestre T (`end.turn
 * = T`) ; aucun événement n'est tiré. Un décès causé par un événement de la
 * frontière est daté de T+1. Le compteur passe toujours à T+1 pour clore T, et
 * toute commande est ensuite refusée. `chooseEvent` est traité dans `events.ts`.
 */
import type { Content } from '../content/types.ts';
import { economyRecords, resolveEconomy } from './economy.ts';
import { chooseEvent, resolveEventFrontier } from './events.ts';
import { resolveWellbeing } from './health.ts';
import { executePlan, previewPlan } from './plan.ts';
import { resolveCharacters } from './characters.ts';
import { endMandates, mandateIncome, reservedTime, resolveDeadlines } from './career.ts';
import { applyGauge } from './effects.ts';
import { RESOURCE_IDS, type ResourceId } from '../content/types.ts';
import { resolveWorld } from './world.ts';
import { resolveSupports } from './supports.ts';
import { resolveExposure, resolveJustice } from './justice.ts';
import { comfortStress, revalueAssets } from './wealth.ts';
import { resolvePromises } from './promises.ts';
import { resolvePress } from './press.ts';
import { effectiveContent, resolveReforms } from './reforms.ts';
import { resolveActivists } from './activists.ts';
import { congressEvents, congressQuiet, partyLedByPlayer } from './party.ts';
import { partyPull } from './landscape.ts';
import { inPowerPosition } from './crises.ts';
import { resolveGovernment } from './government.ts';
import { parliamentEvents, resolveParliament, syncMatignon } from './parliament.ts';
import { updateAmbition } from './ambition.ts';
import { resolveStaffFrontier, resolveStaffProduction, staffTimeBonus } from './staff.ts';
import { resolveFamily } from './family.ts';
import { commitManoeuvre, resolveRivals } from './rivals.ts';
import { evaluateCondition } from './conditions.ts';
import {
	personalIncome,
	resolveLoans,
	resolvePartyFunding,
	settleCampaignLoans
} from './finance.ts';
import type {
	AssignMissionCommand,
	CommandError,
	CommitTurnCommand,
	GameCommand,
	TransitionResult
} from './commands.ts';
import { missionIssue } from './staff.ts';
import { employmentTime, endJobsForGovernment, resolveEmployment } from './employment.ts';
import type { EndState, Fact, GameState, HistoryEntry } from './state.ts';

function reject(state: GameState, error: CommandError): TransitionResult {
	return { ok: false, state, error };
}

function phaseError(state: GameState): CommandError | null {
	switch (state.phase) {
		case 'planning':
			return null;
		case 'ended':
			return { code: 'game_ended', message: 'La carrière est terminée.', issues: [] };
		case 'decision':
			return {
				code: 'decision_pending',
				message: 'Une décision doit être prise avant de passer au trimestre suivant.',
				issues: []
			};
		default:
			return {
				code: 'invalid_phase',
				message: 'La partie est dans une phase inconnue.',
				issues: []
			};
	}
}

function commitTurn(
	state: GameState,
	command: CommitTurnCommand,
	catalog: Content
): TransitionResult {
	const blocked = phaseError(state);
	if (blocked) return reject(state, blocked);
	// Règles en vigueur pendant T : le catalogue modifié par les niveaux institutionnels (P3-05).
	const content = effectiveContent(catalog, state.institutions.parameters);

	// 1. Validation complète, identique à la prévision affichée au joueur.
	const preview = previewPlan(state, command.plan, content);
	if (!preview.valid) {
		return reject(state, {
			code: 'invalid_plan',
			message: 'Le plan du trimestre n’est pas valide.',
			issues: preview.issues
		});
	}

	// 2. Démarches signées puis activités dans l'ordre annoncé (B-05) ; effets
	// aléatoires tirés ici, achats en attente.
	const execution = executePlan(
		state,
		command.plan.steps,
		content,
		preview.steps.map((step) => step.pocketCents)
	);
	// Faits du registre, plan compris (payer de sa poche, B-09).
	const facts: Fact[] = [...state.facts, ...execution.facts];

	// 3. Charges puis production des améliorations acquises avant T.
	const resolvedTurn = state.turn;
	const economy = resolveEconomy(
		execution.resources,
		execution.upgrades,
		resolvedTurn,
		content,
		execution.player.lifestyle
	);
	// Train de vie impayé : repli sur celui que l'argent personnel couvre (P3-02).
	const householdPlayer = economy.lifestyle.unpaid
		? { ...execution.player, lifestyle: economy.lifestyle.livedId }
		: execution.player;

	// 3 bis. Revenus et stress des mandats exercés pendant T (démissions du plan comprises).
	const mandates = mandateIncome(execution.career.mandates, resolvedTurn, content);
	const afterMandates: Record<ResourceId, number> = { ...economy.resources };
	for (const amount of mandates.income) afterMandates[amount.resource] += amount.amount;
	const stressed = applyGauge(householdPlayer.stress, mandates.stress);
	const mandateRecord = {
		changes: RESOURCE_IDS.flatMap((resource) => {
			const amount = mandates.income.find((entry) => entry.resource === resource)?.amount ?? 0;
			return amount === 0 ? [] : [{ resource, delta: amount }];
		}),
		stress: stressed.applied
	};

	// 3 bis (suite). Salaire de l'emploi exercé pendant T (B-10), sans reversement ;
	// un emploi de complaisance inscrit son fait d'emploi fictif.
	const job = resolveEmployment(
		afterMandates,
		execution.player,
		[...state.facts, ...execution.facts],
		resolvedTurn,
		content
	);
	if (job.fact) facts.push(job.fact);

	// 3 bis (suite). Dotation du parti et reversement des indemnités (B-09).
	const funding = resolvePartyFunding(
		job.resources,
		householdPlayer,
		execution.career.campaigns,
		execution.world,
		personalIncome(mandates.income),
		content
	);

	// 3 ter. Salaires puis missions des collaborateurs embauchés avant T.
	const staffed = resolveStaffProduction(
		{
			resources: funding.resources,
			player: { ...householdPlayer, stress: stressed.value },
			world: execution.world,
			career: execution.career,
			entourage: execution.entourage
		},
		resolvedTurn,
		content,
		mandates.staffCreditCents
	);

	// 3 quater. Échéances des prêts sur l'argent personnel, défauts et saisies (B-09).
	const loans = resolveLoans(
		{
			resources: staffed.resources,
			player: staffed.player,
			world: staffed.world,
			upgrades: execution.upgrades,
			finance: execution.finance
		},
		resolvedTurn,
		content
	);
	const production = {
		...staffed,
		resources: loans.resources,
		player: loans.player,
		world: loans.world
	};

	// 4. Stress, santé, vieillissement et décès à la frontière T/T+1. Le temps
	// réservé par les mandats et l'emploi (en début de trimestre) compte dans la charge.
	const reserved =
		reservedTime(state.mandates, content) + employmentTime(state.player, resolvedTurn, content);
	// Temps laissé libre au plan (playtest 0.3.0) : du repos, comme à la prévision.
	const timeAvailable = Math.max(
		0,
		content.balance.timeBudgetPerTurn -
			reserved +
			staffTimeBonus(state.staff, state.characters, resolvedTurn, content)
	);
	const wellbeing = resolveWellbeing(
		production.player,
		execution.timeUsed + reserved,
		resolvedTurn,
		execution.rng,
		content.balance.wellbeing,
		comfortStress(economy, content, state.player.origin),
		timeAvailable - execution.timeUsed
	);
	const nextTurn = resolvedTurn + 1;

	// Retraite choisie (P3-37) : la carrière s'achève à la fin de T, comme un décès,
	// sans aucune échéance ni événement à la frontière.
	const retired = command.plan.steps.some(
		(step) =>
			step.kind === 'action' &&
			content.actions[step.id]?.effects.some((effect) => effect.op === 'retire') === true
	);

	// 4 bis. Personnages puis monde (sauf décès) : ils évoluent même si le joueur ne fait rien.
	const people =
		wellbeing.record.deathCause || retired
			? null
			: resolveCharacters(production.entourage.characters, nextTurn, wellbeing.rng, content);
	const world = people
		? resolveWorld(
				production.world,
				people.characters,
				nextTurn,
				people.rng,
				content,
				partyLedByPlayer(production.player),
				// Joueur locomotive et thèmes imposés (B-23).
				partyPull(
					wellbeing.player,
					production.resources.influence,
					production.career.mandates,
					production.career.promises,
					content
				),
				// Position de pouvoir : le risque de grande crise s'ouvre (B-25).
				inPowerPosition(wellbeing.player, production.career.mandates, content)
			)
		: null;

	// 4 bis (suite). Entourage : départs, puis présélections pour les postes vacants.
	const team = world
		? resolveStaffFrontier(
				{ ...production.entourage, characters: world.characters },
				{
					turn: nextTurn,
					player: wellbeing.player,
					resources: production.resources,
					upgrades: loans.upgrades,
					world: world.world,
					mandates: production.career.mandates,
					campaigns: production.career.campaigns,
					ballots: production.career.ballots,
					institutions: production.career.institutions,
					staff: production.entourage.staff,
					facts,
					cases: state.cases,
					promises: production.career.promises
				},
				nextTurn,
				world.rng,
				content
			)
		: null;

	// 4 bis (fin). Famille : héritage, veuvage, enfants à charge, disponibilité.
	// Recherches échouées ou annulées : une part du prix revient au budget politique (P3-21).
	const teamResources = team
		? {
				...production.resources,
				politicalBudgetCents: production.resources.politicalBudgetCents + team.refundCents
			}
		: production.resources;
	const family = team
		? resolveFamily(
				{
					player: wellbeing.player,
					characters: team.entourage.characters,
					relationships: team.entourage.relationships
				},
				teamResources,
				execution.timeUsed + reserved,
				nextTurn,
				content
			)
		: null;

	// 4 ter. Soutiens : retour partiel vers leur référence (parti, mandats en cours).
	const supports = family
		? resolveSupports(
				family.parts.player,
				production.career.mandates,
				production.resources.influence,
				content
			)
		: null;

	// 4 quater. Exposition médiatique : retour vers la référence des fonctions exercées.
	const exposure = supports
		? resolveExposure(
				supports.player,
				production.career.mandates,
				production.career.campaigns,
				content
			)
		: null;

	// 5. Échéances de la fin de T : fins de mandat, scrutins, échéances suivantes.
	let deadlines =
		world && exposure && team && family
			? resolveDeadlines(
					{
						world: world.world,
						player: exposure.player,
						resources: family.resources,
						characters: family.parts.characters,
						relationships: family.parts.relationships,
						career: production.career
					},
					resolvedTurn,
					team.rng,
					content
				)
			: null;

	// 5 (suite). Prêts de campagne soldés par le remboursement public (B-09).
	const loanSettlement = deadlines
		? settleCampaignLoans(
				loans.finance,
				deadlines.resources,
				deadlines.career.campaigns,
				deadlines.career.ballots,
				resolvedTurn,
				content
			)
		: null;
	if (deadlines && loanSettlement) {
		deadlines = { ...deadlines, resources: loanSettlement.resources };
	}

	// 5 bis-00. Parlement (B-37) : cohésion, texte, censure, confiance, dissolution.
	const legislativeHeld =
		deadlines?.record.ballots.some(
			(ballot) => content.elections[ballot.electionId]?.decidesGovernment === true
		) ?? false;
	let leftMatignon = false;
	const assembly = deadlines
		? (() => {
				// Passage à Matignon ouvert (nomination) ou clos (démission) avant les votes.
				const opened = syncMatignon(deadlines.world, deadlines.career.mandates, resolvedTurn);
				leftMatignon = opened.left;
				return resolveParliament(
					{
						world: opened.world,
						player: deadlines.player,
						career: deadlines.career,
						influence: deadlines.resources.influence,
						legislative: legislativeHeld,
						turn: resolvedTurn,
						seed: state.rng.seed
					},
					content
				);
			})()
		: null;
	if (deadlines && assembly) {
		deadlines = {
			...deadlines,
			world: assembly.world,
			career: assembly.career,
			record: {
				...deadlines.record,
				mandates: [...deadlines.record.mandates, ...assembly.changes]
			}
		};
	}

	// 5 bis-0. Gouvernement : formation après des législatives ou une chute, remaniements (P3-35).
	const government = deadlines
		? resolveGovernment(
				deadlines.career,
				deadlines.player,
				deadlines.world,
				deadlines.resources.influence,
				{
					legislative: legislativeHeld || (assembly?.formation ?? false),
					excludePlayer: assembly?.excludePlayer ?? false,
					keepPrimeMinister: assembly?.keepPrimeMinister ?? false
				},
				resolvedTurn,
				deadlines.rng,
				content
			)
		: null;
	if (deadlines && government) {
		// Passage à Matignon clos (renversé, remercié, battu) : la passation au trimestre suivant.
		const closed = syncMatignon(deadlines.world, government.career.mandates, resolvedTurn);
		leftMatignon = leftMatignon || closed.left;
		deadlines = {
			...deadlines,
			world: closed.world,
			career: government.career,
			rng: government.rng,
			record: {
				...deadlines.record,
				mandates: [...deadlines.record.mandates, ...government.changes]
			}
		};
	}

	// 5 bis. Justice : étapes échues des dossiers, révélations, usure de la défense.
	const justice = deadlines
		? resolveJustice(
				{
					player: deadlines.player,
					resources: deadlines.resources,
					world: deadlines.world,
					career: deadlines.career,
					entourage: {
						...team!.entourage,
						characters: deadlines.characters,
						relationships: deadlines.relationships
					},
					facts,
					cases: state.cases,
					rng: deadlines.rng
				},
				resolvedTurn,
				content
			)
		: null;
	const settled = justice?.parts ?? null;

	// 5 ter. Patrimoine : réévaluation des actifs (tendance, conjoncture, aléa).
	const wealth =
		settled && !justice!.end
			? revalueAssets(loans.upgrades, settled.world, resolvedTurn, settled.rng, content)
			: null;

	// 5 quater. Promesses : élus ou battus, échéances de réalisation, rappels en campagne.
	const pledges =
		settled && wealth
			? resolvePromises(
					{
						player: settled.player,
						resources: settled.resources,
						world: settled.world,
						career: settled.career,
						rng: wealth.rng
					},
					resolvedTurn,
					content,
					state.events.occurrences,
					state.events.scheduled
				)
			: null;

	// 5 quinquies. Fil de presse : articles du trimestre, retour des relations des médias.
	const press = pledges
		? resolvePress(
				{ player: pledges.parts.player, world: pledges.parts.world, rng: pledges.parts.rng },
				{
					turn: resolvedTurn,
					upgrades: wealth!.upgrades,
					mandates: pledges.parts.career.mandates,
					campaigns: pledges.parts.career.campaigns,
					ballots: pledges.parts.career.ballots,
					cases: settled!.cases,
					justice: justice!.record,
					promises: pledges.record
				},
				content
			)
		: null;

	// 5 sexies. Réformes institutionnelles : votes, réforme du gouvernement, entrée en vigueur.
	const reforms =
		pledges && press
			? resolveReforms(
					{
						player: press.parts.player,
						resources: pledges.parts.resources,
						world: press.parts.world,
						career: pledges.parts.career,
						rng: press.parts.rng
					},
					resolvedTurn,
					content
				)
			: null;

	// 5 septies. Base militante : arrivées, recrues d'un scrutin, départs, cotisations et frais.
	const activists = reforms
		? resolveActivists(
				reforms.parts.player,
				reforms.parts.resources,
				{
					turn: resolvedTurn,
					upgrades: wealth!.upgrades,
					mandates: reforms.parts.career.mandates,
					campaigns: reforms.parts.career.campaigns,
					deadlines: deadlines?.record ?? null
				},
				content
			)
		: null;

	// 5 octies. Rivaux (B-33) : sorties, scrutins, révélations, alliances, manœuvre.
	const rivals =
		settled && pledges && reforms && activists && !justice!.end
			? resolveRivals(
					{
						turn: nextTurn,
						seed: state.rng.seed,
						player: activists.player,
						world: reforms.parts.world,
						characters: settled.entourage.characters,
						relationships: settled.entourage.relationships,
						campaigns: reforms.parts.career.campaigns,
						results: deadlines?.record.campaigns ?? [],
						facts: settled.facts,
						cases: settled.cases,
						eligible: (eventId) => {
							const definition = content.events[eventId];
							return (
								definition !== undefined &&
								(definition.when === undefined ||
									evaluateCondition(
										{
											turn: nextTurn,
											player: activists.player,
											resources: activists.resources,
											upgrades: wealth!.upgrades,
											world: reforms.parts.world,
											mandates: reforms.parts.career.mandates,
											institutions: reforms.parts.career.institutions,
											campaigns: reforms.parts.career.campaigns,
											ballots: reforms.parts.career.ballots,
											staff: settled.entourage.staff,
											facts: settled.facts,
											cases: settled.cases,
											promises: reforms.parts.career.promises
										},
										definition.when
									))
							);
						}
					},
					content
				)
			: null;

	// 6. Passage à T+1, puis suites dues et tirage des événements (sauf fin de carrière).
	const frontier =
		settled && pledges && reforms && activists
			? resolveEventFrontier(
					{
						turn: nextTurn,
						player: activists.player,
						resources: activists.resources,
						upgrades: wealth!.upgrades,
						rng: reforms.parts.rng,
						nextInstanceNumber: execution.nextInstanceNumber,
						events: {
							...state.events,
							scheduled: [
								...state.events.scheduled,
								...justice!.scheduled,
								...pledges.scheduled,
								...team!.scheduled,
								// Proposition d'entrée au gouvernement (P3-35), au début de T+1.
								...(government?.changes.some(
									(change) => change.kind === 'appointment' && change.status === 'offered'
								)
									? [
											{
												eventId: content.balance.government.appointmentEvent,
												dueTurn: nextTurn,
												sourceInstanceId: 'government',
												actors: {}
											}
										]
									: []),
								// Investiture refusée (P3-30) : renoncer ou se présenter en dissident, au début de T+1.
								...(deadlines?.record.investitures ?? [])
									.filter((entry) => !entry.granted)
									.map((entry) => ({
										eventId: content.balance.campaigns.investiture.refusedEvent,
										dueTurn: nextTurn,
										sourceInstanceId: entry.requestId,
										actors: {}
									})),
								// Krach d'une grande crise (B-25) : son événement au début de T+1.
								...(world?.record.crisis?.change === 'crash'
									? content.world.crises
											.filter((crisis) => crisis.id === world.record.crisis?.crisisId)
											.map((crisis) => ({
												eventId: crisis.event,
												dueTurn: nextTurn,
												sourceInstanceId: 'crisis',
												actors: {}
											}))
									: []),
								// Second tour en attente (P3-29) : décision au début de T+1.
								...(deadlines?.record.runoffs ?? []).map((campaignIdValue) => ({
									eventId: content.balance.elections.contests.runoffEvent,
									dueTurn: nextTurn,
									sourceInstanceId: campaignIdValue,
									actors: {}
								})),
								// Main tendue ou trahison d'un rival (B-33), au début de T+1.
								...(rivals?.scheduled ?? []),
								// Parlement (B-37) : votes du député, défense du Premier ministre, passation.
								...parliamentEvents(
									activists.player,
									reforms.parts.career.mandates,
									rivals?.world ?? reforms.parts.world,
									nextTurn,
									leftMatignon,
									content
								),
								// Congrès du parti (B-36) : sa décision au début du trimestre du congrès.
								...congressEvents(
									activists.player,
									rivals?.world ?? reforms.parts.world,
									rivals?.characters ?? settled.entourage.characters,
									nextTurn,
									content
								)
							]
						},
						// Trimestres du congrès (B-36) : pas de tirage ordinaire.
						quiet: congressQuiet(activists.player, nextTurn, content),
						// Manœuvre prête (B-33) : à la place d'un tirage ordinaire réussi.
						manoeuvre: rivals?.manoeuvre?.event ?? null,
						world: rivals?.world ?? reforms.parts.world,
						characters: rivals?.characters ?? settled.entourage.characters,
						relationships: rivals?.relationships ?? settled.entourage.relationships,
						career: reforms.parts.career,
						staff: settled.entourage.staff,
						shortlists: settled.entourage.shortlists,
						facts: settled.facts,
						cases: settled.cases
					},
					content
				)
			: null;

	// Manœuvre jouée (B-33) : prochaine échéance du rival et ligne du journal.
	const played =
		frontier?.manoeuvreFired && rivals?.manoeuvre
			? commitManoeuvre(frontier.world, rivals.manoeuvre, nextTurn, content)
			: null;
	const rivalChanges = [...(rivals?.changes ?? []), ...(played?.change ? [played.change] : [])];

	const finalMandates = retired
		? endMandates(production.career.mandates, () => true, 'resigned', resolvedTurn).mandates
		: (frontier?.career.mandates ?? settled?.career.mandates ?? production.career.mandates);
	// Nomination au gouvernement (B-10, D-05) : fin immédiate de l'emploi.
	const finalPlayer = endJobsForGovernment(
		frontier?.player ?? settled?.player ?? wellbeing.player,
		finalMandates,
		nextTurn,
		content
	);
	const finalResources = frontier?.resources ?? settled?.resources ?? production.resources;
	const entry: HistoryEntry = {
		type: 'turn.resolved',
		turn: resolvedTurn,
		steps: execution.records,
		economy: {
			lifestyle: economy.lifestyle,
			producers: economyRecords(economy),
			changes: economy.changes
		},
		mandates: mandateRecord,
		family: family?.record ?? null,
		staff: {
			...production.record,
			departures: team?.record.departures ?? [],
			shortlisted: team?.record.shortlisted ?? [],
			counterLapsed: team?.record.counterLapsed ?? [],
			searches: team?.record.searches ?? [],
			raiseRequests: team?.record.raiseRequests ?? []
		},
		wellbeing: wellbeing.record,
		characters: people?.record ?? null,
		world: world?.record ?? null,
		supports: supports?.record ?? null,
		deadlines: deadlines?.record ?? null,
		exposure: exposure?.delta ?? null,
		justice: justice?.record ?? null,
		wealth: wealth?.record ?? null,
		promises: pledges?.record ?? null,
		press: press?.record ?? null,
		institutions: reforms?.record ?? null,
		activists: activists?.record ?? null,
		finance: {
			partyId: householdPlayer.partyId,
			grantCents: funding.grantCents,
			rebateCents: funding.rebateCents,
			loans: loans.record.loans,
			refunds: loanSettlement?.refunds ?? [],
			seized: loans.record.seized
		},
		employment: job.record,
		...(rivalChanges.length > 0 ? { rivals: rivalChanges } : {}),
		events: frontier?.records ?? [],
		snapshot: {
			...finalResources,
			popularity: finalPlayer.popularity,
			health: finalPlayer.health,
			stress: finalPlayer.stress,
			exposure: finalPlayer.exposure,
			activists: finalPlayer.activists
		},
		supportSnapshot: { ...finalPlayer.supports }
	};

	// 7. Phase suivante.
	const end: EndState | null = wellbeing.record.deathCause
		? { turn: resolvedTurn, reason: 'death', cause: wellbeing.record.deathCause }
		: retired
			? { turn: resolvedTurn, reason: 'retirement' }
			: (justice?.end ??
				(frontier?.deathCause
					? { turn: nextTurn, reason: 'death', cause: frontier.deathCause }
					: null));
	const events = frontier?.events ?? { ...state.events, pending: [], scheduled: [] };
	return {
		ok: true,
		state: {
			...state,
			turn: nextTurn,
			phase: end ? 'ended' : events.pending.length > 0 ? 'decision' : 'planning',
			end,
			rng: frontier?.rng ?? wealth?.rng ?? settled?.rng ?? wellbeing.rng,
			player: finalPlayer,
			resources: finalResources,
			world: played?.world ?? frontier?.world ?? settled?.world ?? production.world,
			characters:
				frontier?.characters ?? settled?.entourage.characters ?? production.entourage.characters,
			relationships:
				frontier?.relationships ??
				settled?.entourage.relationships ??
				production.entourage.relationships,
			staff: frontier?.staff ?? settled?.entourage.staff ?? production.entourage.staff,
			shortlists:
				frontier?.shortlists ?? settled?.entourage.shortlists ?? production.entourage.shortlists,
			searches:
				settled?.entourage.searches ?? team?.entourage.searches ?? production.entourage.searches,
			// Retraite : démission de tous les mandats en cours (P3-37).
			mandates: finalMandates,
			ballots: frontier?.career.ballots ?? settled?.career.ballots ?? production.career.ballots,
			campaigns:
				frontier?.career.campaigns ?? settled?.career.campaigns ?? production.career.campaigns,
			institutions:
				frontier?.career.institutions ??
				settled?.career.institutions ??
				production.career.institutions,
			promises: frontier?.career.promises ?? settled?.career.promises ?? production.career.promises,
			finance: loanSettlement?.finance ?? loans.finance,
			investitures:
				frontier?.career.investitures ??
				settled?.career.investitures ??
				production.career.investitures,
			appointment:
				frontier?.career.appointment ??
				settled?.career.appointment ??
				production.career.appointment,
			upgrades: wealth?.upgrades ?? loans.upgrades,
			facts: frontier?.facts ?? facts,
			cases: settled?.cases ?? state.cases,
			nextInstanceNumber: frontier?.nextInstanceNumber ?? execution.nextInstanceNumber,
			events,
			history: [...state.history, entry]
		},
		log: [entry]
	};
}

function assignMission(
	state: GameState,
	command: AssignMissionCommand,
	content: Content
): TransitionResult {
	const blocked = phaseError(state);
	if (blocked) return reject(state, blocked);
	const issue = missionIssue(state.staff, command.characterId, command.missionId, content);
	if (issue) return reject(state, { code: 'invalid_mission', message: issue, issues: [] });
	return {
		ok: true,
		state: {
			...state,
			staff: state.staff.map((member) =>
				member.status === 'active' && member.characterId === command.characterId
					? { ...member, missionId: command.missionId }
					: member
			)
		},
		log: []
	};
}

export function transition(
	state: GameState,
	command: GameCommand,
	content: Content
): TransitionResult {
	const result = dispatch(state, command, content);
	if (!result.ok) return result;
	// Ambition de départ (P3-38) : constatée après chaque commande réussie.
	const next = updateAmbition(result.state, content);
	// Journal de rejeu (B-27) : la commande réussie, telle que reçue.
	return {
		...result,
		state: {
			...next,
			replay: { ...next.replay, commands: [...next.replay.commands, replayCommand(command)] }
		}
	};
}

/** Copie canonique d'une commande pour le journal de rejeu : seuls ses champs connus. */
function replayCommand(command: GameCommand): GameCommand {
	switch (command.type) {
		case 'commitTurn':
			return {
				type: 'commitTurn',
				plan: {
					steps: command.plan.steps.map((step) =>
						step.kind === 'action'
							? {
									kind: 'action',
									id: step.id,
									...(step.target !== undefined ? { target: step.target } : {}),
									...(step.pinned ? { pinned: true as const } : {}),
									...(step.fromPocket ? { fromPocket: true as const } : {})
								}
							: {
									kind: 'purchase',
									id: step.id,
									...(step.fromPocket ? { fromPocket: true as const } : {})
								}
					)
				}
			};
		case 'chooseEvent':
			return {
				type: 'chooseEvent',
				instanceId: command.instanceId,
				choiceId: command.choiceId,
				...(command.target !== undefined ? { target: command.target } : {})
			};
		case 'assignMission':
			return {
				type: 'assignMission',
				characterId: command.characterId,
				missionId: command.missionId
			};
	}
}

function dispatch(state: GameState, command: GameCommand, content: Content): TransitionResult {
	switch (command.type) {
		case 'commitTurn':
			return commitTurn(state, command, content);
		case 'chooseEvent':
			return chooseEvent(state, command, content);
		case 'assignMission':
			return assignMission(state, command, content);
		default:
			return reject(state, {
				code: 'unknown_command',
				message: `Commande inconnue : ${String((command as { type?: unknown }).type)}.`,
				issues: []
			});
	}
}
