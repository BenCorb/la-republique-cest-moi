/**
 * Nom du personnage et diversité des noms (B-07, D-09) : identité tirée ou
 * saisie, exclusion des personnalités réelles, accords `{masculin|féminin}`.
 */
import { describe, expect, it } from 'vitest';
import { GameController } from '../../src/lib/game/app/controller.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { validateContent } from '../../src/lib/game/content/validate.ts';
import {
	agree,
	agreeDeep,
	checkInvariants,
	createGame,
	generatePerson,
	isExcludedName,
	normalizeName,
	resolveIdentity,
	suggestIdentity,
	createRng
} from '../../src/lib/game/engine/index.ts';
import {
	fixtureActions,
	fixtureBalance,
	fixtureCareer,
	fixtureCast,
	fixtureContent,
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
const AGREEMENT_LEFT = /\{[^{}]*\|[^{}]*\}/u;

describe('identité du joueur', () => {
	it('tire prénom, nom et accord depuis la seed, sans décaler la partie', () => {
		const game = createGame({ seed: 'identité' }, content);
		const { identity } = game.player;
		expect(identity).toEqual(suggestIdentity('identité', 0, null, content));
		expect(content.world.names[identity.gender]).toContain(identity.firstName);
		expect(content.world.names.last).toContain(identity.lastName);
		// Le reste de la partie ne dépend pas du nom choisi.
		const named = createGame(
			{ seed: 'identité', identity: { firstName: 'Zoé', lastName: 'Martin', gender: 'female' } },
			content
		);
		expect({ ...named, player: { ...named.player, identity }, replay: game.replay }).toEqual(game);
		expect(checkInvariants(named, content)).toEqual([]);
	});

	it('garde la saisie nettoyée et tire seulement ce qui manque', () => {
		const identity = resolveIdentity(
			'saisie',
			{ firstName: '  Anne-Sophie   {de}  ', lastName: '', gender: 'female' },
			content
		);
		expect(identity.firstName).toBe('Anne-Sophie de');
		expect(identity.gender).toBe('female');
		expect(content.world.names.last).toContain(identity.lastName);
		expect(normalizeName('x'.repeat(60))).toHaveLength(40);
		expect(normalizeName(' | ')).toBe('');
	});

	it('propose un autre nom à chaque tirage, à l’accord demandé', () => {
		const names = new Set<string>();
		for (let attempt = 0; attempt < 20; attempt += 1) {
			const identity = suggestIdentity('tirages', attempt, 'male', content);
			expect(identity.gender).toBe('male');
			expect(content.world.names.male).toContain(identity.firstName);
			names.add(`${identity.firstName} ${identity.lastName}`);
		}
		expect(names.size).toBeGreaterThan(15);
		expect(suggestIdentity('tirages', 3, 'male', content)).toEqual(
			suggestIdentity('tirages', 3, 'male', content)
		);
	});

	it('reprend au lancement le nom proposé à l’écran de création', () => {
		const controller = new GameController({
			content,
			storage: null,
			now: () => '2026-11-29T10:00:00.000Z',
			newSeed: () => 'création-écran'
		});
		const proposed = controller.suggestIdentity(0, null);
		controller.newCareer();
		expect(controller.snapshot().view?.profile.name).toBe(
			`${proposed.firstName} ${proposed.lastName}`
		);
	});
});

describe('catalogue de noms', () => {
	const { names } = content.world;

	it('compte environ 150 prénoms par genre et 200 noms (D-09)', () => {
		expect(names.female.length).toBeGreaterThanOrEqual(140);
		expect(names.male.length).toBeGreaterThanOrEqual(140);
		expect(names.last.length).toBeGreaterThanOrEqual(190);
	});

	it('ne tire jamais une personnalité réelle exclue', () => {
		expect(isExcludedName('Martine', 'Aubry', names)).toBe(true);
		expect(isExcludedName('Paul', 'Chirac', names)).toBe(true);
		expect(isExcludedName('Martine', 'Garnier', names)).toBe(false);
		for (let attempt = 0; attempt < 300; attempt += 1) {
			const { firstName, lastName } = suggestIdentity('exclusion', attempt, null, content);
			expect(isExcludedName(firstName, lastName, names)).toBe(false);
		}
	});

	it('saute une combinaison exclue pour un personnage généré', () => {
		const spec = {
			tags: [],
			epithet: null,
			renewal: null,
			partyId: null,
			minAge: 40,
			maxAge: 50,
			successorOf: null
		};
		for (let seed = 0; seed < 50; seed += 1) {
			const { character } = generatePerson(spec, 0, {}, createRng(`pnj-${seed}`), fixtureContent);
			expect(character.name).not.toBe('Claude Durand');
		}
	});
});

describe('validation des noms', () => {
	const raw = () => ({
		actions: fixtureActions,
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
	const messages = (result: ReturnType<typeof validateContent>) =>
		result.ok ? [] : result.issues.map((issue) => `${issue.source} ${issue.path} ${issue.message}`);

	it('refuse un nom de famille exclu au catalogue et une personnalité dans la distribution', () => {
		const result = validateContent({
			...raw(),
			world: {
				...fixtureWorld,
				names: { ...fixtureWorld.names, last: [...fixtureWorld.names.last, 'Chirac'] }
			},
			cast: {
				...fixtureCast,
				cast: fixtureCast.cast.map((member, index) =>
					index === 0 ? { ...member, name: 'le docteur Claude Durand' } : member
				)
			}
		});
		expect(messages(result)).toEqual(
			expect.arrayContaining([
				'world.json names.last[6] nom de famille exclu (personnalité réelle) : Chirac',
				'cast.json cast[0].name nom d’une personnalité réelle exclue : Claude Durand'
			])
		);
	});

	it('refuse un accord mal formé', () => {
		const result = validateContent({
			...raw(),
			epitaphs: {
				...fixtureEpitaphs,
				obituaries: fixtureEpitaphs.obituaries.map((obituary, index) =>
					index === 0
						? { ...obituary, text: 'Jamais {élu|élue|élus}, ni { battu|battue}.' }
						: obituary
				)
			}
		});
		expect(messages(result)).toEqual(
			expect.arrayContaining([
				'epitaphs.json obituaries[0].text accord mal formé : {élu|élue|élus}',
				'epitaphs.json obituaries[0].text accord mal formé : { battu|battue}'
			])
		);
	});
});

describe('accords', () => {
	it('résout la forme masculine ou féminine', () => {
		expect(agree('Vous êtes {élu|élue}, {seul|seule}.', 'female')).toBe('Vous êtes élue, seule.');
		expect(agree('Vous êtes {élu|élue}, {seul|seule}.', 'male')).toBe('Vous êtes élu, seul.');
		expect(agree('Sans accord {subject}.', 'female')).toBe('Sans accord {subject}.');
		expect(agreeDeep({ list: ['{il|elle}'], n: 3, none: null }, 'female')).toEqual({
			list: ['elle'],
			n: 3,
			none: null
		});
	});

	it('ne laisse aucun accord non résolu dans la projection, aux deux genres', () => {
		for (const gender of ['female', 'male'] as const) {
			const game = createGame(
				{ seed: `accord-${gender}`, identity: { gender, firstName: 'Camille', lastName: 'Morel' } },
				content
			);
			const view = projectView(game, [], content);
			expect(view.profile.name).toBe('Camille Morel');
			expect(JSON.stringify(view)).not.toMatch(AGREEMENT_LEFT);
		}
	});
});
