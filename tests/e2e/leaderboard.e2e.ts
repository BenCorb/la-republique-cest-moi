import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page, type Route } from '@playwright/test';
import { transition } from '../../src/lib/game/engine/index.ts';
import { createEnvelope, exportSave } from '../../src/lib/game/persistence/index.ts';
import { encodeChallenge, minorVersion } from '../../src/lib/game/leaderboard/index.ts';
import { playCareer } from '../support/play.ts';
import { loadContentFromFiles } from './support/content.ts';

/**
 * Défis et classement en ligne (B-27). Le service n'est jamais appelé pour de
 * vrai : ses réponses sont simulées, ou l'appel échoue (service injoignable).
 */
const content = loadContentFromFiles();
const API = 'https://classement.bencorb.com/api';
/** Version mineure du jeu construit : un défi d'une autre version est refusé. */
const GAME_VERSION = minorVersion(
	(JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version
);

/**
 * Carrière qui atteint l'objectif « député », puis se retire : bilan avec un record.
 * Écrite sous un chemin ASCII : Chromium refuse d'importer un fichier dont le
 * chemin porte des accents (comme le dossier de sortie de ces tests).
 */
function finishedRecordSave(): string {
	const path = join(mkdtempSync(join(tmpdir(), 'classement-')), 'record.json');
	let state = playCareer(
		{
			seed: 'a4',
			ambition: 'ambition.deputy',
			origin: 'origin.political_dynasty',
			identity: { firstName: 'Zoé', lastName: 'Secrète', gender: 'female' }
		},
		content,
		{ maxTurns: 60, untilAmbition: true }
	);
	const retired = transition(
		state,
		{ type: 'commitTurn', plan: { steps: [{ kind: 'action', id: 'personal.retire' }] } },
		content
	);
	if (!retired.ok) throw new Error(retired.error.message);
	state = retired.state;
	writeFileSync(path, exportSave(createEnvelope(state, content, '2026-12-01T10:00:00.000Z')).text);
	return path;
}

async function openRecordSave(page: Page, path: string): Promise<void> {
	await page.goto('./');
	await expect(page.getByRole('button', { name: 'Importer une sauvegarde' })).toBeVisible();
	await page.getByTestId('import-input').setInputFiles(path);
	await expect(page.getByTestId('record')).toBeVisible();
}

test.describe('défis et classement (B-27)', () => {
	test('publie le record : rejeu sans nom du personnage, rang affiché', async ({ page }) => {
		const file = finishedRecordSave();
		let sent: unknown = null;
		let polls = 0;
		await page.route(`${API}/records`, async (route: Route) => {
			sent = route.request().postDataJSON();
			await route.fulfill({ status: 202, json: { id: 'abc', status: 'queued', position: 2 } });
		});
		await page.route(`${API}/records/abc`, async (route: Route) => {
			polls += 1;
			await route.fulfill({
				json:
					polls < 2
						? { id: 'abc', status: 'running' }
						: {
								id: 'abc',
								status: 'accepted',
								quarters: 30,
								rank: 2,
								total: 7,
								ambition: 'ambition.deputy',
								origin: 'origin.political_dynasty',
								engagement: 'engagement.union',
								challenge: 'a5-0231820',
								duplicate: false
							}
			});
		});
		await openRecordSave(page, file);
		await expect(page.getByTestId('record')).toContainText('Députée en 10 trimestres');

		await page.getByTestId('publish-record').click();
		const dialog = page.getByTestId('publish-dialog');
		await dialog.getByTestId('pseudonym-input').fill('ab');
		await dialog.getByTestId('publish-send').click();
		await expect(dialog.getByTestId('publish-error')).toContainText('3 à 24 caractères');
		await dialog.getByTestId('pseudonym-input').fill('Marianne 93');
		await dialog.getByTestId('publish-send').click();
		await expect(dialog.getByTestId('publish-result')).toContainText('2e');
		await expect(dialog.getByTestId('publish-result')).toContainText('sur 7');
		expect(JSON.stringify(sent)).not.toContain('Secrète');
		expect(sent).toMatchObject({ protocol: 1, pseudonym: 'Marianne 93' });

		// Le classement de l'objectif s'ouvre à l'accueil, ligne du joueur surlignée.
		await page.route(`${API}/leaderboard?**`, (route: Route) =>
			route.fulfill({
				json: {
					version: GAME_VERSION,
					total: 2,
					entries: [
						{
							rank: 1,
							pseudonym: 'Jaurès du 81',
							quarters: 8,
							ambition: 'ambition.deputy',
							origin: 'origin.working_class',
							engagement: 'engagement.union',
							challenge: 'x-0200000',
							submittedOn: '2026-12-01'
						},
						{
							rank: 2,
							pseudonym: 'Marianne 93',
							quarters: 30,
							ambition: 'ambition.deputy',
							origin: 'origin.political_dynasty',
							engagement: 'engagement.union',
							challenge: 'a5-0231820',
							submittedOn: '2026-12-01'
						}
					]
				}
			})
		);
		await dialog.getByRole('button', { name: 'Voir le classement' }).click();
		const table = page.getByTestId('leaderboard-table');
		await expect(table).toBeVisible();
		await expect(page.getByTestId('leaderboard-ambition')).toHaveValue('ambition.deputy');
		await expect(table.locator('tr[data-mine]')).toContainText('Marianne 93');
	});

	test('le service injoignable n’empêche rien', async ({ page }) => {
		const file = finishedRecordSave();
		await page.route(`${API}/**`, (route: Route) => route.abort());
		await openRecordSave(page, file);
		await page.getByTestId('publish-record').click();
		const dialog = page.getByTestId('publish-dialog');
		await dialog.getByTestId('pseudonym-input').fill('Marianne');
		await dialog.getByTestId('publish-send').click();
		await expect(dialog.getByTestId('publish-error')).toContainText('injoignable');
		await dialog.getByRole('button', { name: 'Annuler' }).click();
		// Le reste du jeu continue : retour à l'accueil, onglet Classement.
		await page.getByRole('button', { name: 'Accueil', exact: true }).click();
		await page.getByTestId('home-leaderboard').click();
		await expect(page.getByTestId('leaderboard')).toContainText('injoignable');
	});

	test('un lien de défi ouvre la création verrouillée sur la même partie', async ({ page }) => {
		const code = encodeChallenge(
			{
				version: GAME_VERSION,
				seed: 'défi-entre-amis',
				origin: 'origin.upper_class',
				engagement: 'engagement.press',
				region: content.regionIds[2]!,
				ambition: 'ambition.minister',
				startingJob: null
			},
			content
		);
		await page.goto(`./?defi=${encodeURIComponent(code)}`);
		await expect(page.getByTestId('challenge-banner')).toBeVisible();
		await expect(page.getByRole('radio', { name: /Grande bourgeoisie/ })).toBeChecked();
		await expect(page.getByRole('radio', { name: /Grande bourgeoisie/ })).toBeDisabled();
		await expect(page.getByTestId('seed-input')).toHaveValue('défi-entre-amis');
		await expect(page.getByTestId('seed-input')).toBeDisabled();
		await page.getByRole('button', { name: 'Commencer la carrière' }).click();
		await expect(page.getByTestId('game-date')).toHaveText('T1 2000 · 30 ans');
		const stored = await page.evaluate(() =>
			window.localStorage.getItem('la-republique-cest-moi:save')
		);
		const saved = JSON.parse(stored!) as { state: { replay: { config: unknown } } };
		expect(saved.state.replay.config).toMatchObject({
			seed: 'défi-entre-amis',
			origin: 'origin.upper_class',
			engagement: 'engagement.press',
			ambition: 'ambition.minister'
		});
	});

	test('un défi d’une autre version est expliqué à l’accueil', async ({ page }) => {
		await page.goto('./?defi=graine-0900000');
		await expect(page.getByRole('alert')).toContainText('version 0.9');
		await expect(page.getByRole('heading', { name: 'Qui êtes-vous ?' })).toHaveCount(0);
	});
});
