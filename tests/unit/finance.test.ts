/**
 * Financement politique (B-09, D-04 et D-11) : dotation et reversement du parti,
 * rallonge, prêts de campagne et personnels, défaut de paiement, plafond des
 * dons, payer de sa poche. Catalogue réel : les barèmes validés par le créateur.
 */
import { describe, expect, it } from 'vitest';
import { loadContentFromFiles } from '../../src/lib/game/content/load-node.ts';
import {
	carryOverPlan,
	checkInvariants,
	chooseEventCommand,
	commitTurn,
	createGame,
	previewPlan,
	transition,
	type GameState,
	type PlanStep
} from '../../src/lib/game/engine/index.ts';
import {
	installmentCents,
	newLoan,
	partyGrantCents,
	partySize,
	pocketFact,
	rebateCents,
	resolveLoans,
	settleCampaignLoans
} from '../../src/lib/game/engine/finance.ts';
import type {
	Ballot,
	Campaign,
	Fact,
	MandateInstance,
	StaffMember
} from '../../src/lib/game/engine/state.ts';
import { gameStateSchema } from '../../src/lib/game/persistence/state-schema.ts';
import { SAVE_KEY, createEnvelope, exportSave } from '../../src/lib/game/persistence/index.ts';
import { GameController } from '../../src/lib/game/app/controller.ts';
import { buildFixedLines, fixedBalance } from '../../src/lib/game/app/view/shell.ts';

const content = loadContentFromFiles();
const rules = content.balance.finance;

function base(seed = 'financement'): GameState {
	return createGame({ seed }, content);
}

/** Joueur adhérent du parti `partyId`, rang donné, appui de l'appareil fixé. */
function member(
	state: GameState,
	partyId: string,
	rank: 'member' | 'cadre' | 'leader' = 'member',
	apparatus = 50
): GameState {
	return {
		...state,
		player: {
			...state.player,
			partyId,
			affiliations: [{ partyId, fromTurn: 0, toTurn: null }],
			partyCareer: {
				rank,
				rankSince: 0,
				nextCongressTurn: 6,
				bid: null,
				retryTurn: null,
				currents: { unity: 35, apparatus: 45, rupture: 20 },
				current: null,
				congressMove: null
			},
			supports: { ...state.player.supports, [content.balance.campaigns.apparatusGroup]: apparatus }
		}
	};
}

const deputy: MandateInstance = {
	instanceId: 'term.1',
	mandateId: 'mandate.deputy',
	startTurn: 0,
	access: 'election',
	status: 'active',
	endTurn: null,
	endReason: null,
	side: 'majority',
	portfolio: null
};

function commit(state: GameState, steps: PlanStep[] = []): GameState {
	const result = transition(state, commitTurn({ steps }), content);
	if (!result.ok) throw new Error(`${result.error.code} : ${JSON.stringify(result.error.issues)}`);
	return settle(result.state);
}

/** Répond aux décisions bloquantes par le premier choix accepté, comme le simulateur. */
function settle(state: GameState): GameState {
	let current = state;
	while (current.phase === 'decision') {
		const pending = current.events.pending[0]!;
		const definition = content.events[pending.eventId];
		const choices = definition && 'choices' in definition ? definition.choices : [];
		const next = choices
			.map((choice) =>
				transition(current, chooseEventCommand(pending.instanceId, choice.id), content)
			)
			.find((result) => result.ok);
		if (!next?.ok) throw new Error(`aucun choix possible : ${pending.eventId}`);
		current = next.state;
	}
	return current;
}

/** Dernier trimestre résolu (un événement répondu ensuite le suit au journal). */
const lastEntry = (state: GameState) => {
	const entry = state.history.findLast((candidate) => candidate.type === 'turn.resolved');
	if (entry?.type !== 'turn.resolved') throw new Error('trimestre attendu');
	return entry;
};

const running = (overrides: Partial<Campaign> = {}): Campaign => ({
	campaignId: 'campaign.1',
	ballotId: 'ballot.1',
	electionId: 'election.legislative',
	declaredTurn: 0,
	partyId: 'party.ps',
	invested: true,
	preparation: 0,
	advanceCents: 0,
	opponentId: null,
	status: 'running',
	playerPercent: null,
	reason: null,
	role: 'head',
	listRank: 1,
	resultTurn: null,
	...overrides
});

describe('dotation du parti et reversement (D-11)', () => {
	it('classe les partis par taille selon les intentions de vote', () => {
		const world = base().world;
		expect(partySize('party.ps', world, content)).toBe(2);
		expect(partySize('party.udf', world, content)).toBe(1);
		expect(partySize('party.cpna', world, content)).toBe(0);
	});

	it('verse une dotation selon la taille et la place, doublée en campagne investie', () => {
		const state = base();
		const grant = (
			partyId: string,
			rank: 'member' | 'cadre' | 'leader',
			campaigns: Campaign[] = []
		) => partyGrantCents(member(state, partyId, rank).player, campaigns, state.world, content);
		expect(grant('party.cpna', 'member')).toBe(0);
		expect(grant('party.udf', 'member')).toBe(50_000);
		expect(grant('party.ps', 'member')).toBe(100_000);
		expect(grant('party.ps', 'cadre')).toBe(500_000);
		expect(grant('party.ps', 'leader')).toBe(1_500_000);
		expect(grant('party.cpna', 'leader')).toBe(400_000);
		expect(grant('party.ps', 'member', [running()])).toBe(200_000);
		// Ni dissident (sans investiture) ni candidature d'un autre parti.
		expect(grant('party.ps', 'member', [running({ invested: false })])).toBe(100_000);
		expect(grant('party.ps', 'member', [running({ partyId: 'party.rpr' })])).toBe(100_000);
		expect(partyGrantCents(state.player, [], state.world, content)).toBe(0);
	});

	it('prélève le reversement selon le taux du parti, rien sans parti', () => {
		expect(rebateCents(1_500_000, 'party.pcf', content)).toBe(900_000);
		expect(rebateCents(1_500_000, 'party.ps', content)).toBe(150_000);
		expect(rebateCents(1_500_000, 'party.rpr', content)).toBe(75_000);
		expect(rebateCents(1_500_000, null, content)).toBe(0);
	});

	it('crédite la dotation avant les salaires et journalise dotation et reversement', () => {
		const joined = member(base(), 'party.pcf');
		// Petit parti (sans dotation) quelle que soit la force de départ tirée (B-23).
		const pcf = joined.world.parties['party.pcf']!;
		const state = {
			...joined,
			world: {
				...joined.world,
				parties: { ...joined.world.parties, 'party.pcf': { ...pcf, strength: 5 } }
			},
			mandates: [deputy]
		};
		const before = state.resources;
		const preview = previewPlan(state, { steps: [] }, content);
		const next = commit(state);
		const finance = lastEntry(next).finance;
		expect(finance).toMatchObject({
			partyId: 'party.pcf',
			grantCents: 0,
			rebateCents: 900_000
		});
		// La prévision annonce exactement la résolution (aucun aléa ici).
		for (const resource of ['politicalBudgetCents', 'personalCashCents'] as const) {
			const range = preview.resourceChanges[resource];
			expect(range.min).toBe(range.max);
		}
		expect(next.resources.personalCashCents - before.personalCashCents).toBe(
			preview.resourceChanges.personalCashCents.min
		);
		expect(checkInvariants(next)).toEqual([]);
	});
});

describe('rallonge du parti (D-11)', () => {
	const step: PlanStep = { kind: 'action', id: 'party.request_top_up' };

	it('est refusée sans parti, sans appui de l’appareil, ou trop tôt', () => {
		const alone = previewPlan(base(), { steps: [step] }, content);
		expect(alone.issues[0]).toMatchObject({ code: 'refused' });
		expect(alone.issues[0]?.message).toContain('appartenir à un parti');
		const weak = previewPlan(member(base(), 'party.ps', 'member', 10), { steps: [step] }, content);
		expect(weak.issues[0]?.message).toContain('l’appareil');
		const recent = member(base(), 'party.ps');
		const early = previewPlan(
			{ ...recent, finance: { ...recent.finance, lastTopUpTurn: 0 }, turn: 3 },
			{ steps: [step] },
			content
		);
		expect(early.issues[0]?.message).toContain('tous les 4 trimestres');
	});

	it('verse une dotation (au moins 1 000 €), coûte de l’appui et ouvre un délai', () => {
		const state = member(base(), 'party.ps');
		const next = commit(state, [step]);
		const record = lastEntry(next).steps[0]!;
		expect(record.changes).toEqual([{ resource: 'politicalBudgetCents', delta: 100_000 }]);
		expect(next.finance.lastTopUpTurn).toBe(0);
		expect(previewPlan(next, { steps: [step] }, content).issues[0]?.code).toBe('refused');
		const leader = member(base(), 'party.ps', 'leader');
		const granted = commit(leader, [step]);
		expect(lastEntry(granted).steps[0]!.changes).toEqual([
			{ resource: 'politicalBudgetCents', delta: 1_500_000 }
		]);
	});
});

describe('prêt personnel (D-11)', () => {
	const loan = (size: 'small' | 'medium' | 'large'): PlanStep => ({
		kind: 'action',
		id: `loans.personal_${size}`
	});

	it('exige une indemnité ou un patrimoine double, un seul prêt à la fois', () => {
		const poor = base();
		expect(previewPlan(poor, { steps: [loan('small')] }, content).issues[0]).toMatchObject({
			code: 'refused'
		});
		const elected = { ...poor, mandates: [deputy] };
		expect(previewPlan(elected, { steps: [loan('large')] }, content).valid).toBe(true);
		const rich = { ...poor, resources: { ...poor.resources, personalCashCents: 2_000_000 } };
		expect(previewPlan(rich, { steps: [loan('small')] }, content).valid).toBe(true);
		expect(previewPlan(rich, { steps: [loan('medium')] }, content).valid).toBe(false);
		const indebted = commit(elected, [loan('small')]);
		expect(previewPlan(indebted, { steps: [loan('small')] }, content).issues[0]?.message).toContain(
			'déjà en cours'
		);
	});

	it('se rembourse en huit échéances à partir du trimestre suivant', () => {
		let state = commit({ ...base(), mandates: [deputy] }, [loan('medium')]);
		const taken = state.finance.loans[0]!;
		expect(taken).toMatchObject({
			kind: 'personal',
			principalCents: 3_000_000,
			status: 'repaying'
		});
		expect(taken.installmentCents).toBe(installmentCents(3_000_000, 175, 8));
		expect(taken.installmentCents).toBe(405_200);
		expect(lastEntry(state).finance.loans).toEqual([]);
		for (let quarter = 0; quarter < 8; quarter += 1) state = commit(state);
		expect(state.finance.loans[0]).toMatchObject({ status: 'repaid', balanceCents: 0 });
		const paid = state.history.flatMap((entry) =>
			entry.type === 'turn.resolved' ? entry.finance.loans.map((line) => line.paidCents) : []
		);
		expect(paid).toHaveLength(8);
		expect(paid.reduce((sum, cents) => sum + cents, 0)).toBeGreaterThan(3_000_000);
		expect(checkInvariants(state)).toEqual([]);
		expect(gameStateSchema.safeParse(JSON.parse(JSON.stringify(state))).success).toBe(true);
	});
});

describe('défaut de paiement (D-11)', () => {
	it('ajoute une pénalité, du stress et de la défiance, puis saisit le bien le moins cher', () => {
		const start = base();
		let finance = newLoan(
			start.finance,
			'personal',
			'loans.personal_small',
			null,
			1_000_000,
			0,
			content
		);
		const upgrades = [
			{
				instanceId: 'upgrade.1',
				upgradeId: 'wealth.country_house',
				acquiredTurn: 0,
				valueCents: 20_000_000
			},
			{
				instanceId: 'upgrade.2',
				upgradeId: 'wealth.city_flat',
				acquiredTurn: 0,
				valueCents: 15_000_000
			}
		].filter((owned) => content.upgrades[owned.upgradeId]?.asset !== undefined);
		expect(upgrades).toHaveLength(2);
		let parts: Parameters<typeof resolveLoans>[0] = {
			resources: { ...start.resources, personalCashCents: 0 },
			player: start.player,
			world: start.world,
			upgrades,
			finance
		};
		const group = rules.default.supportGroup;
		const support = start.player.supports[group] ?? 0;
		for (let turn = 1; turn <= 2; turn += 1) {
			const result = resolveLoans(parts, turn, content);
			expect(result.record.loans[0]).toMatchObject({ defaulted: true, paidCents: 0 });
			expect(result.record.loans[0]!.penaltyCents).toBeGreaterThan(0);
			expect(result.record.seized).toEqual([]);
			parts = result;
		}
		expect(parts.player.stress).toBe(Math.min(100, start.player.stress + 2 * rules.default.stress));
		expect(parts.player.supports[group]).toBeLessThan(support);
		finance = parts.finance;
		expect(finance.loans[0]!.defaults).toBe(2);
		const third = resolveLoans(parts, 3, content);
		expect(third.record.seized).toEqual([
			expect.objectContaining({ loanId: 'loan.1', instanceId: 'upgrade.2' })
		]);
		expect(third.upgrades.map((owned) => owned.instanceId)).toEqual(['upgrade.1']);
		expect(third.finance.loans[0]).toMatchObject({ status: 'repaid', defaults: 0 });
		// Le reste de la vente revient à l'argent personnel.
		expect(third.resources.personalCashCents).toBeGreaterThan(0);
	});
});

describe('prêt de campagne (D-11)', () => {
	const step: PlanStep = { kind: 'action', id: 'campaign.bank_loan', target: 'campaign.1' };

	it('est refusé sans chance de 5 % ni patrimoine, et hors des élections remboursées', () => {
		const state = { ...base(), campaigns: [running({ partyId: null, invested: false })] };
		const preview = previewPlan(state, { steps: [step] }, content);
		// Un indépendant inconnu : la banque doute, et le patrimoine ne couvre pas 27 000 €.
		expect(preview.issues[0]).toMatchObject({ code: 'refused' });
		const senate = {
			...state,
			campaigns: [running({ electionId: 'election.senatorial' })]
		};
		expect(previewPlan(senate, { steps: [step] }, content).issues[0]?.message).toContain(
			'aucun remboursement public'
		);
		const rich = { ...state, resources: { ...state.resources, personalCashCents: 3_000_000 } };
		expect(previewPlan(rich, { steps: [step] }, content).valid).toBe(true);
	});

	it('verse le remboursement attendu, puis est soldé par le remboursement public', () => {
		const state = {
			...base(),
			resources: { ...base().resources, personalCashCents: 3_000_000 },
			campaigns: [running({ partyId: null, invested: false })]
		};
		const preview = previewPlan(state, { steps: [step] }, content);
		expect(preview.steps[0]?.effects).toContainEqual(
			expect.objectContaining({ resource: 'politicalBudgetCents', min: 2_700_000 })
		);
		const loan = newLoan(state.finance, 'campaign', step.id, 'campaign.1', 2_700_000, 0, content)
			.loans[0]!;
		expect(loan).toMatchObject({ balanceCents: 2_754_000, status: 'awaiting_refund' });
		// Battu sous 5 % : rien n'est remboursé, la dette passe en échéances.
		const ballot = { ballotId: 'ballot.1', report: null } as unknown as Ballot;
		const lost = settleCampaignLoans(
			{ ...state.finance, loans: [loan], nextLoanNumber: 2 },
			{ ...state.resources, politicalBudgetCents: 0 },
			[running({ status: 'lost' })],
			[ballot],
			4,
			content
		);
		expect(lost.refunds).toEqual([]);
		expect(lost.finance.loans[0]).toMatchObject({ status: 'repaying', balanceCents: 2_754_000 });
		expect(lost.finance.loans[0]!.installmentCents).toBe(installmentCents(2_754_000, 150, 8));
		// Encore en campagne : rien ne bouge.
		const pending = settleCampaignLoans(
			{ ...state.finance, loans: [loan], nextLoanNumber: 2 },
			state.resources,
			[running()],
			[ballot],
			4,
			content
		);
		expect(pending.finance.loans[0]).toEqual(loan);
	});
});

describe('dons légaux (D-04)', () => {
	it('plafonne les dons à 7 500 € par an, tous formats confondus', () => {
		expect(content.actionFamilies['family.donation']?.annualCap?.amount).toBe(750_000);
		const rich = {
			...base(),
			resources: { ...base().resources, personalCashCents: 5_000_000 },
			player: { ...base().player, activists: 200 }
		};
		const major: PlanStep = { kind: 'action', id: 'personal.donate_major' };
		const next = commit(rich, [major]);
		const again = previewPlan(
			next,
			{ steps: [{ kind: 'action', id: 'personal.donate' }] },
			content
		);
		expect(again.issues[0]).toMatchObject({ code: 'annual_cap' });
	});
});

describe('payer de sa poche (D-04)', () => {
	const leaflets: PlanStep = { kind: 'action', id: 'activism.leaflets' };
	const broke = (state: GameState): GameState => ({
		...state,
		resources: { ...state.resources, politicalBudgetCents: 5_000, personalCashCents: 100_000 }
	});

	it('propose le complément quand le budget manque, au centime près', () => {
		const state = broke(base());
		const refused = previewPlan(state, { steps: [leaflets] }, content);
		expect(refused.issues[0]?.code).toBe('insufficient_resource');
		expect(refused.issues[0]?.message).toContain('compléter sur votre argent personnel');
		const pocket = previewPlan(state, { steps: [{ ...leaflets, fromPocket: true }] }, content);
		expect(pocket.valid).toBe(true);
		const cost = content.actions['activism.leaflets']!.costs[0]!.amount;
		expect(pocket.steps[0]?.pocketCents).toBe(cost - 5_000);
		expect(pocket.warnings.some((warning) => warning.code === 'pocket')).toBe(true);
		// Aucune probabilité affichée.
		expect(pocket.warnings.map((warning) => warning.message).join(' ')).not.toMatch(/%/);
		// Sans manque, le drapeau ne prélève rien.
		const funded = previewPlan(base(), { steps: [{ ...leaflets, fromPocket: true }] }, content);
		expect(funded.steps[0]?.pocketCents).toBe(0);
	});

	it('inscrit un fait de financement occulte et paie exactement le manque', () => {
		const state = broke(base());
		const next = commit(state, [{ ...leaflets, fromPocket: true }]);
		const record = lastEntry(next).steps[0]!;
		expect(record.pocketCents).toBe(15_000);
		expect(record.factId).toBe('fact.1');
		expect(next.facts[0]).toMatchObject({
			offenseId: rules.pocket.offense,
			severity: 1,
			eventId: 'activism.leaflets',
			authorId: null
		});
		expect(checkInvariants(next)).toEqual([]);
		expect(gameStateSchema.safeParse(JSON.parse(JSON.stringify(next))).success).toBe(true);
	});

	it('ne reconduit jamais le complément d’une étape épinglée', () => {
		const pinned: PlanStep = { ...leaflets, pinned: true, fromPocket: true };
		const carried = carryOverPlan(base(), { steps: [pinned] }, content);
		expect(carried.plan.steps).toEqual([{ ...leaflets, pinned: true }]);
	});

	it('aggrave le fait avec le montant, la campagne et la répétition ; l’entourage atténue', () => {
		const staff = (postId: string) => ({ postId, status: 'active' }) as unknown as StaffMember;
		const fact = (turn: number): Fact => ({
			factId: `fact.${turn + 1}`,
			offenseId: rules.pocket.offense,
			turn,
			severity: 1,
			divertedCents: 0,
			authorId: null,
			accompliceIds: [],
			eventId: 'activism.leaflets'
		});
		const severity = (
			cents: number,
			facts: Fact[] = [],
			campaigns: Campaign[] = [],
			team: StaffMember[] = []
		) => pocketFact(cents, facts, campaigns, team, 10, content);
		expect(severity(4_999_00).severity).toBe(1);
		expect(severity(5_000_00).severity).toBe(2);
		expect(severity(30_000_00).severity).toBe(3);
		expect(severity(1_000_00, [], [running()]).severity).toBe(2);
		expect(severity(1_000_00, [fact(8), fact(9)]).severity).toBe(2);
		// Hors de la fenêtre de huit trimestres, la répétition ne compte plus.
		expect(severity(1_000_00, [fact(1), fact(2)]).severity).toBe(1);
		expect(severity(30_000_00, [], [running()]).severity).toBe(3);
		expect(severity(5_000_00, [], [], [staff(rules.pocket.treasurerPost)]).severity).toBe(1);
		expect(severity(1_000_00, [], [], [staff(rules.pocket.treasurerPost)]).severity).toBe(1);
		expect(severity(1_000_00, [], [], [staff(rules.pocket.legalPost)])).toEqual({
			severity: 1,
			defense: rules.pocket.legalDefense
		});
	});
});

describe('projection : Fixe ce trimestre et payer de sa poche', () => {
	it('annonce dotation, reversement et échéances dans « Fixe ce trimestre »', () => {
		const state = commit({ ...member(base(), 'party.ps', 'cadre'), mandates: [deputy] }, [
			{ kind: 'action', id: 'loans.personal_medium' }
		]);
		const lines = buildFixedLines(state, content);
		const keys = lines.map((line) => line.key);
		expect(keys).toContain('party-grant');
		expect(keys).toContain('party-rebate');
		const grant = lines.find((line) => line.key === 'party-grant')!;
		expect(grant.label).toBe('Dotation du PS (grand parti, cadre)');
		expect(lines.find((line) => line.key === 'party-rebate')!.label).toContain('10 %');
		const loan = lines.find((line) => line.key === 'loan.loan.1')!;
		expect(loan.label).toContain('Prêt personnel : échéance');
		expect(loan.chips).toHaveLength(1);
		// Dotation avant les salaires, échéances après : l'ordre du tour.
		expect(keys.indexOf('party-grant')).toBeLessThan(keys.indexOf('loan.loan.1'));
	});

	it('donne sa ligne à chaque montant : le solde est la somme des montants affichés', () => {
		// Retour du créateur (0.2.2) : 35 militants, comité local, simple adhérent d'un petit parti.
		const small = Object.keys(content.parties).find(
			(id) => partySize(id, base().world, content) === 0
		)!;
		const joined = member(base(), small);
		const state = { ...joined, player: { ...joined.player, activists: 35 } };
		const lines = buildFixedLines(state, content);
		const budget = (key: string) =>
			lines
				.find((line) => line.key === key)!
				.chips.filter((chip) => chip.identity === 'politicalBudgetCents');
		expect(budget('activists.dues').map((chip) => chip.delta)).toEqual([175_00]);
		expect(lines.find((line) => line.key === 'activists.dues')!.label).toContain('35 militants');
		expect(budget('activists.upkeep').map((chip) => chip.delta)).toEqual([-150_00]);
		expect(lines.find((line) => line.key === 'activists.upkeep')!.label).toContain('comité local');
		// Dotation nulle d'un simple adhérent : « 0 € », pas une case vide.
		expect(budget('party-grant').map((chip) => chip.delta)).toEqual([0]);
		// Le tableau n'affiche qu'un montant par ressource et par ligne : jamais deux.
		for (const line of lines) {
			const identities = line.chips.map((chip) => chip.identity).filter((id) => id !== null);
			expect(new Set(identities).size, line.key).toBe(identities.length);
		}
		const shown = lines
			.flatMap((line) => line.chips)
			.filter((chip) => chip.identity === 'politicalBudgetCents')
			.reduce((sum, chip) => sum + (chip.delta ?? 0), 0);
		const total = fixedBalance(lines).find((chip) => chip.identity === 'politicalBudgetCents')!;
		expect(total.delta).toBe(shown);
		expect(total.delta).toBe(25_00);
	});

	it('propose au contrôleur de payer la différence, puis l’ajoute au plan', () => {
		const storage = new Map<string, string>();
		const start = {
			...base(),
			resources: { ...base().resources, politicalBudgetCents: 5_000, personalCashCents: 100_000 }
		};
		storage.set(SAVE_KEY, exportSave(createEnvelope(start, content, 'x')).text);
		const game = new GameController({
			content,
			storage: {
				getItem: (key) => storage.get(key) ?? null,
				setItem: (key, value) => void storage.set(key, value)
			},
			now: () => '2026-11-29T10:00:00.000Z',
			newSeed: () => 'poche'
		});
		expect(game.resume()).toBe(true);
		expect(game.addStep({ kind: 'action', id: 'activism.leaflets' })).toBe(false);
		const notice = game.snapshot().notice!;
		expect(notice.pocket?.label).toMatch(/^Payer 150\s€ de ma poche$/);
		expect(notice.pocket?.warning).not.toMatch(/%/);
		expect(game.addFromPocket()).toBe(true);
		expect(game.snapshot().plan).toEqual([
			{ kind: 'action', id: 'activism.leaflets', fromPocket: true }
		]);
		const step = game.snapshot().view!.plan.steps[0]!;
		expect(step.note).toMatch(/150\s€ payés de votre poche/);
	});
});
