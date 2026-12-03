/**
 * Sonde d'équilibrage (passe globale du 1er décembre 2026) : carrières seedées
 * par stratégie et par parti imposé (grands et petits partis), relevés à 4, 10,
 * 20 et 30 ans de carrière (argent, budget, influence, appareil, popularité,
 * mandat), investitures, montée et durée, flux d'argent des quatre premières années.
 *
 * Usage : npm run balance:probe -- [carrières par profil] [graine] [profils séparés par des virgules] [--json]
 * Exemple : npm run balance:probe -- 30 bal ambitious,mixed-ps
 */
import { loadContentFromFiles } from '../src/lib/game/content/load-node.ts';
import {
	chooseSimulationDecision,
	chooseSimulationPlan,
	estimateActiveMinutes,
	type SimulationStrategy
} from '../src/lib/game/simulation/index.ts';
import {
	accelerationAlerts,
	chooseEventCommand,
	commitTurn,
	createGame,
	describePendingEvent,
	hashSeed,
	previewPlan,
	transition,
	type GameState,
	type PlanStep
} from '../src/lib/game/engine/index.ts';
import type { Content } from '../src/lib/game/content/types.ts';

interface ProbeConfig {
	readonly name: string;
	readonly strategy: SimulationStrategy;
	/** Parti imposé à la première adhésion ; `undefined` : choix de la stratégie. */
	readonly party?: string;
}

const CONFIGS: readonly ProbeConfig[] = [
	{ name: 'prudent', strategy: 'prudent' },
	{ name: 'patrimonial', strategy: 'patrimonial' },
	{ name: 'ambitious', strategy: 'ambitious' },
	{ name: 'mixed', strategy: 'mixed' },
	{ name: 'random', strategy: 'random-valid' },
	{ name: 'ambitious-pcf', strategy: 'ambitious', party: 'party.pcf' },
	{ name: 'ambitious-udf', strategy: 'ambitious', party: 'party.udf' },
	{ name: 'mixed-ps', strategy: 'mixed', party: 'party.ps' },
	{ name: 'mixed-lvd', strategy: 'mixed', party: 'party.lvd' }
];

const CHECKPOINTS = [16, 40, 80, 120];

interface Snapshot {
	cash: number;
	budget: number;
	influence: number;
	apparatus: number;
	popularity: number;
	rank: number;
	partyRank: string;
	employed: boolean;
	lifestyle: string;
}

function snapshot(state: GameState, content: Content): Snapshot {
	const active = state.mandates.filter((mandate) => mandate.status === 'active');
	return {
		cash: Math.round(state.resources.personalCashCents / 100),
		budget: Math.round(state.resources.politicalBudgetCents / 100),
		influence: state.resources.influence,
		apparatus: state.player.supports['support.apparatus'] ?? 0,
		popularity: state.player.popularity,
		rank: Math.max(0, ...active.map((mandate) => content.mandates[mandate.mandateId]?.rank ?? 0)),
		partyRank: state.player.partyCareer?.rank ?? (state.player.partyId ? 'member' : 'none'),
		employed: state.player.jobs.some(
			(job) => job.startTurn <= state.turn && (job.endTurn === null || job.endTurn >= state.turn)
		),
		lifestyle: state.player.lifestyle
	};
}

function run(seed: string, config: ProbeConfig, content: Content) {
	let state = createGame(
		{
			seed,
			origin: content.originIds[hashSeed(`${seed}:origine`) % content.originIds.length]!,
			engagement:
				content.engagementIds[hashSeed(`${seed}:engagement`) % content.engagementIds.length]!,
			region: content.regionIds[hashSeed(`${seed}:region`) % content.regionIds.length]!
		},
		content
	);
	const start = state.turn;
	const snapshots: Record<number, Snapshot> = {};
	let decisions = 0;
	let alerts = 0;
	let active = new Set<string>();
	let error: string | null = null;
	const joinId = content.actionIds.find((id) => content.actions[id]?.target === 'party')!;
	while (state.end === null && state.turn - start < 400 && !error) {
		let plan = chooseSimulationPlan(state, config.strategy, seed, content);
		if (config.party && state.player.affiliations.length === 0) {
			const forced: PlanStep = { kind: 'action', id: joinId, target: config.party };
			const steps = [forced, ...plan.steps.filter((step) => step.id !== joinId)];
			if (previewPlan(state, { steps }, content).valid) plan = { steps };
		}
		const found = accelerationAlerts(state, plan, content);
		if (found.some((alert) => !active.has(alert.id))) alerts += 1;
		active = new Set(found.map((alert) => alert.id));
		const next = transition(state, commitTurn(plan), content);
		if (!next.ok) {
			error = next.error.message;
			break;
		}
		state = next.state;
		while (state.phase === 'decision') {
			const view = describePendingEvent(state, content)!;
			const choice = chooseSimulationDecision(
				view,
				config.strategy,
				seed,
				state.turn,
				content.balance.government.appointmentEvent
			)!;
			const chosen = transition(
				state,
				chooseEventCommand(view.instanceId, choice.id, choice.targets[0]),
				content
			);
			if (!chosen.ok) {
				error = chosen.error.message;
				break;
			}
			state = chosen.state;
			decisions += 1;
		}
		const elapsed = state.turn - start;
		if (CHECKPOINTS.includes(elapsed)) snapshots[elapsed] = snapshot(state, content);
	}
	const quarters = state.history.flatMap((entry) =>
		entry.type === 'turn.resolved' ? [entry] : []
	);
	const firstTurn = (filter: (mandateId: string) => boolean): number | null => {
		const turns = state.mandates
			.filter((mandate) => filter(mandate.mandateId))
			.map((mandate) => mandate.startTurn - start);
		return turns.length ? Math.min(...turns) : null;
	};
	const rankOf = (id: string) => content.mandates[id]?.rank ?? 0;
	// Flux des quatre premières années par source (budget politique, argent personnel), en euros.
	const flows: Record<string, { budget: number; cash: number }> = {};
	const flow = (key: string, resource: string, delta: number) => {
		if (resource !== 'politicalBudgetCents' && resource !== 'personalCashCents') return;
		const entry = (flows[key] ??= { budget: 0, cash: 0 });
		entry[resource === 'politicalBudgetCents' ? 'budget' : 'cash'] += Math.round(delta / 100);
	};
	for (const entry of quarters) {
		if (entry.turn - start >= 16) continue;
		for (const step of entry.steps)
			for (const change of step.changes) flow(`step:${step.id}`, change.resource, change.delta);
		for (const change of entry.economy.changes) flow('economy', change.resource, change.delta);
		for (const change of entry.mandates.changes) flow('mandates', change.resource, change.delta);
		if (entry.employment) flow('employment', 'personalCashCents', entry.employment.salaryCents);
		flow('family inheritance', 'personalCashCents', entry.family?.inheritance ?? 0);
		flow('family income', 'personalCashCents', entry.family?.familyIncome ?? 0);
		flow('family children', 'personalCashCents', entry.family?.childCosts ?? 0);
		flow('party grant', 'politicalBudgetCents', entry.finance.grantCents);
		flow('party rebate', 'personalCashCents', -entry.finance.rebateCents);
		for (const change of entry.staff?.payroll ?? [])
			flow('staff pay', change.resource, change.delta);
		for (const item of entry.staff?.production ?? [])
			for (const change of item.changes ?? []) flow('staff prod', change.resource, change.delta);
	}
	return {
		earlyFlows: flows,
		seed,
		config: config.name,
		origin: state.player.origin,
		error,
		turns: state.turn - start,
		age: Math.floor((state.turn - state.player.birthTurn) / 4),
		endCause: state.end
			? state.end.reason === 'death'
				? state.end.cause
				: state.end.reason
			: null,
		minutes: estimateActiveMinutes(state.turn - start, decisions, alerts),
		decisions,
		snapshots,
		final: snapshot(state, content),
		unpaidQuarters: quarters.filter((entry) => entry.economy.lifestyle.unpaid).length,
		employedQuarters: state.player.jobs.reduce(
			(total, job) =>
				total +
				Math.max(0, Math.min(job.endTurn ?? state.turn - 1, state.turn - 1) - job.startTurn + 1),
			0
		),
		investitures: {
			asked: state.investitures.length,
			granted: state.investitures.filter((request) => request.status === 'granted').length,
			refused: state.investitures.filter((request) => request.status === 'refused').length
		},
		campaigns: state.campaigns.length,
		won: state.campaigns.filter((campaign) => campaign.status === 'won').length,
		mandatesHeld: state.mandates.length,
		firstMandate: firstTurn(() => true),
		firstParliament: firstTurn((id) => rankOf(id) >= 40 && rankOf(id) < 50),
		firstGovernment: firstTurn((id) => content.mandates[id]?.endsWithGovernment === true),
		primeMinister: firstTurn((id) => id === 'mandate.prime_minister'),
		highest:
			[...state.mandates].sort((a, b) => rankOf(b.mandateId) - rankOf(a.mandateId))[0]?.mandateId ??
			null,
		partyRankPeak: quarters.some((entry) =>
			(entry.deadlines?.mandates ?? []).some(
				(change) => change.kind === 'partyRank' && change.rank === 'leader'
			)
		)
			? 'leader'
			: quarters.some((entry) =>
						(entry.deadlines?.mandates ?? []).some(
							(change) => change.kind === 'partyRank' && change.rank === 'cadre'
						)
				  )
				? 'cadre'
				: state.player.affiliations.length
					? 'member'
					: 'none'
	};
}

const content = loadContentFromFiles();
const args = process.argv.slice(2).filter((arg) => arg !== '--json');
const runs = Number(args[0] ?? 20);
const prefix = args[1] ?? 'probe';
const only = args[2];
const results: ReturnType<typeof run>[] = [];
for (const config of CONFIGS) {
	if (only && !only.split(',').includes(config.name)) continue;
	for (let index = 1; index <= runs; index += 1) {
		results.push(run(`${prefix}-${config.name}-${index}`, config, content));
	}
}

if (process.argv.includes('--json')) {
	process.stdout.write(JSON.stringify(results));
} else {
	const median = (values: readonly (number | null | undefined)[]): string => {
		const sorted = values
			.filter((value): value is number => typeof value === 'number')
			.sort((left, right) => left - right);
		return sorted.length ? String(sorted[Math.floor((sorted.length - 1) / 2)]) : '—';
	};
	const euros = (value: string): string =>
		value === '—' ? value : `${Math.round(Number(value) / 1000)} k€`;
	const lines: string[] = [];
	for (const name of [...new Set(results.map((result) => result.config))]) {
		const group = results.filter((result) => result.config === name);
		const count = (predicate: (result: (typeof group)[number]) => boolean): number =>
			group.filter(predicate).length;
		const asked = group.reduce((sum, result) => sum + result.investitures.asked, 0);
		const granted = group.reduce((sum, result) => sum + result.investitures.granted, 0);
		lines.push(
			`${name} (${group.length} carrières) : ${median(group.map((r) => r.minutes))} min, ${median(group.map((r) => r.turns))} trimestres, fin à ${median(group.map((r) => r.age))} ans, ${median(group.map((r) => r.decisions))} décisions ; erreurs ${count((r) => r.error !== null)}`,
			`  Parlement ${count((r) => r.firstParliament !== null)}, gouvernement ${count((r) => r.firstGovernment !== null)} (médiane ${median(group.map((r) => r.firstGovernment))} trimestres), Matignon ${count((r) => r.primeMinister !== null)} ; investitures accordées ${asked ? Math.round((granted * 100) / asked) : 0} % ; trimestres en emploi ${median(group.map((r) => r.employedQuarters))}`
		);
		for (const checkpoint of CHECKPOINTS) {
			const shots = group.flatMap((r) =>
				r.snapshots[checkpoint] ? [r.snapshots[checkpoint]] : []
			);
			if (!shots.length) continue;
			lines.push(
				`  ${checkpoint / 4} ans : argent ${euros(median(shots.map((s) => s.cash * 100)))}, budget ${euros(median(shots.map((s) => s.budget * 100)))}, influence ${median(shots.map((s) => s.influence))}, appareil ${median(shots.map((s) => s.apparatus))}, popularité ${median(shots.map((s) => s.popularity))}`
			);
		}
	}
	process.stdout.write(`${lines.join('\n')}\n`);
}
