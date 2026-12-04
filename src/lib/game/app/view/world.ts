/**
 * Projection du monde politique et des institutions (fiches partis-gouvernement-monde, institutions).
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Point d’entrée : `../view-model.ts`.
 */
import type { Content } from '../../content/types.ts';
import { INDICATOR_IDS } from '../../content/types.ts';
import type { GameState, PlanStep } from '../../engine/index.ts';
import {
	activationLabel,
	adoptionPercent,
	angerIndex,
	crisisRisk,
	partyShare,
	cohabitation,
	displayName,
	effectRange,
	eraAt,
	evaluateCondition,
	formatTurn,
	partyLedByPlayer,
	primeMinisterId,
	yearOf
} from '../../engine/index.ts';
import type { GaugeDescription } from '../format.ts';
import { INDICATOR_NAMES, describeAxisPosition, describeIndicator } from '../format.ts';
import { addability } from './agenda.ts';
import { seriesColor } from './candidacy.ts';
import { amounts, careerPartsOf, describeEffect, levelOf } from './shared.ts';

export interface IndicatorView {
	readonly id: string;
	readonly name: string;
	readonly gauge: GaugeDescription;
}

export interface PartyView {
	readonly id: string;
	readonly name: string;
	readonly acronym: string;
	readonly family: string;
	readonly description: string;
	/** Intentions de vote : part de la force du parti dans le total, en %. */
	readonly share: number;
	readonly leader: string;
	readonly positions: readonly string[];
	readonly governing: boolean;
	readonly member: boolean;
	/** Adhésion déjà prévue dans le plan. */
	readonly joinPlanned: boolean;
	readonly joinable: boolean;
	readonly joinReason: string | null;
}

export interface WorldView {
	readonly indicators: readonly IndicatorView[];
	/** Partis par intentions de vote décroissantes. */
	readonly parties: readonly PartyView[];
	readonly governingParty: string;
	/** Exécutif (P3-35) : président, Premier ministre, cohabitation, prochaine présidentielle. */
	readonly executive: {
		readonly president: string;
		readonly primeMinister: string;
		readonly cohabitation: boolean;
		readonly nextPresidential: string;
	};
	/** Situation du joueur : « Sans étiquette » ou « Membre du … depuis … ». */
	readonly affiliation: string;
	readonly partyAcronym: string | null;
	/** Couleur d'identité du parti du joueur (en-tête, playtest 0.3.0), `null` sans étiquette. */
	readonly partyColor: string | null;
	/** Action de départ du parti, si le joueur est encarté. */
	readonly leave: {
		readonly actionId: string;
		readonly planned: boolean;
		readonly addable: boolean;
		readonly reason: string | null;
	} | null;
	/** Action d'adhésion (ciblée) du catalogue, si elle existe. */
	readonly joinActionId: string | null;
	readonly joinTimeCost: number;
	readonly joinCosts: readonly string[];
	/** Époque en cours (P3-07). */
	readonly era: { readonly label: string; readonly description: string };
	/** Institutions modifiables (P3-05). */
	readonly institutions: InstitutionsView;
	/** Courbe des intentions de vote (B-23). */
	readonly polls: PollCurveView;
	/** Conjoncture : grande crise, colère, risque flou, extrême droite (B-25). */
	readonly crisis: CrisisView;
}

/** Niveau d'alerte, du plus calme au plus tendu (couleur de la carte). */
export type AlertLevel = 'calm' | 'worry' | 'alarm';

/**
 * Conjoncture (B-25) : la grande crise en cours et son acte, l'indice de colère,
 * le risque de krach dit de façon floue (jamais en chiffres), les crises passées
 * et la question du cordon sanitaire.
 */
export interface CrisisView {
	readonly current: {
		readonly label: string;
		readonly description: string;
		/** Acte en cours : 1 krach, 2 récession, 3 reprise. */
		readonly step: 1 | 2 | 3;
		readonly actLabel: string;
		readonly since: string;
	} | null;
	/** Phrase floue sur le risque de krach, hors crise. */
	readonly outlook: string;
	readonly outlookLevel: AlertLevel;
	readonly anger: {
		readonly value: number;
		readonly label: string;
		readonly level: AlertLevel;
		/** La colère profite aux extrêmes ce trimestre. */
		readonly spilling: boolean;
	};
	readonly past: readonly { readonly key: string; readonly text: string }[];
	readonly farRight: {
		readonly acronym: string;
		readonly name: string;
		readonly share: number;
		/** Au-delà du seuil, cartes et événements proposent de rompre le cordon sanitaire. */
		readonly cordonQuestion: boolean;
	};
}

/** Seuil d'intentions de vote de l'extrême droite à partir duquel le cordon sanitaire est en question. */
export const CORDON_SHARE = 20;

const ACT_LABELS = { crash: 'Krach', recession: 'Récession', recovery: 'Reprise' } as const;
const ACT_STEPS = { crash: 1, recession: 2, recovery: 3 } as const;

/** Conjoncture (B-25), sans information cachée : le risque n'est dit qu'en trois niveaux. */
export function buildCrisis(state: GameState, content: Content): CrisisView {
	const { world } = state;
	const crises = world.crises;
	const balance = content.balance.crises;
	const current = crises.current;
	const definition = current
		? content.world.crises.find((crisis) => crisis.id === current.crisisId)
		: undefined;
	const risk = crisisRisk(crises, state.turn + 1, content);
	const outlookLevel: AlertLevel =
		risk >= balance.alarmPerMille ? 'alarm' : risk >= balance.worryPerMille ? 'worry' : 'calm';
	const anger = angerIndex(world.indicators, crises);
	const farRightId = content.world.crisisParties.farRight;
	const farRight = content.parties[farRightId];
	const share = partyShare(world, farRightId);
	return {
		current:
			current && definition
				? {
						label: definition.label,
						description: definition.description,
						step: ACT_STEPS[current.act],
						actLabel: ACT_LABELS[current.act],
						since: `depuis le ${formatTurn(current.startTurn)}`
					}
				: null,
		outlook: current
			? 'La crise occupe tous les économistes.'
			: outlookLevel === 'alarm'
				? 'Les économistes s’affolent : on parle de bulle, de krach, de fin du monde.'
				: outlookLevel === 'worry'
					? 'Les économistes s’inquiètent ; certains ont déjà écrit leur livre sur la crise.'
					: 'Les économistes sont sereins, ce qui inquiète un peu les historiens.',
		outlookLevel: current ? 'alarm' : outlookLevel,
		anger: {
			value: anger,
			label:
				anger >= 40
					? 'Explosive'
					: anger >= balance.angerThreshold
						? 'Vive'
						: anger >= 10
							? 'Montante'
							: 'Faible',
			level: anger >= 40 ? 'alarm' : anger >= balance.angerThreshold ? 'worry' : 'calm',
			spilling: anger >= balance.angerThreshold && balance.angerMaxPerTurn > 0
		},
		past: crises.history
			.filter((entry) => entry.endTurn !== null)
			.map((entry) => ({
				key: `${entry.crisisId}-${entry.startTurn}`,
				text: `${content.world.crises.find((crisis) => crisis.id === entry.crisisId)?.label ?? entry.crisisId} (${yearOf(entry.startTurn)}–${yearOf(entry.endTurn!)})`
			})),
		farRight: {
			acronym: farRight?.acronym ?? farRightId,
			name: farRight?.name ?? farRightId,
			share,
			cordonQuestion: share >= CORDON_SHARE
		}
	};
}

/** Courbe des intentions de vote depuis 2000 (B-23), un point par trimestre. */
export interface PollCurveView {
	/** Partis dans l'ordre du catalogue (couleur fixe par parti). */
	readonly parties: readonly {
		readonly id: string;
		readonly acronym: string;
		readonly name: string;
		readonly member: boolean;
		readonly governing: boolean;
		/** Dernière intention de vote, en %. */
		readonly latest: number;
	}[];
	readonly points: readonly {
		readonly turn: number;
		readonly label: string;
		readonly year: number;
		/** Sigle du parti au gouvernement. */
		readonly governing: string;
		readonly governingPartyId: string;
		readonly shares: Readonly<Record<string, number>>;
	}[];
	/** Changements de majorité depuis le début de la partie. */
	readonly alternances: number;
	/** Grandes crises (B-25), du krach à la fin de la reprise (`toTurn` nul : en cours). */
	readonly crises: readonly {
		readonly key: string;
		readonly label: string;
		readonly fromTurn: number;
		readonly toTurn: number | null;
	}[];
}

/** Réforme possible d'un paramètre : passage au niveau voisin. */
export interface ReformOptionView {
	readonly levelId: string;
	readonly label: string;
	readonly description: string;
	/** Effets pour le joueur si sa proposition est adoptée. */
	readonly effects: readonly string[];
	readonly planned: boolean;
	readonly addable: boolean;
	readonly reason: string | null;
}

export interface InstitutionParameterView {
	readonly parameterId: string;
	readonly label: string;
	readonly description: string;
	readonly currentLabel: string;
	readonly currentDescription: string;
	/** Échelle des niveaux, dans l'ordre du catalogue. */
	readonly levels: readonly {
		readonly levelId: string;
		readonly label: string;
		readonly current: boolean;
	}[];
	/** Réforme en attente, en clair, sinon `null`. */
	readonly pending: string | null;
	readonly options: readonly ReformOptionView[];
}

export interface InstitutionsView {
	readonly actionId: string | null;
	/** Chance d'adoption d'une proposition du joueur, s'il peut en déposer. */
	readonly adoptionPercent: number | null;
	/** Motif d'indisponibilité de la proposition (mandat manquant…), sinon `null`. */
	readonly lockedReason: string | null;
	readonly parameters: readonly InstitutionParameterView[];
	/** Réformes passées, de la plus récente à la plus ancienne. */
	readonly history: readonly { readonly key: string; readonly text: string }[];
}

export function buildWorld(
	state: GameState,
	plan: readonly PlanStep[],
	content: Content
): WorldView {
	const { world, player } = state;
	const total = content.partyIds.reduce(
		(sum, partyId) => sum + (world.parties[partyId]?.strength ?? 0),
		0
	);
	const joinActionId =
		content.actionIds.find((id) => content.actions[id]?.target === 'party') ?? null;
	const joinAction = joinActionId ? content.actions[joinActionId] : undefined;
	const leaveActionId =
		content.actionIds.find((id) =>
			content.actions[id]?.effects.some((effect) => effect.op === 'leaveParty')
		) ?? null;

	const parties: PartyView[] = content.partyIds.map((partyId) => {
		const definition = content.parties[partyId]!;
		const party = world.parties[partyId];
		const joinPlanned = plan.some(
			(step) => step.kind === 'action' && step.id === joinActionId && step.target === partyId
		);
		const join = joinActionId
			? addability(state, plan, { kind: 'action', id: joinActionId, target: partyId }, content)
			: { addable: false, reason: 'Aucune adhésion possible.' };
		return {
			id: partyId,
			name: definition.name,
			acronym: definition.acronym,
			family: definition.family,
			description: definition.description,
			share: total > 0 ? Math.round(((party?.strength ?? 0) * 100) / total) : 0,
			leader: state.characters[party?.leaderId ?? '']?.name ?? '—',
			positions: content.world.axes.map(
				(axis) =>
					`${axis.label} : ${describeAxisPosition(definition.positions[axis.id], axis.negativeLabel, axis.positiveLabel)}`
			),
			governing: partyId === world.governingPartyId,
			member: player.partyId === partyId,
			joinPlanned,
			joinable: join.addable,
			joinReason: join.reason
		};
	});
	parties.sort(
		(a, b) =>
			(world.parties[b.id]?.strength ?? 0) - (world.parties[a.id]?.strength ?? 0) ||
			content.partyIds.indexOf(a.id) - content.partyIds.indexOf(b.id)
	);

	const current = player.affiliations.at(-1);
	const memberParty = player.partyId ? content.parties[player.partyId] : undefined;
	const leave =
		player.partyId && leaveActionId
			? {
					actionId: leaveActionId,
					planned: plan.some((step) => step.kind === 'action' && step.id === leaveActionId),
					...(() => {
						const result = addability(state, plan, { kind: 'action', id: leaveActionId }, content);
						return { addable: result.addable, reason: result.reason };
					})()
				}
			: null;
	return {
		indicators: INDICATOR_IDS.map((id) => ({
			id,
			name: INDICATOR_NAMES[id],
			gauge: describeIndicator(id, world.indicators[id])
		})),
		parties,
		governingParty: content.parties[world.governingPartyId]?.name ?? world.governingPartyId,
		executive: (() => {
			const president = state.characters[world.president.characterId];
			const pmId = primeMinisterId(world);
			const pm = pmId ? state.characters[pmId] : undefined;
			const acronym = (partyId: string): string => content.parties[partyId]?.acronym ?? partyId;
			const playerLeads =
				partyLedByPlayer(state.player) === world.governingPartyId ||
				state.mandates.some(
					(mandate) => mandate.status === 'active' && mandate.mandateId === 'mandate.prime_minister'
				);
			return {
				president: `${president ? displayName(president) : 'Le président'} (${acronym(world.president.partyId)})`,
				primeMinister: playerLeads
					? state.mandates.some(
							(mandate) =>
								mandate.status === 'active' && mandate.mandateId === 'mandate.prime_minister'
						)
						? `vous (${acronym(world.governingPartyId)})`
						: `nommé par le président dans votre majorité (${acronym(world.governingPartyId)})`
					: `${pm ? displayName(pm) : '—'} (${acronym(world.governingPartyId)})`,
				cohabitation: cohabitation(world),
				nextPresidential: `Présidentielle au ${formatTurn(world.president.termEndTurn)}`
			};
		})(),
		affiliation:
			memberParty && current
				? `Membre du ${memberParty.name} depuis le ${formatTurn(current.fromTurn)}`
				: 'Sans étiquette',
		partyAcronym: memberParty?.acronym ?? null,
		partyColor: player.partyId ? seriesColor(player.partyId, content) : null,
		leave,
		joinActionId,
		joinTimeCost: joinAction?.timeCost ?? 0,
		joinCosts: joinAction ? amounts(joinAction.costs, -1) : [],
		era: (({ label, description }) => ({ label, description }))(eraAt(state.turn, content)),
		institutions: buildInstitutions(state, plan, content),
		polls: buildPollCurve(state, content),
		crisis: buildCrisis(state, content)
	};
}

/** Courbe des intentions de vote depuis le début de la partie (B-23). */
export function buildPollCurve(state: GameState, content: Content): PollCurveView {
	const { world, player } = state;
	const acronym = (partyId: string): string => content.parties[partyId]?.acronym ?? partyId;
	const points = world.polls.map((poll) => ({
		turn: poll.turn,
		label: formatTurn(poll.turn),
		year: yearOf(poll.turn),
		governing: acronym(poll.governingPartyId),
		governingPartyId: poll.governingPartyId,
		shares: poll.shares
	}));
	let alternances = 0;
	points.forEach((point, index) => {
		if (index > 0 && point.governingPartyId !== points[index - 1]!.governingPartyId)
			alternances += 1;
	});
	const latest = points.at(-1);
	return {
		parties: content.partyIds.map((partyId) => ({
			id: partyId,
			acronym: acronym(partyId),
			name: content.parties[partyId]?.name ?? partyId,
			member: player.partyId === partyId,
			governing: world.governingPartyId === partyId,
			latest: latest?.shares[partyId] ?? 0
		})),
		points,
		alternances,
		crises: world.crises.history.map((entry) => ({
			key: `${entry.crisisId}-${entry.startTurn}`,
			label:
				content.world.crises.find((crisis) => crisis.id === entry.crisisId)?.label ??
				entry.crisisId,
			fromTurn: entry.startTurn,
			toTurn: entry.endTurn
		}))
	};
}

const REFORM_STATUS_TEXT: Readonly<Record<string, string>> = {
	rejected: 'rejetée',
	scheduled: 'adoptée',
	enacted: 'en vigueur',
	proposed: 'proposée'
};

function buildInstitutions(
	state: GameState,
	plan: readonly PlanStep[],
	content: Content
): InstitutionsView {
	const actionId = content.actionIds.find((id) => content.actions[id]?.target === 'reform') ?? null;
	const action = actionId ? content.actions[actionId] : undefined;
	const conditionContext = {
		turn: state.turn,
		player: state.player,
		resources: state.resources,
		upgrades: state.upgrades,
		world: state.world,
		mandates: state.mandates,
		campaigns: state.campaigns,
		ballots: state.ballots,
		institutions: state.institutions,
		staff: state.staff,
		facts: state.facts,
		cases: state.cases,
		promises: state.promises,
		investitures: state.investitures,
		appointment: state.appointment
	};
	const allowed = !action?.requires || evaluateCondition(conditionContext, action.requires);
	const parameters = content.institutionParameterIds.flatMap(
		(parameterId): InstitutionParameterView[] => {
			const parameter = content.institutionParameters[parameterId];
			if (!parameter) return [];
			const currentId = state.institutions.parameters[parameterId] ?? parameter.startLevel;
			const current = parameter.levels.find((level) => level.id === currentId);
			const currentIndex = parameter.levels.findIndex((level) => level.id === currentId);
			const pendingReform = state.institutions.reforms.find(
				(reform) => reform.parameterId === parameterId && reform.status === 'scheduled'
			);
			const pending = pendingReform
				? `${pendingReform.origin === 'government' ? 'Décidé par le gouvernement' : 'Votre réforme a été adoptée'} : « ${levelOf(pendingReform.levelId, content)?.label ?? pendingReform.levelId} » au ${activationLabel(pendingReform.activationTurn ?? state.turn)}.`
				: null;
			const options = actionId
				? parameter.levels
						.filter((_level, index) => Math.abs(index - currentIndex) === 1)
						.map((level): ReformOptionView => {
							const step: PlanStep = { kind: 'action', id: actionId, target: level.id };
							const planned = plan.some(
								(entry) =>
									entry.kind === 'action' && entry.id === actionId && entry.target === level.id
							);
							const add = planned
								? { addable: false, reason: null }
								: addability(state, plan, step, content);
							return {
								levelId: level.id,
								label: level.label,
								description: level.description,
								effects: level.effects.map((effect) =>
									describeEffect(effectRange(effect), content)
								),
								planned,
								addable: add.addable,
								reason: allowed ? add.reason : null
							};
						})
				: [];
			return [
				{
					parameterId,
					label: parameter.label,
					description: parameter.description,
					currentLabel: current?.label ?? currentId,
					currentDescription: current?.description ?? '',
					levels: parameter.levels.map((level) => ({
						levelId: level.id,
						label: level.label,
						current: level.id === currentId
					})),
					pending,
					options
				}
			];
		}
	);
	const history = [...state.institutions.reforms].reverse().map((reform) => {
		const parameter =
			content.institutionParameters[reform.parameterId]?.label ?? reform.parameterId;
		const level = levelOf(reform.levelId, content)?.label ?? reform.levelId;
		const origin = reform.origin === 'government' ? 'gouvernement' : 'votre proposition';
		return {
			key: reform.reformId,
			text: `${formatTurn(reform.proposedTurn)} — ${parameter} : « ${level} » (${origin}, ${REFORM_STATUS_TEXT[reform.status] ?? reform.status})`
		};
	});
	return {
		actionId,
		adoptionPercent: allowed
			? adoptionPercent(state.player, state.world, careerPartsOf(state), content)
			: null,
		lockedReason: allowed ? null : (action?.unavailableReason ?? null),
		parameters,
		history
	};
}
