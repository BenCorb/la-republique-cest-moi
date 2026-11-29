/**
 * Projection de l'emploi (B-10, fiche patrimoine) : emploi en cours ou à venir,
 * démission, offres reçues selon le parcours et leurs régimes.
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Le risque d'un emploi de complaisance est dit en
 * mots, jamais en probabilité. Point d'entrée : `../view-model.ts`.
 */
import type { Content, JobSchedule } from '../../content/types.ts';
import type { ConditionContext, GameState, JobRecord, PlanStep } from '../../engine/index.ts';
import {
	formatTurn,
	jobOffered,
	jobSalaryCents,
	jobSchedules,
	jobTime,
	upcomingJob
} from '../../engine/index.ts';
import { formatMoney } from '../format.ts';
import { addability } from './agenda.ts';

/** Démarche d'emploi : étape à signer ou à annuler, possibilité, motif. */
export interface EmploymentStepView {
	readonly step: PlanStep;
	readonly label: string;
	readonly addable: boolean;
	readonly reason: string | null;
	readonly planned: boolean;
}

export interface JobOptionView extends EmploymentStepView {
	readonly schedule: JobSchedule;
	/** « Mi-temps », « Plein temps » ou « Complaisance ». */
	readonly scheduleLabel: string;
	readonly time: number;
	readonly salary: string;
}

export interface JobOfferView {
	readonly jobId: string;
	readonly label: string;
	readonly description: string;
	readonly offeredTo: string;
	readonly sinecure: boolean;
	readonly options: readonly JobOptionView[];
}

export interface CurrentJobView {
	readonly jobId: string;
	readonly label: string;
	readonly scheduleLabel: string;
	readonly time: number;
	readonly salary: string;
	readonly sinecure: boolean;
	/** « Depuis le T2 2003 », « À partir du T3 2003 » ou « Dernier trimestre (démission) ». */
	readonly status: string;
	/** L'emploi n'a pas encore commencé (signé au trimestre précédent). */
	readonly upcoming: boolean;
	/** Démission donnée : dernier trimestre travaillé (préavis). */
	readonly ending: boolean;
}

export interface EmploymentView {
	/** Emploi exercé ce trimestre ou à venir, `null` sans emploi. */
	readonly current: CurrentJobView | null;
	/** Démission (démarche), `null` sans emploi en cours ni signée. */
	readonly leave: EmploymentStepView | null;
	/** Offres reçues selon l'engagement, l'origine et le parcours, dans l'ordre du catalogue. */
	readonly offers: readonly JobOfferView[];
	/** Emploi signé ce trimestre (démarche du plan), sinon `null`. */
	readonly signedJobId: string | null;
	/** Fonction gouvernementale en cours : aucune offre. */
	readonly inGovernment: boolean;
	/** Emplois tenus auparavant, du plus récent au plus ancien. */
	readonly past: readonly { readonly key: string; readonly text: string }[];
}

export const SCHEDULE_LABELS: { readonly [K in JobSchedule]: string } = {
	half: 'Mi-temps',
	full: 'Plein temps',
	sinecure: 'Complaisance'
};

function takeActionId(schedule: JobSchedule, content: Content): string | null {
	return (
		content.actionIds.find((id) => {
			const employment = content.actions[id]?.employment;
			return employment?.kind === 'take' && employment.schedule === schedule;
		}) ?? null
	);
}

function stepView(
	state: GameState,
	plan: readonly PlanStep[],
	step: PlanStep,
	content: Content
): EmploymentStepView {
	const planned = plan.some(
		(entry) =>
			entry.kind === 'action' &&
			entry.id === step.id &&
			(step.kind !== 'action' || entry.target === step.target)
	);
	const check = planned ? null : addability(state, plan, step, content);
	return {
		step,
		label: content.actions[step.id]?.label ?? step.id,
		addable: check?.addable ?? false,
		reason: planned ? null : (check?.reason ?? null),
		planned
	};
}

function currentView(job: JobRecord, turn: number, content: Content): CurrentJobView {
	const definition = content.jobs[job.jobId];
	const upcoming = job.startTurn > turn;
	return {
		jobId: job.jobId,
		label: definition?.label ?? job.jobId,
		scheduleLabel: SCHEDULE_LABELS[job.schedule],
		time: jobTime(job, content),
		salary: formatMoney(jobSalaryCents(job, content)),
		sinecure: job.schedule === 'sinecure',
		status: upcoming
			? `À partir du ${formatTurn(job.startTurn)}`
			: job.endTurn === turn
				? 'Dernier trimestre : démission donnée, libre au trimestre suivant'
				: `Depuis le ${formatTurn(job.startTurn)}`,
		upcoming,
		ending: job.endTurn === turn
	};
}

export function buildEmployment(
	state: GameState,
	plan: readonly PlanStep[],
	content: Content
): EmploymentView {
	const job = upcomingJob(state.player, state.turn) ?? null;
	const ending = state.player.jobs.find(
		(entry) => entry.endTurn === state.turn && entry.startTurn <= state.turn
	);
	const shown = job ?? ending ?? null;
	const leaveId =
		content.actionIds.find((id) => content.actions[id]?.employment?.kind === 'leave') ?? null;
	const leaveSigned =
		leaveId !== null && plan.some((step) => step.kind === 'action' && step.id === leaveId);
	const leave =
		leaveId !== null && (leaveSigned || (job !== null && job.startTurn <= state.turn))
			? stepView(state, plan, { kind: 'action', id: leaveId }, content)
			: null;
	const signedJobId =
		plan.flatMap((step) =>
			step.kind === 'action' &&
			content.actions[step.id]?.employment?.kind === 'take' &&
			step.target !== undefined
				? [step.target]
				: []
		)[0] ?? null;

	const context: ConditionContext = state;
	const government = state.mandates.some(
		(mandate) =>
			mandate.status === 'active' &&
			content.mandates[mandate.mandateId]?.endsWithGovernment === true
	);
	const offers = government
		? []
		: content.jobIds.flatMap((jobId): JobOfferView[] => {
				const definition = content.jobs[jobId]!;
				if (shown?.jobId === jobId && signedJobId !== jobId) return [];
				if (!jobOffered(definition, context)) return [];
				const options = jobSchedules(definition).flatMap((schedule): JobOptionView[] => {
					const actionId = takeActionId(schedule, content);
					if (actionId === null) return [];
					const view = stepView(
						state,
						plan,
						{ kind: 'action', id: actionId, target: jobId },
						content
					);
					return [
						{
							...view,
							schedule,
							scheduleLabel: SCHEDULE_LABELS[schedule],
							time: jobTime({ jobId, schedule }, content),
							salary: formatMoney(jobSalaryCents({ jobId, schedule }, content))
						}
					];
				});
				return [
					{
						jobId,
						label: definition.label,
						description: definition.description,
						offeredTo: definition.offeredTo,
						sinecure: definition.sinecure !== undefined,
						options
					}
				];
			});

	const past = state.player.jobs
		.filter((entry) => entry.endTurn !== null && entry.endTurn < state.turn)
		.reverse()
		.map((entry, index) => ({
			key: `${entry.jobId}.${entry.startTurn}.${index}`,
			text: `${content.jobs[entry.jobId]?.label ?? entry.jobId} (${SCHEDULE_LABELS[entry.schedule].toLocaleLowerCase('fr')}), du ${formatTurn(entry.startTurn)} au ${formatTurn(entry.endTurn!)}${entry.endReason === 'government' ? ', quitté pour le gouvernement' : ''}`
		}));

	return {
		current: shown ? currentView(shown, state.turn, content) : null,
		leave,
		offers,
		signedJobId,
		inGovernment: government,
		past
	};
}
