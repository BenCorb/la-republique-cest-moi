/**
 * Agenda en cartes (B-11, D-02 modifiée le 30 novembre 2026) : thèmes, classiques
 * et main garantie de cartes tirées, rotation seedée sans effet sur l'état, règles
 * d'épinglage et validation du catalogue.
 */
import { describe, expect, it } from 'vitest';
import { GameController } from '../../src/lib/game/app/controller.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { validateContent } from '../../src/lib/game/content/validate.ts';
import type { ActionDefinition, Content } from '../../src/lib/game/content/types.ts';
import { ACTION_ICONS } from '../../src/lib/game/content/types.ts';
import {
	agendaDraw,
	carryOverPlan,
	createGame,
	isDrawnCard,
	opportunityOffered,
	pinnableAction,
	previewPlan,
	turnOf,
	type GameState,
	type PlanStep
} from '../../src/lib/game/engine/index.ts';
import { ACTION_ICON_COMPONENTS } from '../../src/lib/components/common/action-icons.ts';
import {
	fixtureActions,
	fixtureBalance,
	fixtureCareer,
	fixtureCast,
	fixtureEntourage,
	fixtureEpitaphs,
	fixtureEvents,
	fixtureInstitutions,
	fixtureJustice,
	fixtureMedia,
	fixtureProfiles,
	fixturePromises,
	fixtureSupports,
	fixtureTraits,
	fixtureUpgrades,
	fixtureWealth,
	fixtureWorld
} from '../fixtures/content.ts';

const content = loadContent();
const act = (id: string, pinned = false): PlanStep =>
	pinned ? { kind: 'action', id, pinned: true } : { kind: 'action', id };

/** Même carrière, déplacée dans le temps (époques, trimestre) et éventuellement enrichie. */
function at(state: GameState, year: number, quarter: 1 | 2 | 3 | 4, influence = 0): GameState {
	return {
		...state,
		turn: turnOf(year, quarter),
		resources: { ...state.resources, influence: state.resources.influence + influence }
	};
}

function cardsOf(state: GameState, theme: string): string[] {
	return (
		agendaDraw(state, content)
			.find((entry) => entry.themeId === theme)
			?.cards.slice() ?? []
	);
}

describe('thèmes de l’agenda', () => {
	it('déclare sept thèmes et rattache les treize catégories du catalogue', () => {
		expect(content.agendaThemes.map((theme) => theme.label)).toEqual([
			'Terrain',
			'Parti',
			'Médias',
			'Mandat',
			'Réseau et argent',
			'Vie perso',
			'Équipe'
		]);
		expect(content.actionCategories).toHaveLength(13);
		const themes = new Set(content.agendaThemes.map((theme) => theme.id));
		for (const category of content.actionCategories) expect(themes.has(category.theme!)).toBe(true);
	});

	it('masque un thème sans carte et garde ses motifs dans le repli', () => {
		const view = projectView(createGame({ seed: 'agenda' }, content), [], content);
		const shown = view.agenda.themes.map((theme) => theme.id);
		// Sans adhésion ni mandat, ni poste à pourvoir : Parti, Mandat et Équipe sont vides.
		expect(shown).toEqual(['field', 'media', 'network', 'personal']);
		const party = view.agenda.outOfReach.find((group) => group.id === 'party')!;
		expect(party.outOfReach.find((item) => item.id === 'party.section_meeting')?.reason).toBe(
			content.actions['party.section_meeting']!.unavailableReason
		);
		const team = view.agenda.outOfReach.find((group) => group.id === 'team')!;
		expect(team.outOfReach.find((item) => item.id === 'staff.search_simple')?.reason).toContain(
			'Aucun poste'
		);
	});

	it('montre aussitôt une carte débloquée par une démarche signée ce trimestre', () => {
		const state = createGame({ seed: 'agenda' }, content);
		const party = Object.keys(content.parties)[0]!;
		const join: PlanStep = { kind: 'action', id: 'party.join', target: party };
		const view = projectView(state, [join], content);
		const cards = view.agenda.themes.find((theme) => theme.id === 'party')?.cards ?? [];
		expect(cards.map((card) => card.id)).toContain('party.section_meeting');
		expect(previewPlan(state, { steps: [join, act('party.section_meeting')] }, content).valid).toBe(
			true
		);
	});

	it('ne propose aucune démarche ni la retraite', () => {
		const view = projectView(createGame({ seed: 'agenda' }, content), [], content);
		for (const theme of view.agenda.themes)
			for (const card of theme.cards) expect(content.actions[card.id]!.procedure).toBeUndefined();
	});
});

describe('classiques et main garantie', () => {
	const start = createGame({ seed: 'cartes' }, content);
	const HAND = content.balance.agenda.handSize;
	const handOf = (theme: { cards: readonly { kind: string }[] }) =>
		theme.cards.filter((card) => isDrawnCard(card.kind as never));

	it('garantit une main d’au plus handSize cartes tirées, quel que soit le nombre de classiques', () => {
		const view = projectView(start, [], content);
		for (const theme of view.agenda.themes) expect(handOf(theme).length).toBeLessThanOrEqual(HAND);
		// Même sans notoriété, les thèmes hors rôle ont leur main complète (playtest B-18) ;
		// Parti (adhésion), Mandat et Équipe (vivier réduit en début de partie) dépendent du rôle :
		// leur main peut être plus petite, jamais plus grande.
		for (const origin of Object.keys(content.origins)) {
			const game = projectView(createGame({ seed: 'cartes', origin }, content), [], content);
			for (const theme of game.agenda.themes)
				if (!['mandate', 'party', 'team'].includes(theme.id))
					expect([origin, theme.id, handOf(theme).length]).toEqual([origin, theme.id, HAND]);
		}
		// Vie perso compte plus de classiques que l'ancienne limite de cinq : la main reste entière.
		const personal = view.agenda.themes.find((theme) => theme.id === 'personal')!;
		expect(personal.cards.length - handOf(personal).length).toBeGreaterThan(0);
		expect(handOf(personal)).toHaveLength(HAND);
		const field = view.agenda.themes.find((theme) => theme.id === 'field')!;
		expect(field.cards[0]).toMatchObject({
			kind: 'always',
			kindLabel: 'Toujours là',
			icon: 'file-text',
			formatCount: 1
		});
	});

	it('garde les classiques, place le contexte avant la main et tire celle-ci à part', () => {
		// 2031 : cinq actions de rotation au Terrain (marché, club, vidéo, direct, hologramme).
		const q1 = at(start, 2031, 1, 20);
		// Classiques d'abord, dans l'ordre du catalogue.
		expect(cardsOf(q1, 'field').slice(0, 2).sort()).toEqual([
			'activism.leaflets',
			'activism.public_meeting'
		]);
		expect(cardsOf(q1, 'field')).toHaveLength(2 + HAND);
		// Au troisième trimestre, le comice (contexte) s'ajoute sans prendre de place à la main.
		const q3 = at(start, 2031, 3, 20);
		const cards = cardsOf(q3, 'field');
		expect(cards.slice(0, 2).sort()).toEqual(['activism.leaflets', 'activism.public_meeting']);
		expect(cards[2]).toBe('activism.agricultural_show');
		expect(cards).toHaveLength(3 + HAND);
		// Puis les cartes tirées : les opportunités présentes avant la rotation.
		const drawn = cards.slice(3).map((id) => content.actions[id]!.card);
		for (const kind of drawn) expect(['rotation', 'opportunity']).toContain(kind);
		if (drawn.includes('opportunity') && drawn.includes('rotation'))
			expect(drawn.lastIndexOf('opportunity')).toBeLessThan(drawn.indexOf('rotation'));
	});

	it('présente une famille à l’échelle comme une seule carte à trois formats', () => {
		const view = projectView(at(start, 2000, 1, 30), [], content);
		const network = view.agenda.themes.find((theme) => theme.id === 'network')!;
		const fundraising = network.cards.find((card) => card.id === 'organization.fundraising')!;
		expect(fundraising.formatCount).toBe(3);
		expect(network.cards.filter((card) => card.item.formats)).toHaveLength(1);
	});

	it('propose les cibles d’une carte ciblée dans son détail', () => {
		const view = projectView(start, [], content);
		const interview = view.agenda.themes
			.find((theme) => theme.id === 'media')!
			.cards.find((card) => card.id === 'media.interview')!;
		expect(interview.item.targets!.length).toBeGreaterThan(0);
		expect(interview.item.targets!.some((target) => target.addable)).toBe(true);
		expect(interview.item.addable).toBe(true);
	});
});

describe('cartes de mandat (playtest B-18)', () => {
	const start = createGame({ seed: 'mandats' }, content);
	const holding = (
		mandateId: string,
		extra: { side?: 'majority' | 'opposition'; portfolio?: string } = {}
	): GameState => ({
		// 2020, deuxième trimestre : après la fin de la réserve parlementaire, hors Salon de l'agriculture.
		...at(start, 2020, 2),
		mandates: [
			{
				instanceId: 'term.1',
				mandateId,
				startTurn: turnOf(2019, 1),
				access: 'election',
				status: 'active',
				endTurn: null,
				endReason: null,
				side: extra.side ?? null,
				portfolio: extra.portfolio ?? null
			}
		]
	});

	it('donne au thème Mandat ses classiques et une main d’au plus handSize cartes, pour chaque mandat et portefeuille', () => {
		const hand = content.balance.agenda.handSize;
		const roles: [string, GameState][] = [
			['opposition', holding('mandate.municipal_councillor', { side: 'opposition' })],
			['majorité', holding('mandate.municipal_councillor', { side: 'majority' })],
			...['mandate.mayor', 'mandate.regional_councillor', 'mandate.deputy', 'mandate.senator']
				.concat(['mandate.secretary_of_state', 'mandate.prime_minister'])
				.map((id): [string, GameState] => [id, holding(id)]),
			...content.portfolioIds.map((portfolio): [string, GameState] => [
				portfolio,
				holding('mandate.minister', { portfolio })
			])
		];
		for (const [role, state] of roles) {
			const cards = cardsOf(state, 'mandate');
			const drawn = cards.filter((id) => isDrawnCard(content.actions[id]!.card));
			expect([role, cards.length - drawn.length > 0]).toEqual([role, true]);
			expect(drawn.length).toBeLessThanOrEqual(hand);
		}
	});
});

describe('opportunités (B-16b)', () => {
	const start = createGame({ seed: 'opportunites' }, content);
	const withChance = (opportunityChancePercent: number): Content => ({
		...content,
		balance: {
			...content.balance,
			agenda: { ...content.balance.agenda, opportunityChancePercent }
		}
	});
	const opportunitiesOf = (state: GameState, catalogue: Content): string[] =>
		agendaDraw(state, catalogue)
			.flatMap((theme) => theme.cards)
			.filter((id) => catalogue.actions[id]!.card === 'opportunity');

	it('ne se présentent qu’à certains trimestres, au taux du barème, de façon reproductible', () => {
		const chance = content.balance.agenda.opportunityChancePercent;
		const turns = Array.from({ length: 400 }, (_, index) => index);
		const offered = turns.filter((turn) =>
			opportunityOffered(start.rng.seed, turn, 'personal.hiking_week', chance)
		).length;
		expect(offered / turns.length).toBeGreaterThan(chance / 100 - 0.08);
		expect(offered / turns.length).toBeLessThan(chance / 100 + 0.08);
		for (const turn of turns.slice(0, 20))
			expect(opportunityOffered(start.rng.seed, turn, 'personal.hiking_week', chance)).toBe(
				opportunityOffered(start.rng.seed, turn, 'personal.hiking_week', chance)
			);
	});

	it('n’apparaissent jamais à 0 % et passent avant la rotation quand elles se présentent', () => {
		const state = at(start, 2005, 2, 30);
		expect(opportunitiesOf(state, withChance(0))).toEqual([]);
		const always = withChance(100);
		const personal = agendaDraw(state, always).find((theme) => theme.themeId === 'personal')!.cards;
		const drawn = personal.filter((id) => isDrawnCard(always.actions[id]!.card));
		expect(drawn.length).toBeGreaterThan(0);
		expect(always.actions[drawn[0]!]!.card).toBe('opportunity');
	});

	it('ne s’épinglent pas', () => {
		expect(pinnableAction(content.actions['personal.hiking_week'])).toBe(false);
	});

	it('chaque thème compte au moins cinq cartes de rotation ou d’opportunité', () => {
		for (const theme of content.agendaThemes) {
			const families = new Set(
				content.actionIds
					.map((id) => content.actions[id]!)
					.filter(
						(action) =>
							isDrawnCard(action.card) &&
							content.actionCategories.find((category) => category.id === action.category)
								?.theme === theme.id
					)
					.map((action) => action.scale?.family ?? action.id)
			);
			expect(families.size, theme.id).toBeGreaterThanOrEqual(5);
		}
	});
});

describe('rotation seedée', () => {
	const start = createGame({ seed: 'rotation' }, content);
	const rotationOf = (state: GameState): string[] =>
		cardsOf(state, 'field').filter((id) => content.actions[id]!.card === 'rotation');

	it('reste identique pendant le trimestre et reproductible pour une même graine', () => {
		const state = at(start, 2031, 1);
		expect(rotationOf(state)).toEqual(rotationOf(state));
		const twin = at(createGame({ seed: 'rotation' }, content), 2031, 1);
		expect(rotationOf(twin)).toEqual(rotationOf(state));
		// Le plan en cours ne change pas le tirage.
		const view = projectView(state, [act('activism.leaflets')], content);
		expect(
			view.agenda.themes
				.find((theme) => theme.id === 'field')!
				.cards.map((card) => card.id)
				.filter((id) => content.actions[id]!.card === 'rotation')
		).toEqual(rotationOf(state));
	});

	it('change d’un trimestre à l’autre', () => {
		const draws = new Set(
			[1, 2, 3, 4].flatMap((quarter) =>
				[2031, 2032].map((year) => rotationOf(at(start, year, quarter as 1 | 2 | 3 | 4)).join(','))
			)
		);
		expect(draws.size).toBeGreaterThan(1);
	});

	it('n’avance pas le PRNG et ne modifie pas l’état', () => {
		const state = at(start, 2031, 1);
		const before = structuredClone(state);
		agendaDraw(state, content);
		projectView(state, [], content);
		const drawn = rotationOf(state)[0]!;
		previewPlan(state, { steps: [act(drawn)] }, content);
		expect(state).toEqual(before);
		expect(state.rng).toEqual(before.rng);
	});
});

describe('épinglage et cartes tirées', () => {
	const start = createGame({ seed: 'rotation' }, content);
	const late = at(start, 2031, 1);
	const field = agendaDraw(late, content).find((theme) => theme.themeId === 'field')!.cards;
	const drawn = field.find((id) => content.actions[id]!.card === 'rotation')!;
	const missing = [
		'activism.sunday_market',
		'activism.football_club',
		'activism.social_video',
		'activism.live_stream',
		'activism.hologram_rally'
	].find((id) => !field.includes(id))!;

	it('refuse une carte de rotation non tirée ce trimestre', () => {
		expect(missing).toBeDefined();
		const preview = previewPlan(late, { steps: [act(missing)] }, content);
		expect(preview.issues[0]).toMatchObject({ code: 'not_on_agenda' });
		expect(previewPlan(late, { steps: [act(drawn)] }, content).valid).toBe(true);
	});

	it('refuse d’épingler une carte de rotation et ne la reconduit jamais', () => {
		const preview = previewPlan(late, { steps: [act(drawn, true)] }, content);
		expect(preview.issues[0]).toMatchObject({ code: 'invalid_plan' });
		const carried = carryOverPlan(
			late,
			{ steps: [act(drawn, true), act('activism.leaflets', true)] },
			content
		);
		expect(carried.plan.steps).toEqual([act('activism.leaflets', true)]);
	});

	it('retire une carte de contexte épinglée quand son contexte prend fin, avec son motif', () => {
		const show = act('activism.agricultural_show', true);
		const q3 = at(start, 2000, 3);
		expect(previewPlan(q3, { steps: [show] }, content).valid).toBe(true);
		const q4 = at(start, 2000, 4);
		const carried = carryOverPlan(q4, { steps: [show] }, content);
		expect(carried.plan.steps).toEqual([]);
		expect(carried.removed[0]?.reason).toBe(
			content.actions['activism.agricultural_show']!.unavailableReason
		);
	});

	it('n’épingle depuis le contrôleur que les cartes « toujours là » et de contexte', () => {
		const game = new GameController({
			content,
			storage: null,
			now: () => '2026-11-28T10:00:00.000Z',
			newSeed: () => 'epingles'
		});
		game.newCareer();
		const rotation = game
			.snapshot()
			.view!.agenda.themes.flatMap((theme) => theme.cards)
			.find((card) => card.kind === 'rotation')!;
		expect(game.addStep(act(rotation.id))).toBe(true);
		expect(game.addStep(act('personal.rest'))).toBe(true);
		game.togglePin(0);
		game.togglePin(1);
		expect(game.snapshot().plan).toEqual([act(rotation.id), act('personal.rest', true)]);
		const steps = game.snapshot().view!.plan.steps;
		expect(steps.map((step) => step.pinnable)).toEqual([false, true]);
		expect(steps[1]).toMatchObject({ theme: 'personal', contextual: false, pinned: true });
	});
});

describe('validation des cartes du catalogue', () => {
	function validate(actions: readonly ActionDefinition[], extra: Record<string, unknown> = {}) {
		return validateContent({
			actions: {
				themes: [{ id: 'field', label: 'Terrain' }],
				categories: [{ id: 'activism', label: 'Militantisme', theme: 'field' }],
				...extra,
				actions
			},
			upgrades: fixtureUpgrades,
			balance: fixtureBalance,
			cast: fixtureCast,
			events: fixtureEvents,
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
	}
	/** Catalogue de test : chaque activité sans cible reçoit une carte valide. */
	const carded = (fixtureActions.actions as readonly ActionDefinition[]).map((action) =>
		action.procedure || action.target
			? action
			: { ...action, category: 'activism', card: 'always' as const, icon: 'mic' as const }
	);
	const messages = (result: ReturnType<typeof validate>): string[] =>
		result.ok ? [] : result.issues.map((issue) => issue.message);
	const [first, ...rest] = carded;

	it('accepte un catalogue où chaque activité a sa carte', () => {
		expect(messages(validate(carded))).toEqual([]);
	});

	it('refuse une icône hors de la liste fermée', () => {
		const result = validate([{ ...first!, icon: 'skull' as never }, ...rest]);
		expect(result.ok).toBe(false);
	});

	it('exige une icône avec la carte, et une mention de contexte pour la carte de contexte seule', () => {
		const noIcon = { ...first!, icon: undefined };
		expect(messages(validate([noIcon, ...rest]))).toContain('« card » et « icon » vont ensemble');
		expect(messages(validate([{ ...first!, card: 'context' }, ...rest]))).toContain(
			'une carte de contexte (et elle seule) porte une « contextNote »'
		);
		expect(
			messages(validate([{ ...first!, card: 'rotation', contextNote: 'Saison' }, ...rest]))
		).toContain('une carte de contexte (et elle seule) porte une « contextNote »');
	});

	it('refuse une activité sans carte et un thème inconnu', () => {
		const bare = { ...first!, card: undefined, icon: undefined };
		expect(messages(validate([bare, ...rest])).join(' ')).toContain('absente de l’agenda');
		expect(
			messages(
				validate(carded, {
					categories: [{ id: 'activism', label: 'Militantisme', theme: 'inconnu' }]
				})
			).join(' ')
		).toContain('catégorie sans thème de l’agenda connu');
	});

	it('refuse une carte sur une démarche ou une cible que le détail ne sait pas proposer', () => {
		expect(messages(validate([{ ...first!, procedure: true, timeCost: 0 }, ...rest]))).toContain(
			'une démarche ne figure pas dans l’agenda (pas de « card »)'
		);
		expect(messages(validate([{ ...first!, target: 'party' }, ...rest])).join(' ')).toContain(
			'une carte ciblée choisit sa cible dans le détail'
		);
	});

	it('associe un composant d’interface à chaque icône de la liste', () => {
		for (const name of ACTION_ICONS) expect(ACTION_ICON_COMPONENTS[name]).toBeDefined();
		const used = new Set(
			Object.values(content.actions).flatMap((action) => (action.icon ? [action.icon] : []))
		);
		for (const name of used) expect(ACTION_ICONS).toContain(name);
	});
});
