import { describe, expect, it } from 'vitest';
import type { Content } from '../../src/lib/game/content/types.ts';
import { validateContent } from '../../src/lib/game/content/validate.ts';
import {
	assignMissionCommand,
	checkInvariants,
	chooseEventCommand,
	commitTurn,
	createGame,
	describePendingEvent,
	hireReserveCents,
	modulatedDelta,
	previewPlan,
	transition,
	withPopularity,
	type GameState,
	type MandateInstance,
	type PlanStep,
	type TransitionSuccess
} from '../../src/lib/game/engine/index.ts';
import { missionTimeBonus } from '../../src/lib/game/engine/staff.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import {
	fixtureActions,
	fixtureBalance,
	fixtureCareer,
	fixtureCast,
	fixtureEntourage,
	fixtureEvents,
	fixtureProfiles,
	fixtureJustice,
	fixtureWealth,
	fixturePromises,
	fixtureMedia,
	fixtureInstitutions,
	fixtureEpitaphs,
	fixtureSupports,
	fixtureTraits,
	fixtureUpgrades,
	fixtureWorld,
	quarterLog,
	withEvents
} from '../fixtures/content.ts';

const staffActions = [
	{
		id: 'staff.hire',
		label: 'Recruter',
		description: 'Recruter un candidat.',
		timeCost: 10,
		maxPerTurn: 2,
		costs: [],
		effects: [{ op: 'hireStaff' }],
		target: 'candidate'
	},
	{
		id: 'staff.dismiss',
		label: 'Renvoyer',
		description: 'Renvoyer un collaborateur.',
		timeCost: 5,
		maxPerTurn: 1,
		costs: [],
		effects: [{ op: 'dismissStaff' }],
		target: 'staff'
	}
];

const staffEvents = {
	events: [
		{
			id: 'test.poaching',
			category: 'personal',
			title: 'Une offre',
			text: '{staffer} reçoit une offre.',
			blocking: true,
			trigger: 'random',
			weight: 1,
			priority: 0,
			cooldownTurns: 0,
			unique: false,
			actors: [{ role: 'staffer', tags: ['staff'] }],
			choices: [
				{
					id: 'keep',
					label: 'Garder',
					hints: [],
					costs: [],
					effects: [
						{ op: 'addResource', resource: 'influence', value: 3 },
						{ op: 'addStat', stat: 'player.stress', value: -2 }
					]
				},
				{
					id: 'let_go',
					label: 'Laisser partir',
					hints: [],
					costs: [],
					effects: [{ op: 'staffLeaves', role: 'staffer' }]
				}
			]
		}
	]
};

function load(): Content {
	const result = validateContent({
		actions: { actions: [...fixtureActions.actions, ...staffActions] },
		upgrades: fixtureUpgrades,
		balance: fixtureBalance,
		cast: fixtureCast,
		events: { ...fixtureEvents, 'events/staff.json': staffEvents },
		world: fixtureWorld,
		traits: fixtureTraits,
		career: fixtureCareer,
		supports: fixtureSupports,
		entourage: fixtureEntourage,
		profiles: fixtureProfiles,
		justice: fixtureJustice,
		wealth: fixtureWealth,
		promises: fixturePromises,
		media: fixtureMedia,
		institutions: fixtureInstitutions,
		epitaphs: fixtureEpitaphs
	});
	if (!result.ok) throw new Error(JSON.stringify(result.issues, null, 2));
	return result.content;
}

const catalog = load();
const hire = (id: string): PlanStep => ({ kind: 'action', id: 'staff.hire', target: id });
const dismiss = (id: string): PlanStep => ({ kind: 'action', id: 'staff.dismiss', target: id });

function commit(state: GameState, steps: PlanStep[] = [], used = catalog): TransitionSuccess {
	const result = transition(state, commitTurn({ steps }), used);
	if (!result.ok) throw new Error(result.error.message);
	expect(checkInvariants(result.state, used)).toEqual([]);
	return result;
}

/** Partie où le poste d'assistance est ouvert : 50 d'influence, et sa présélection tirée. */
function opened(seed: string, used = catalog): GameState {
	const base = createGame({ seed }, used);
	return commit(
		{ ...base, resources: { ...base.resources, influence: 50, politicalBudgetCents: 100_000 } },
		[],
		used
	).state;
}

describe('présélection', () => {
	it('propose des profils contrastés pour un poste ouvert et vacant seulement', () => {
		const closed = commit(createGame({ seed: 'fermé' }, catalog)).state;
		expect(closed.shortlists).toEqual({});

		const state = opened('présélection');
		const entries = state.shortlists['post.aide']!;
		expect(entries.map((entry) => entry.profileId)).toEqual(['profile.expert', 'profile.novice']);
		const [expert, novice] = entries.map((entry) => state.characters[entry.characterId]!);
		expect(expert!.competence).toBeGreaterThanOrEqual(80);
		expect(expert!.knownTraits).toContain('trait.open');
		expect(novice!.competence).toBeLessThanOrEqual(20);
		expect(state.shortlists['post.lawyer']).toBeUndefined();
		// Les candidats ne figurent pas dans les relations.
		expect(projectView(state, [], catalog).people).toEqual([]);
	});
});

describe('embauche et production', () => {
	it('recrute depuis le plan, puis produit à partir du trimestre suivant', () => {
		const state = opened('embauche');
		const expertId = state.shortlists['post.aide']![0]!.characterId;
		const hired = commit(state, [hire(expertId)]);
		expect(hired.state.staff).toEqual([
			{
				characterId: expertId,
				postId: 'post.aide',
				hiredTurn: 1,
				missionId: 'mission.aide.budget',
				status: 'active',
				leftTurn: null,
				leaveReason: null,
				salaryCents: catalog.posts['post.aide']!.salaryCents,
				bonusDueCents: 0,
				progressTenths: 0,
				reviewedCompetence: state.characters[expertId]!.competence,
				reviewTurn: 1
			}
		]);
		expect(hired.state.shortlists['post.aide']).toBeUndefined();
		expect(hired.state.characters[expertId]!.tags).toEqual(['staff', 'staff_aide']);
		expect(hired.state.relationships[expertId]!.memories[0]?.text).toBe(
			'Recrutement au poste : Assistance.'
		);
		expect(quarterLog(hired).staff?.production).toEqual([]);

		const working = commit(hired.state);
		const competence = hired.state.characters[expertId]!.competence;
		const produced = Math.round((2_000 * competence) / 50);
		expect(quarterLog(working).staff).toMatchObject({
			payroll: [{ resource: 'politicalBudgetCents', delta: -1_000 }],
			production: [
				{
					characterId: expertId,
					status: 'active',
					changes: [{ resource: 'politicalBudgetCents', delta: produced }]
				}
			]
		});
	});

	it('annonce les salaires et la production des collaborateurs dans la prévision (PT-B2-001)', () => {
		const state = opened('prévision');
		const expertId = state.shortlists['post.aide']![0]!.characterId;
		const hired = commit(state, [hire(expertId)]).state;
		const competence = hired.characters[expertId]!.competence;
		const produced = Math.round((2_000 * competence) / 50);
		const without = previewPlan({ ...hired, staff: [] }, { steps: [] }, catalog).resourceChanges
			.politicalBudgetCents;
		const preview = previewPlan(hired, { steps: [] }, catalog);
		expect(preview.resourceChanges.politicalBudgetCents).toEqual({
			min: without.min - 1_000 + produced,
			max: without.max - 1_000 + produced
		});
		// La prévision suit la résolution, au centime près.
		const resolved = commit(hired);
		expect(
			resolved.state.resources.politicalBudgetCents - hired.resources.politicalBudgetCents
		).toBe(preview.resourceChanges.politicalBudgetCents.min);

		// Salaire impossible à payer : avertissement, ni salaire ni production prévus.
		const broke = { ...hired, resources: { ...hired.resources, politicalBudgetCents: 0 } };
		const warned = previewPlan(broke, { steps: [] }, catalog);
		expect(warned.warnings.map((warning) => warning.code)).toContain('salary_unpaid');
	});

	it('refuse un candidat hors présélection, un poste fermé ou un premier salaire impayable', () => {
		const state = opened('refus');
		const candidate = state.shortlists['post.aide']![0]!.characterId;
		const issue = (target: string, from: GameState = state): string =>
			previewPlan(from, { steps: [hire(target)] }, catalog).issues[0]?.message ?? '';
		expect(issue('test.doc_a')).toContain('ne figure dans aucune présélection');
		expect(
			issue(candidate, { ...state, resources: { ...state.resources, influence: 0 } })
		).toContain('Il faut 50 points d’influence.');
		expect(
			issue(candidate, {
				...state,
				resources: { ...state.resources, politicalBudgetCents: 0 }
			})
		).toContain('Budget politique insuffisant : il faut 10 € pour couvrir 1 trimestre');
	});

	it('exige une réserve de plusieurs trimestres de salaires, entourage en poste compris (P3-09)', () => {
		const reserved: Content = {
			...catalog,
			balance: {
				...catalog.balance,
				entourage: { ...catalog.balance.entourage, hireReserveQuarters: 3 }
			}
		};
		const state = opened('réserve', reserved);
		const candidate = state.shortlists['post.aide']![0]!.characterId;
		const withBudget = (cents: number): GameState => ({
			...state,
			resources: { ...state.resources, politicalBudgetCents: cents }
		});
		const preview = (cents: number) =>
			previewPlan(withBudget(cents), { steps: [hire(candidate)] }, reserved);
		expect(preview(2_999).issues[0]?.message).toContain(
			'Budget politique insuffisant : il faut 30 € pour couvrir 3 trimestres de salaires de l’entourage.'
		);
		expect(preview(3_000).valid).toBe(true);
		const hired = commit(withBudget(3_000), [hire(candidate)], reserved).state;
		// Un salarié en poste (10 €) plus un nouveau venu (10 €), trois trimestres.
		expect(hireReserveCents(hired.staff, 1_000, reserved)).toBe(6_000);
		expect(hireReserveCents([], 1_000, reserved)).toBe(3_000);
	});

	it('suspend la mission et entame la loyauté d’un collaborateur impayé, jusqu’à la démission', () => {
		const state = opened('impayé');
		const id = state.shortlists['post.aide']![1]!.characterId;
		let current = commit(state, [hire(id)]).state;
		current = { ...current, resources: { ...current.resources, politicalBudgetCents: 0 } };
		// La mission du novice rapporte moins que son salaire : les impayés s'enchaînent.
		const after = commit(current);
		expect(quarterLog(after).staff?.production[0]?.status).toBe('unpaid');
		let turns = 0;
		current = after.state;
		while (current.staff[0]!.status === 'active' && turns < 20) {
			current = commit({
				...current,
				resources: { ...current.resources, politicalBudgetCents: 0 }
			}).state;
			turns += 1;
		}
		expect(current.staff[0]).toMatchObject({ status: 'left', leaveReason: 'resigned' });
	});

	it('change de mission hors tour et rend du temps au joueur', () => {
		const state = opened('mission');
		const id = state.shortlists['post.aide']![0]!.characterId;
		const hired = commit(state, [hire(id)]).state;
		const refused = transition(hired, assignMissionCommand(id, 'mission.lawyer.calm'), catalog);
		expect(refused.ok).toBe(false);
		if (!refused.ok) expect(refused.error.code).toBe('invalid_mission');
		const assigned = transition(hired, assignMissionCommand(id, 'mission.aide.agenda'), catalog);
		if (!assigned.ok) throw new Error(assigned.error.message);
		expect(assigned.state.rng).toEqual(hired.rng);
		expect(assigned.state.staff[0]!.missionId).toBe('mission.aide.agenda');
		// Embauche au trimestre 1 : le temps est rendu dès le trimestre 2, en cours de planification.
		const competence = assigned.state.characters[id]!.competence;
		expect(previewPlan(assigned.state, { steps: [] }, catalog).timeAvailable).toBe(
			100 + Math.max(5, Math.floor(Math.round((10 * competence) / 50) / 5) * 5)
		);
		// Pendant le trimestre d'embauche, rien n'était rendu.
		expect(previewPlan(state, { steps: [] }, catalog).timeAvailable).toBe(100);
	});

	it('rend du temps par multiples de 5, au moins 5 (playtest 0.3.0)', () => {
		expect(missionTimeBonus(0, 90, catalog)).toBe(0);
		for (const competence of [0, 20, 40, 55, 70, 85, 100]) {
			const bonus = missionTimeBonus(10, competence, catalog);
			expect(bonus % 5).toBe(0);
			expect(bonus).toBeGreaterThanOrEqual(5);
		}
		expect(missionTimeBonus(10, 100, catalog)).toBeGreaterThan(missionTimeBonus(10, 0, catalog));
	});
});

describe('départs', () => {
	it('renvoie un collaborateur choisi, qui s’en souvient', () => {
		const state = opened('renvoi');
		const id = state.shortlists['post.aide']![0]!.characterId;
		const hired = commit(state, [hire(id)]).state;
		const result = commit(hired, [dismiss(id)]);
		expect(result.state.staff[0]).toMatchObject({ status: 'left', leaveReason: 'dismissed' });
		// +10 à l'embauche, puis le renvoi (-20) modulé par ses traits réels.
		const character = hired.characters[id]!;
		expect(result.state.relationships[id]!.attitude).toBe(
			10 + modulatedDelta(character, -20, catalog)
		);
		// Le poste se rouvre : une nouvelle présélection est proposée.
		expect(result.state.shortlists['post.aide']).toHaveLength(2);
	});

	it('perd un collaborateur débauché par un événement', () => {
		const poach = withEvents(['test.poaching'], undefined, catalog);
		const state = opened('débauche', poach);
		const id = state.shortlists['post.aide']![0]!.characterId;
		const queued = commit(state, [hire(id)], poach).state;
		const view = describePendingEvent(queued, poach)!;
		const result = transition(queued, chooseEventCommand(view.instanceId, 'let_go'), poach);
		if (!result.ok) throw new Error(result.error.message);
		expect(result.state.staff[0]).toMatchObject({ status: 'left', leaveReason: 'poached' });
		expect(checkInvariants(result.state, poach)).toEqual([]);
	});

	it('libère le poste quand le collaborateur décède', () => {
		const state = opened('décès');
		const id = state.shortlists['post.aide']![0]!.characterId;
		const hired = commit(state, [hire(id)]).state;
		const dead: GameState = {
			...hired,
			characters: {
				...hired.characters,
				[id]: { ...hired.characters[id]!, status: 'dead', leftTurn: 2 }
			}
		};
		expect(checkInvariants(dead, catalog).join('\n')).toContain(
			'collaborateur parti encore en poste'
		);
		const result = commit(dead);
		expect(result.state.staff[0]).toMatchObject({ status: 'left', leaveReason: 'died' });
	});
});

describe('conseils sur les décisions', () => {
	function advised(competence: number): ReturnType<typeof projectView> {
		const poach = withEvents(['test.poaching'], undefined, catalog);
		const state = opened('conseil', poach);
		const id = state.shortlists['post.aide']![0]!.characterId;
		const queued = commit(state, [hire(id)], poach).state;
		const tuned: GameState = {
			...queued,
			player: withPopularity(queued.player, poach),
			characters: { ...queued.characters, [id]: { ...queued.characters[id]!, competence } }
		};
		return projectView(tuned, [], poach);
	}

	it('chiffre précisément les effets quand le conseiller est très compétent', () => {
		const advice = advised(85).decision!.advice!;
		expect(advice.quality).toBe('precise');
		expect(advice.choices.keep).toEqual(['Influence + 3', 'Stress − 2']);
		// Un départ n'est pas un effet chiffrable : aucun avis.
		expect(advice.choices.let_go).toEqual([]);
	});

	it('n’indique que des tendances quand il est moyen, et peut se tromper quand il est médiocre', () => {
		expect(advised(50).decision!.advice).toMatchObject({
			quality: 'fair',
			choices: { keep: ['Influence : en hausse', 'Stress : en baisse'] }
		});
		const poor = advised(10).decision!.advice!;
		expect(poor.quality).toBe('poor');
		expect(poor.choices.keep).toHaveLength(2);
		// Le même conseil est rendu à chaque projection (aucun tirage).
		expect(advised(10).decision!.advice).toEqual(poor);
	});

	it('ne donne aucun avis sans collaborateur compétent dans la catégorie', () => {
		const poach = withEvents(['test.poaching'], undefined, catalog);
		const base = createGame({ seed: 'sans-conseil' }, poach);
		expect(projectView(base, [], poach).decision).toBeNull();
	});
});

describe('crédit collaborateurs des mandats (B-08)', () => {
	function credited(creditCents: number): Content {
		const result = validateContent({
			actions: { actions: [...fixtureActions.actions, ...staffActions] },
			upgrades: fixtureUpgrades,
			balance: fixtureBalance,
			cast: fixtureCast,
			events: { ...fixtureEvents, 'events/staff.json': staffEvents },
			world: fixtureWorld,
			traits: fixtureTraits,
			career: {
				...fixtureCareer,
				mandates: fixtureCareer.mandates.map((mandate) =>
					mandate.id === 'mandate.deputy' ? { ...mandate, staffCreditCents: creditCents } : mandate
				)
			},
			supports: fixtureSupports,
			entourage: fixtureEntourage,
			profiles: fixtureProfiles,
			justice: fixtureJustice,
			wealth: fixtureWealth,
			promises: fixturePromises,
			media: fixtureMedia,
			institutions: fixtureInstitutions,
			epitaphs: fixtureEpitaphs
		});
		if (!result.ok) throw new Error(JSON.stringify(result.issues, null, 2));
		return result.content;
	}

	const deputy = (index: number): MandateInstance => ({
		instanceId: `term.${index}`,
		mandateId: 'mandate.deputy',
		startTurn: 0,
		access: 'election',
		status: 'active',
		endTurn: null,
		endReason: null,
		side: null,
		portfolio: null
	});

	/** Assistant embauché (1 000 € de salaire), député, budget politique imposé. */
	function staffedDeputy(used: Content, budgetCents: number): GameState {
		const state = opened('crédit', used);
		const expertId = state.shortlists['post.aide']![0]!.characterId;
		const hired = commit(state, [hire(expertId)], used).state;
		return {
			...hired,
			mandates: [...hired.mandates, deputy(hired.mandates.length + 1)],
			resources: { ...hired.resources, politicalBudgetCents: budgetCents }
		};
	}

	it('paie les salaires sur le crédit avant le budget, sans verser le reste au budget', () => {
		const used = credited(1_500);
		const after = commit(staffedDeputy(used, 0), [], used);
		const staff = quarterLog(after).staff!;
		expect(staff.creditUsedCents).toBe(1_000);
		expect(staff.payroll).toEqual([]);
		expect(staff.production[0]?.status).toBe('active');
		// Le crédit inutilisé (500) est perdu : le budget ne reçoit que la mission.
		const mission = staff.production[0]!.changes.find(
			(change) => change.resource === 'politicalBudgetCents'
		);
		expect(after.state.resources.politicalBudgetCents).toBe(mission?.delta ?? 0);
	});

	it('complète sur le budget quand le crédit ne suffit pas', () => {
		const used = credited(400);
		const staff = quarterLog(commit(staffedDeputy(used, 600), [], used)).staff!;
		expect(staff.creditUsedCents).toBe(400);
		expect(staff.payroll).toEqual([{ resource: 'politicalBudgetCents', delta: -600 }]);
		expect(staff.production[0]?.status).toBe('active');
	});

	it('laisse le salaire impayé, crédit intact, si crédit et budget ne suffisent pas', () => {
		const used = credited(400);
		const staff = quarterLog(commit(staffedDeputy(used, 500), [], used)).staff!;
		expect(staff.creditUsedCents).toBe(0);
		expect(staff.payroll).toEqual([]);
		expect(staff.production[0]?.status).toBe('unpaid');
	});

	it('paie les salaires avec la dotation du parti, versée avant eux (B-09)', () => {
		const used = credited(0);
		const state = staffedDeputy(used, 0);
		const unpaid = quarterLog(commit(state, [], used)).staff!;
		expect(unpaid.production[0]?.status).toBe('unpaid');
		const partyId = 'party.left';
		const member: GameState = {
			...state,
			player: {
				...state.player,
				partyId,
				affiliations: [{ partyId, fromTurn: 0, toTurn: null }],
				partyCareer: {
					rank: 'member',
					rankSince: 0,
					nextCongressTurn: 6,
					bid: null,
					retryTurn: null,
					currents: { unity: 35, apparatus: 45, rupture: 20 },
					current: null,
					congressMove: null
				}
			}
		};
		const log = quarterLog(commit(member, [], used));
		expect(log.finance.grantCents).toBeGreaterThanOrEqual(1_000);
		expect(log.staff!.payroll).toEqual([{ resource: 'politicalBudgetCents', delta: -1_000 }]);
		expect(log.staff!.production[0]?.status).toBe('active');
	});

	it('déduit le crédit de la réserve exigée pour recruter', () => {
		const used = credited(1_500);
		expect(hireReserveCents([], 1_000, used, 0, 1_500)).toBe(0);
		expect(hireReserveCents([], 2_000, used, 0, 1_500)).toBe(
			500 * used.balance.entourage.hireReserveQuarters
		);
	});
});
