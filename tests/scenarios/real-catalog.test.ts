import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { quarters } from '../fixtures/content.ts';
import {
	assertInvariants,
	careerSummary,
	chooseEventCommand,
	commitTurn,
	describePendingEvent,
	createGame,
	formatTurn,
	pledgeTarget,
	previewPlan,
	transition,
	type GameState,
	type PlanStep,
	type TurnPlan
} from '../../src/lib/game/engine/index.ts';

/** Scénarios longs : le runner de CI est deux à trois fois plus lent qu'un poste local. */
const LONG_SCENARIO_TIMEOUT = 60_000;
/**
 * Couverture du catalogue d'événements : la plus longue simulation de la suite
 * (≈ 9 s en local à l'origine, plus de 100 s depuis B-36 : les événements rares
 * demandent près de 90 graines par stratégie). La CI s'est montrée jusqu'à 4,5 fois
 * plus lente (67 s pour 15 s en local avant l'arrêt anticipé, B-08) : délai propre,
 * avec de la marge.
 */
const COVERAGE_TIMEOUT = 300_000;

/**
 * Catalogue réel, sans les trimestres calmes autour des congrès (B-36) : ils rendent
 * des événements rares plus rares encore, et ce scénario vérifie qu'on peut les
 * atteindre, pas leur fréquence (mesurée par `npm run balance:probe`).
 */
const loaded = loadContent();
const content = {
	...loaded,
	balance: {
		...loaded.balance,
		partyCareer: {
			...loaded.balance.partyCareer,
			congress: { ...loaded.balance.partyCareer.congress, quietBefore: 0, quietAfter: 0 }
		}
	}
};

/** Stratégie simple : propose des actions, retire celles que la prévision refuse. */
const act = (id: string): PlanStep => ({ kind: 'action', id });
const buy = (id: string): PlanStep => ({ kind: 'purchase', id });

/** Marqueur : déclarer une candidature à la première échéance ouverte (P2-03). */
const CANDIDACY = { kind: 'action', id: 'campaign.declare', target: '*' } as const;
const declare = (target: string): PlanStep => ({ kind: 'action', id: 'campaign.declare', target });
/** Marqueur : recruter le premier candidat présélectionné qui peut l'être (P2-05). */
const HIRE = { kind: 'action', id: 'staff.hire', target: '*' } as const;
const hire = (target: string): PlanStep => ({ kind: 'action', id: 'staff.hire', target });
/** Marqueurs : prendre un engagement de campagne, préparer les réformes en cours (P3-04). */
const PROMISE = { kind: 'action', id: 'campaign.pledge', target: '*' } as const;
const REFORM = { kind: 'action', id: 'mandate.prepare_reform', target: '*' } as const;
/** Marqueur : proposer la première réforme institutionnelle possible de la liste (P3-05). */
const INSTITUTION = {
	kind: 'action',
	id: 'mandate.propose_institutional_reform',
	target: '*'
} as const;
const INSTITUTION_WISHES = [
	'cumul.extended',
	'justice.supervised',
	'transparency.strict',
	'press.free'
];

function choosePlan(state: GameState, wishes: readonly PlanStep[]): TurnPlan {
	let candidate: PlanStep[] = wishes.flatMap((step): PlanStep[] => {
		if (step === HIRE) {
			// Un candidat par poste ouvert, dans l'ordre des postes, au plus deux par trimestre.
			const picks: PlanStep[] = [];
			for (const entries of Object.values(state.shortlists)) {
				const pick = entries.find(
					(entry) =>
						previewPlan(state, { steps: [...picks, hire(entry.characterId)] }, content).valid
				);
				if (pick && picks.length < 2) picks.push(hire(pick.characterId));
			}
			return picks;
		}
		if (step === PROMISE) {
			// Une promesse différente selon le trimestre, pour parcourir tout le catalogue.
			// La cible nomme la campagne destinataire (P3-22) : chaque candidature en cours.
			const ids = content.promiseIds;
			const order = ids.map((_id, index) => ids[(index + state.turn) % ids.length]!);
			const targets = state.campaigns
				.filter((campaign) => campaign.status === 'running')
				.flatMap((campaign) => order.map((id) => pledgeTarget(campaign.campaignId, id)));
			const pick = targets.find(
				(target) =>
					previewPlan(
						state,
						{ steps: [{ kind: 'action', id: 'campaign.pledge', target }] },
						content
					).valid
			);
			return pick ? [{ kind: 'action', id: 'campaign.pledge', target: pick }] : [];
		}
		if (step === INSTITUTION) {
			const pick = INSTITUTION_WISHES.find(
				(target) => previewPlan(state, { steps: [{ ...INSTITUTION, target }] }, content).valid
			);
			return pick ? [{ ...INSTITUTION, target: pick }] : [];
		}
		if (step === REFORM) {
			return state.promises
				.filter((pledge) => pledge.status === 'in_progress')
				.map((pledge) => ({
					kind: 'action',
					id: 'mandate.prepare_reform',
					target: pledge.pledgeId
				}));
		}
		if (step !== CANDIDACY) return [step];
		// Encarté aux législatives et sénatoriales : l'investiture d'abord (P3-30).
		const request = (target: string): PlanStep => ({
			kind: 'action',
			id: 'campaign.request_investiture',
			target
		});
		for (const ballot of state.ballots) {
			if (ballot.status !== 'scheduled') continue;
			for (const step of [declare(ballot.ballotId), request(ballot.ballotId)]) {
				if (previewPlan(state, { steps: [step] }, content).valid) return [step];
			}
		}
		return [];
	});
	for (;;) {
		const turnPlan: TurnPlan = { steps: candidate };
		const preview = previewPlan(state, turnPlan, content);
		if (preview.valid) return turnPlan;
		const rejected = new Set(preview.issues.map((issue) => issue.index));
		candidate = candidate.filter((_id, index) => !rejected.has(index));
	}
}

function career(
	seed: string,
	wishes: readonly PlanStep[],
	turns: number,
	choicePolicy = 0
): GameState {
	// Origines, engagements et régions variées d'une carrière à l'autre (P2-08, P3-16).
	let state = createGame(
		{
			seed,
			origin: content.originIds[choicePolicy % content.originIds.length]!,
			engagement: content.engagementIds[choicePolicy % content.engagementIds.length]!,
			// Territoires variés (P3-16).
			region: content.regionIds[choicePolicy % content.regionIds.length]!
		},
		content
	);
	for (let turn = 0; turn < turns && state.end === null; turn += 1) {
		const result = transition(state, commitTurn(choosePlan(state, wishes)), content);
		if (!result.ok) throw new Error(`${formatTurn(state.turn)} : ${result.error.message}`);
		state = result.state;
		assertInvariants(state, content);
		state = answerEvents(state, choicePolicy);
	}
	return state;
}

/**
 * Politique automatique déterministe : parmi les choix disponibles, prend celui de
 * rang (politique + trimestre) modulo leur nombre ; la politique 0 varie donc aussi.
 */
function answerEvents(start: GameState, policy: number): GameState {
	let state = start;
	for (
		let view = describePendingEvent(state, content);
		view;
		view = describePendingEvent(state, content)
	) {
		const available = view.choices.filter((candidate) => candidate.available);
		// Congrès (B-36) : la motion de l'appareil, comme un militant qui vise l'investiture.
		const congress = view.eventId.startsWith('party.congress')
			? available.find((candidate) => candidate.id === 'apparatus')
			: undefined;
		const choice = congress ?? available[(policy + state.turn) % Math.max(1, available.length)];
		if (!choice) throw new Error(`Aucun choix disponible : ${view.eventId}`);
		const result = transition(
			state,
			chooseEventCommand(view.instanceId, choice.id, choice.targets[0]),
			content
		);
		if (!result.ok) throw new Error(`${view.eventId} : ${result.error.message}`);
		state = result.state;
		assertInvariants(state, content);
	}
	return state;
}

describe('scénario : catalogue réel', { timeout: LONG_SCENARIO_TIMEOUT }, () => {
	// Ordre de priorité : la réunion publique (50 points de temps) passe en premier.
	const militant = [
		act('activism.public_meeting'),
		act('organization.fundraising'),
		act('network.meet_officials'),
		act('activism.leaflets'),
		act('personal.freelance')
	];

	it('enchaîne dix ans de trimestres planifiés sans incohérence', () => {
		// Seed changée en B-13 : avec les origines, « militant » mourait de causes
		// naturelles à 33 ans (tirage rare, stress élevé), ce qui coupait le scénario.
		const state = career('militant-2', militant, 40);
		expect(formatTurn(state.turn)).toBe('T1 2010');
		expect(state.resources.influence).toBeGreaterThan(0);
		const performed = new Set(
			quarters(state.history).flatMap((entry) => entry.steps.map((step) => step.id))
		);
		// Les actions conditionnelles finissent par se débloquer.
		expect(performed).toContain('organization.fundraising');
		expect(performed).toContain('activism.public_meeting');
	});

	// Organisation : bénévoles et fichier de donateurs, puis actions de terrain.
	const organisateur = [
		buy('organization.donor_file'),
		act('organization.fundraising'),
		act('network.meet_officials'),
		act('personal.freelance')
	];

	it('fait tourner une organisation qui produit à partir du trimestre suivant', () => {
		const state = career('organisateur', organisateur, 40);
		expect(state.upgrades.length).toBeGreaterThan(0);
		expect(state.upgrades.every((upgrade) => upgrade.acquiredTurn < state.turn)).toBe(true);
		const firstPurchaseTurn = Math.min(...state.upgrades.map((upgrade) => upgrade.acquiredTurn));
		const productive = quarters(state.history).filter((entry) =>
			entry.economy.producers.some((producer) => producer.active > 0)
		);
		expect(productive.length).toBeGreaterThan(0);
		expect(Math.min(...productive.map((entry) => entry.turn))).toBeGreaterThan(firstPurchaseTurn);
	});

	it('est reproductible avec le catalogue réel', () => {
		expect(career('militant', militant, 20)).toStrictEqual(career('militant', militant, 20));
		expect(career('organisateur', organisateur, 20)).toStrictEqual(
			career('organisateur', organisateur, 20)
		);
	});

	it('refuse dès le premier trimestre les actions encore verrouillées', () => {
		const state = createGame({ seed: 'débutant' }, content);
		const preview = previewPlan(
			state,
			{ steps: [{ kind: 'action', id: 'activism.public_meeting' }] },
			content
		);
		expect(preview.valid).toBe(false);
		expect(preview.issues[0]?.code).toBe('condition_not_met');
	});

	it('mène une carrière complète jusqu’au décès et à son bilan', () => {
		// Plafond technique de sécurité : 100 ans de trimestres.
		const prudent = [
			act('network.meet_officials'),
			act('organization.fundraising'),
			act('personal.freelance'),
			act('personal.family_dinner')
		];
		for (const seed of ['carrière-1', 'carrière-2', 'carrière-3']) {
			const state = career(seed, prudent, 400);
			const summary = careerSummary(state);
			expect(summary.ended).toBe(true);
			expect(summary.cause).not.toBeNull();
			expect(summary.age).toBeGreaterThan(25);
			expect(summary.quartersPlayed).toBe(state.turn);
			const after = transition(state, commitTurn(), content);
			expect(after.ok).toBe(false);
		}
	});

	it(
		'atteint chaque événement du catalogue au fil de carrières simulées',
		{ timeout: COVERAGE_TIMEOUT },
		() => {
			// Revenu stable : le free-lance est une carte de rotation (B-11), absente certains
			// trimestres ; l'activité payée du terrain d'engagement par défaut reste à l'agenda.
			const INCOME = 'engagement.association.coordination';
			const strategies: PlanStep[][] = [
				[
					buy('wealth.local_media'),
					act('network.meet_officials'),
					act('organization.fundraising'),
					act(INCOME),
					act('personal.family_dinner')
				],
				[
					HIRE,
					buy('communication.ai_assistant'),
					buy('organization.donor_file'),
					buy('organization.local_office'),
					act('organization.fundraising'),
					act('network.meet_officials'),
					act(INCOME)
				],
				[
					act('activism.public_meeting'),
					act('organization.fundraising'),
					act('network.meet_officials'),
					act('activism.leaflets'),
					act(INCOME)
				],
				// Militant encarté au parti du gouvernement de départ (P2-01), candidat (P2-03).
				[
					{ kind: 'action', id: 'party.join', target: content.world.startingGoverningParties[0]! },
					CANDIDACY,
					REFORM,
					INSTITUTION,
					PROMISE,
					buy('wealth.local_media'),
					HIRE,
					act('campaign.canvass'),
					act('party.section_meeting'),
					// Carrière partisane (P3-34) : candidature à la direction, ralliements, arbitrages.
					act('party.bid_apparatus'),
					act('party.rally'),
					act('party.arbitrate'),
					act('network.meet_officials'),
					act('organization.fundraising'),
					act(INCOME),
					act('personal.family_dinner')
				],
				// Candidat sans étiquette, proche des milieux d'affaires : les faveurs d'un
				// maire et d'un élu exigent un mandat (P3-12).
				[
					CANDIDACY,
					act('organization.gala'),
					buy('organization.donor_file'),
					HIRE,
					act('campaign.canvass'),
					act('organization.fundraising'),
					act('network.meet_officials'),
					act(INCOME)
				]
			];
			// Événements rares, couverts par des tests ciblés : le permis signé par un maire
			// (P3-12, `tests/unit/capabilities.test.ts`), « Un rempart » (≈ 1 % des
			// carrières, rapport P3-15, `tests/unit/repetition.test.ts`), le retour du
			// donateur vénal (`tests/unit/capabilities.test.ts`) et la révélation d'une
			// affaire de l'entourage (≈ 1 % des carrières, test qui suit).
			const targeted = new Set([
				'press.donor_investigation',
				'entourage.loyal_chief',
				'relations.donor_returns',
				'justice.entourage_revelation',
				// Matignon renversé ou remercié (P3-36) : `tests/unit/government.test.ts`.
				'mandate.evening_news_gaffe',
				// Élu au-dessus de son milieu (B-31) : `tests/unit/lifestyle-milieu.test.ts`.
				'press.lifestyle_article',
				// Chef de parti face à un Front du Non au quart des voix (≈ 1 graine sur 90
				// depuis la commune tirée, B-32) : `tests/unit/crises.test.ts`.
				'crisis.cordon_national',
				// Candidat au congrès sans rival au parti qui mobilise contre lui (B-36) :
				// `tests/unit/party.test.ts` ; ici, le rival au parti est presque toujours là.
				'party.congress_candidate',
				// Questions au gouvernement (député, poids 3) : les stratégies de ce scénario
				// siègent rarement à l'Assemblée ; la sonde d'équilibrage y mène 17 carrières
				// ambitieuses sur 20 (B-36 : moins de tirages ordinaires autour des congrès).
				'mandate.government_questions',
				// Faveurs d'un maire aux milieux d'affaires (P3-12, poids 3 et 4, mairie et
				// soutien du patronat) : `tests/unit/capabilities.test.ts`. Atteintes seulement
				// au-delà des 100 graines depuis que l'Assemblée simulée remplace les motions et
				// dissolutions tirées au hasard (B-37), qui rythmaient autrement les carrières.
				'finance.gala_table',
				'mandate.public_contract_friend',
				// Conseil politique opportuniste (poste réservé aux encartés, trait caché) :
				// `tests/unit/capabilities.test.ts`. Hors des 100 graines depuis le playtest
				// 0.3.0 (repos sans carte, temps rendu par multiples de 5).
				'entourage.adviser_initiative',
				// Événements de fin de carrière (B-40) : un député et un maire parmi de nombreux
				// tirages de leur fonction ; `tests/unit/playtest-0-3-0.test.ts`.
				'seasoned.deputy_attendance',
				'seasoned.mayor_class_closure'
			]);
			// Gouvernement et Matignon, plus rares depuis P3-09 : `tests/unit/government.test.ts`.
			// Un événement réservé à un membre du gouvernement l'est aussi (B-05 : le temps
			// rendu par les démarches change les carrières simulées).
			const ministerial = /"mandate\.(minister|secretary_of_state|prime_minister)"/;
			const governmental = (id: string): boolean =>
				id.startsWith('government.') ||
				id.startsWith('matignon.') ||
				id === 'unique.pm_first_night' ||
				ministerial.test(JSON.stringify(content.events[id]?.when ?? null));
			// Graine par graine, les cinq stratégies tour à tour, jusqu'à ce que chaque
			// événement attendu ait été vu (au plus 100 graines par stratégie, comme avant) :
			// environ 280 carrières au lieu de 500, pour la même exigence.
			const missing = new Set(
				content.eventIds.filter((id) => !targeted.has(id) && !governmental(id))
			);
			for (let seed = 0; seed < 100 && missing.size > 0; seed += 1) {
				strategies.forEach((wishes, strategy) => {
					if (missing.size === 0) return;
					const state = career(`atteinte-${strategy}-${seed}`, wishes, 400, seed);
					for (const entry of quarters(state.history)) {
						for (const event of entry.events) {
							if (event.outcome !== 'cancelled') missing.delete(event.eventId);
						}
					}
				});
			}
			expect([...missing]).toEqual([]);
		}
	);

	it('révèle une affaire de l’entourage et en fait un événement', () => {
		const certain = {
			...content,
			justice: { ...content.justice, revealPercentPerSeverity: 100 }
		};
		const base = createGame({ seed: 'révélation-entourage' }, certain);
		const author = Object.values(base.characters).find(
			(character) => character.status === 'active' && !character.tags.includes('family')
		)!;
		let state: GameState = {
			...base,
			facts: [
				{
					factId: 'fact.1',
					offenseId: 'offense.illegal_financing',
					turn: 0,
					severity: 3,
					divertedCents: 0,
					authorId: author.id,
					accompliceIds: [],
					eventId: 'entourage.creative_accounting'
				}
			]
		};
		const seen = new Set<string>();
		for (let turn = 0; turn < 4 && state.end === null; turn += 1) {
			const result = transition(state, commitTurn(), certain);
			if (!result.ok) throw new Error(result.error.message);
			state = answerEvents(result.state, 0);
			for (const entry of quarters(state.history)) {
				for (const event of entry.events) seen.add(event.eventId);
			}
		}
		expect(seen).toContain('justice.entourage_revelation');
	});
});
