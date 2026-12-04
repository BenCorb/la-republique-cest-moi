/**
 * Nettoyage B-31 : train de vie et milieu d'origine (N5b), chiffre net des
 * leviers (N5a), campagne du colistier (N7), mode de scrutin retiré (N3).
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { colistierNote, leverNote } from '../../src/lib/game/app/view/levers.ts';
import { lifestyleNote } from '../../src/lib/game/app/view/wealth.ts';
import {
	createGame,
	evaluateCondition,
	leverContext,
	leveredAction,
	levelsAboveOrigin,
	supportReference,
	type Campaign,
	type GameState,
	type LeverContext,
	type MandateInstance
} from '../../src/lib/game/engine/index.ts';
import { campaignScore, playerEntry } from '../../src/lib/game/engine/career.ts';

const content = loadContent();
const GROUP = content.wealth.aboveOrigin.group;
const PER_LEVEL = content.wealth.aboveOrigin.supportPerLevel;

const game = (origin: string, lifestyle?: string): GameState => {
	const state = createGame({ seed: `milieu-${origin}`, origin }, content);
	return lifestyle ? { ...state, player: { ...state.player, lifestyle } } : state;
};

const councillor: MandateInstance = {
	instanceId: 'term.1',
	mandateId: 'mandate.municipal_councillor',
	startTurn: 0,
	access: 'election',
	status: 'active',
	endTurn: null,
	endReason: null,
	side: 'majority',
	portfolio: null
};

describe('train de vie au-dessus de son milieu (B-31, N5b)', () => {
	it('compte les niveaux au-dessus pour les origines non aisées seulement', () => {
		expect(levelsAboveOrigin('lifestyle.comfortable', 'origin.working_class', content)).toBe(1);
		expect(levelsAboveOrigin('lifestyle.lavish', 'origin.middle_class', content)).toBe(2);
		expect(levelsAboveOrigin('lifestyle.frugal', 'origin.working_class', content)).toBe(0);
		expect(levelsAboveOrigin('lifestyle.lavish', 'origin.upper_class', content)).toBe(0);
		expect(levelsAboveOrigin('lifestyle.lavish', 'origin.political_dynasty', content)).toBe(0);
	});

	it('tire vers le bas le soutien de référence des classes populaires', () => {
		const modest = game('origin.working_class');
		const lavish = game('origin.working_class', 'lifestyle.lavish');
		const reference = (state: GameState): number =>
			supportReference(GROUP, state.player, [], 0, content);
		expect(reference(modest) - reference(lavish)).toBe(2 * PER_LEVEL);
		// Les autres groupes ne bougent pas.
		expect(supportReference('support.middle_class', lavish.player, [], 0, content)).toBe(
			supportReference('support.middle_class', modest.player, [], 0, content)
		);
		// Une origine aisée n'en paie rien.
		const upper = game('origin.upper_class', 'lifestyle.lavish');
		const upperComfort = game('origin.upper_class');
		expect(supportReference(GROUP, upper.player, [], 0, content)).toBe(
			supportReference(GROUP, upperComfort.player, [], 0, content)
		);
	});

	it('le dit sur les trains de vie du patrimoine et dans les dépenses fixes', () => {
		const state = game('origin.working_class');
		expect(lifestyleNote('lifestyle.comfortable', state, content)).toMatch(
			/^Apaise : − 6 de stress par trimestre\. Au-dessus de votre milieu : soutien des classes populaires tiré vers le bas \(− 5\)/
		);
		expect(lifestyleNote('lifestyle.frugal', state, content)).toBeNull();
		const upper = game('origin.upper_class');
		expect(lifestyleNote('lifestyle.modest', upper, content)).toBe(
			'Apaise : − 4 de stress par trimestre. Sous le train de vie de votre milieu : + 3 de stress par trimestre.'
		);
		const view = projectView(game('origin.working_class', 'lifestyle.lavish'), [], content);
		expect(view.fixed.map((line) => line.key)).toContain('above-origin');
		const notes = view.wealth.lifestyleActions.map((action) => action.note);
		expect(notes.some((note) => note?.includes('Au-dessus de votre milieu'))).toBe(true);
	});

	it('expose l’élu au-dessus de son milieu à un article de presse', () => {
		const when = content.events['press.lifestyle_article']!.when!;
		const elected = (state: GameState): GameState => ({ ...state, mandates: [councillor] });
		expect(
			evaluateCondition(elected(game('origin.working_class', 'lifestyle.comfortable')), when)
		).toBe(true);
		expect(evaluateCondition(game('origin.working_class', 'lifestyle.comfortable'), when)).toBe(
			false
		);
		expect(evaluateCondition(elected(game('origin.working_class')), when)).toBe(false);
		expect(evaluateCondition(elected(game('origin.upper_class', 'lifestyle.lavish')), when)).toBe(
			false
		);
		// La condition suit la règle : toute origine non aisée, tout train de vie au-dessus.
		for (const originId of content.originIds) {
			for (const lifestyleId of content.lifestyleIds) {
				const state = elected(game(originId, lifestyleId));
				expect(evaluateCondition(state, when), `${originId} ${lifestyleId}`).toBe(
					levelsAboveOrigin(lifestyleId, originId, content) > 0
				);
			}
		}
	});
});

describe('un seul chiffre net sur les cartes (B-31, N5a)', () => {
	it('compose levier et rendements décroissants en un chiffre par groupe', () => {
		const state = game('origin.working_class');
		const meeting = content.actions['activism.public_meeting']!;
		const base = leverContext(state, content);
		const context: LeverContext = {
			...base,
			levels: { ...base.levels, activists: 3 },
			climb: { 'support.working_class': 35 }
		};
		const note = leverNote(meeting, context, state, content)!;
		// ×2 pour le levier des soutiens, ×0,7 net pour les classes populaires freinées.
		expect(note).toMatch(/classes populaires : ×0,7 \(soutien déjà acquis/);
		expect(note).not.toMatch(/gains à/);
		const lived = leveredAction(meeting, context, content);
		expect(lived.effects).toContainEqual({
			op: 'addSupport',
			group: 'support.working_class',
			value: 1
		});
	});
});

describe('campagne du colistier (B-31, N7)', () => {
	const state = game('origin.working_class');
	const campaign: Campaign = {
		campaignId: 'campaign.1',
		ballotId: 'ballot.1',
		electionId: 'election.municipal',
		declaredTurn: 0,
		partyId: 'party.ps',
		invested: true,
		preparation: 20,
		advanceCents: 0,
		opponentId: null,
		status: 'running',
		playerPercent: null,
		reason: null,
		role: 'colistier',
		listRank: 4,
		resultTurn: null
	};

	it('fait compter sa préparation comme celle d’une tête de liste', () => {
		const parts = {
			player: { ...state.player, popularity: 0 },
			career: { mandates: [], campaigns: [] },
			characters: {}
		};
		const colistier = playerEntry(campaign, [], false, parts, content).weight;
		// Aux municipales (B-32), la préparation pèse au taux d'une tête de liste municipale.
		const local = content.balance.elections.contests.local;
		expect(colistier).toBe((20 * local.headPreparationPercent) / 100);
		// Ailleurs (régionales), comme la préparation d'une tête de liste ordinaire.
		const regional = playerEntry(
			{ ...campaign, electionId: 'election.regional' },
			[],
			false,
			parts,
			content
		).weight;
		const head = campaignScore(
			{ ...campaign, role: 'head', invested: false },
			0,
			1_000,
			0,
			false,
			content
		);
		expect(regional).toBe(head);
		expect(regional).toBe(10);
	});

	it('l’affiche sur les cartes qui préparent la campagne', () => {
		const running = { ...state, campaigns: [campaign] };
		const canvass = content.actions['campaign.canvass']!;
		expect(colistierNote(canvass, running, content)).toMatch(
			/^Colistier : effet plein\. Votre préparation renforce la liste du /
		);
		expect(colistierNote(canvass, state, content)).toBeNull();
		expect(colistierNote(content.actions['personal.family_dinner']!, running, content)).toBeNull();
	});
});

describe('mode de scrutin retiré (B-31, N3)', () => {
	it('ne propose plus que quatre institutions', () => {
		expect(content.institutionParameterIds).not.toContain('institution.ballot');
		expect(content.institutionParameterIds).toHaveLength(4);
		expect(Object.hasOwn(content.events, 'institutions.list_rank')).toBe(false);
	});
});
