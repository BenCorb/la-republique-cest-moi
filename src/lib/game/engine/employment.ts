/**
 * Emploi du joueur (B-10, décision D-05 du playtest B-02).
 *
 * - Une offre se prend au mi-temps ou au plein temps (temps réservé chaque
 *   trimestre comme un mandat, salaire fixe et certain), ou telle quelle pour un
 *   emploi de complaisance (peu de temps, gros salaire, fait d'emploi fictif).
 * - Préavis d'un trimestre : une offre signée en T commence en T+1 ; une
 *   démission signée en T laisse travailler T, le joueur est libre en T+1.
 * - Au plus un emploi en cours ou à venir ; jamais au gouvernement : une
 *   nomination y met fin immédiatement (décision déléguée de D-05).
 * - Salaire versé à l'étape 3 bis, après les indemnités, sans reversement au
 *   parti ; un emploi de complaisance inscrit un fait au premier trimestre
 *   travaillé puis tous les `sinecureFactEveryTurns`.
 *
 * Fonctions pures, sans aléa : la prévision et la résolution les partagent.
 */
import type { Content, JobDefinition, JobSchedule, Resources } from '../content/types.ts';
import type { Turn } from './calendar.ts';
import { activeMandates, reservedTime } from './career.ts';
import { evaluateCondition, type ConditionContext } from './conditions.ts';
import { factInstanceId } from './justice.ts';
import type { EmploymentRecord, Fact, JobRecord, MandateInstance, PlayerState } from './state.ts';

/** Emploi exercé au trimestre `turn` (préavis compris), sinon `null`. */
export function activeJob(player: Pick<PlayerState, 'jobs'>, turn: Turn): JobRecord | null {
	return (
		player.jobs.find(
			(job) => job.startTurn <= turn && (job.endTurn === null || job.endTurn >= turn)
		) ?? null
	);
}

/** Emploi en cours ou à venir après `turn` (celui qui occupera T+1), sinon `null`. */
export function upcomingJob(player: Pick<PlayerState, 'jobs'>, turn: Turn): JobRecord | null {
	return player.jobs.find((job) => job.endTurn === null || job.endTurn > turn) ?? null;
}

/** Temps réservé chaque trimestre par un emploi. */
export function jobTime(job: Pick<JobRecord, 'jobId' | 'schedule'>, content: Content): number {
	const rules = content.wealth.employment;
	switch (job.schedule) {
		case 'half':
			return rules.halfTimePerTurn;
		case 'full':
			return rules.fullTimePerTurn;
		case 'sinecure':
			return content.jobs[job.jobId]?.sinecure?.timePerTurn ?? 0;
	}
}

/** Salaire net d'un trimestre, arrondi à l'euro pour le mi-temps. */
export function jobSalaryCents(
	job: Pick<JobRecord, 'jobId' | 'schedule'>,
	content: Content
): number {
	const salary = content.jobs[job.jobId]?.salaryCents ?? 0;
	if (job.schedule !== 'half') return salary;
	const rules = content.wealth.employment;
	const share = Math.round((salary * rules.halfTimeSalaryPercent) / 100 / 100) * 100;
	return Math.min(salary, Math.max(share, rules.halfTimeMinSalaryCents));
}

/** Temps réservé par l'emploi exercé au trimestre `turn`. */
export function employmentTime(
	player: Pick<PlayerState, 'jobs'>,
	turn: Turn,
	content: Content
): number {
	const job = activeJob(player, turn);
	return job ? jobTime(job, content) : 0;
}

/** Régimes proposés par une offre : mi-temps et plein temps, ou complaisance. */
export function jobSchedules(job: JobDefinition): readonly JobSchedule[] {
	return job.sinecure ? ['sinecure'] : ['half', 'full'];
}

/** Le joueur exerce une fonction gouvernementale (mandat `endsWithGovernment`). */
export function inGovernment(mandates: readonly MandateInstance[], content: Content): boolean {
	return activeMandates(mandates).some(
		(mandate) => content.mandates[mandate.mandateId]?.endsWithGovernment === true
	);
}

/** L'offre est faite au joueur (engagement, origine, parcours). */
export function jobOffered(job: JobDefinition, context: ConditionContext): boolean {
	return job.requires === undefined || evaluateCondition(context, job.requires);
}

/**
 * Raison pour laquelle le joueur ne peut pas prendre cette offre à ce régime ce
 * trimestre, ou `null`. Lue sur l'état de travail du plan : une démission
 * signée plus haut libère la place.
 */
export function takeJobIssue(
	jobId: string,
	schedule: JobSchedule,
	context: ConditionContext,
	content: Content
): string | null {
	const job = content.jobs[jobId];
	if (!job) return 'offre d’emploi inconnue';
	if (!jobSchedules(job).includes(schedule)) {
		return job.sinecure
			? 'cet emploi ne se prend pas à mi-temps ni à plein temps'
			: 'ce n’est pas un emploi de complaisance';
	}
	if (inGovernment(context.mandates, content)) return 'un membre du gouvernement n’a pas d’emploi';
	if (upcomingJob(context.player, context.turn)) {
		return 'vous avez déjà un emploi : donnez d’abord votre démission';
	}
	if (!jobOffered(job, context)) return `offre réservée : ${job.offeredTo}`;
	const time = jobTime({ jobId, schedule }, content);
	if (reservedTime(context.mandates, content) + time > content.balance.timeBudgetPerTurn) {
		return `vos mandats ne laissent pas ${time} points par trimestre`;
	}
	return null;
}

/** Raison pour laquelle le joueur ne peut pas démissionner ce trimestre, ou `null`. */
export function leaveJobIssue(player: Pick<PlayerState, 'jobs'>, turn: Turn): string | null {
	const job = upcomingJob(player, turn);
	if (!job) return 'vous n’avez pas d’emploi';
	if (job.startTurn > turn) return 'cet emploi n’a pas commencé : annulez plutôt la signature';
	return null;
}

/** Prise d'une offre signée en `turn` : l'emploi commence au trimestre suivant. */
export function takeJob(
	player: PlayerState,
	jobId: string,
	schedule: JobSchedule,
	turn: Turn
): PlayerState {
	return {
		...player,
		jobs: [...player.jobs, { jobId, schedule, startTurn: turn + 1, endTurn: null, endReason: null }]
	};
}

/** Démission signée en `turn` : dernier trimestre travaillé (préavis). */
export function leaveJob(player: PlayerState, turn: Turn): PlayerState {
	return {
		...player,
		jobs: player.jobs.map((job) =>
			job.endTurn === null && job.startTurn <= turn
				? { ...job, endTurn: turn, endReason: 'resigned' as const }
				: job
		)
	};
}

/**
 * Nomination au gouvernement : l'emploi s'arrête avant le trimestre `turn`, où
 * la fonction s'exerce ; un emploi qui n'avait pas commencé est retiré.
 */
export function endJobsForGovernment(
	player: PlayerState,
	mandates: readonly MandateInstance[],
	turn: Turn,
	content: Content
): PlayerState {
	if (!inGovernment(mandates, content)) return player;
	if (!player.jobs.some((job) => job.endTurn === null || job.endTurn >= turn)) return player;
	return {
		...player,
		jobs: player.jobs.flatMap((job): JobRecord[] => {
			if (job.endTurn !== null && job.endTurn < turn) return [job];
			if (job.startTurn >= turn) return [];
			return [{ ...job, endTurn: turn - 1, endReason: 'government' }];
		})
	};
}

/** Faut-il inscrire un fait d'emploi fictif ce trimestre ? */
export function sinecureFactDue(job: JobRecord, turn: Turn, content: Content): boolean {
	return (
		job.schedule === 'sinecure' &&
		(turn - job.startTurn) % content.wealth.employment.sinecureFactEveryTurns === 0
	);
}

/**
 * Étape 3 bis (après les indemnités) : salaire de l'emploi exercé pendant `turn`
 * sur l'argent personnel ; fait d'emploi fictif dû d'un emploi de complaisance.
 */
export function resolveEmployment(
	resources: Resources,
	player: Pick<PlayerState, 'jobs'>,
	facts: readonly Fact[],
	turn: Turn,
	content: Content
): { resources: Resources; record: EmploymentRecord | null; fact: Fact | null } {
	const job = activeJob(player, turn);
	if (!job) return { resources, record: null, fact: null };
	const salary = jobSalaryCents(job, content);
	const severity = content.jobs[job.jobId]?.sinecure?.severity ?? 1;
	const fact: Fact | null = sinecureFactDue(job, turn, content)
		? {
				factId: factInstanceId(facts.length + 1),
				offenseId: content.wealth.employment.sinecureOffense,
				turn,
				severity,
				divertedCents: salary * content.wealth.employment.sinecureFactEveryTurns,
				authorId: null,
				accompliceIds: [],
				eventId: job.jobId
			}
		: null;
	return {
		resources: { ...resources, personalCashCents: resources.personalCashCents + salary },
		record: {
			jobId: job.jobId,
			schedule: job.schedule,
			salaryCents: salary,
			factId: fact?.factId ?? null
		},
		fact
	};
}
