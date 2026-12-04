import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
	applyPoliticalEffect,
	commitTurn,
	createGame,
	transition,
	turnOf
} from '../../src/lib/game/engine/index.ts';
import { formatDelta, formatResource } from '../../src/lib/game/app/format.ts';
import { createEnvelope, exportSave } from '../../src/lib/game/persistence/index.ts';
import { loadContentFromFiles } from './support/content.ts';

/** Ouvre le jeu avec une seed imposée (paramètre d'essai `?seed=`) et lance une carrière. */
async function startCareer(page: Page, seed = 'e2e'): Promise<void> {
	await page.goto(`./?seed=${seed}`);
	await page.getByRole('button', { name: 'Nouvelle carrière' }).click();
	// Région d'origine proposée par défaut (P3-16).
	await expect(page.getByRole('combobox', { name: 'Région' })).toHaveValue('region.normandie');
	await page.getByRole('button', { name: 'Commencer la carrière' }).click();
	await expect(page.getByTestId('game-date')).toHaveText('T1 2000 · 30 ans');
}

/**
 * Ajoute une activité depuis l'agenda en cartes (B-11) : thème, carte, puis
 * « Ajouter au trimestre » dans la fiche en surimpression, qui se referme.
 */
async function addFromAgenda(
	page: Page,
	theme: string,
	card: string,
	label: string
): Promise<void> {
	await page.getByTestId(`theme-${theme}`).click();
	await page.getByTestId(`card-${card}`).click();
	await page
		.getByTestId('card-detail')
		.getByRole('button', { name: `Ajouter « ${label} » au plan` })
		.click();
	await expect(page.getByTestId('card-detail')).toHaveCount(0);
}

/**
 * Ouvre un onglet de la coque (D-02) et déplie les sections demandées
 * (identifiants de `SectionId` : situation, elections, team…).
 */
async function openTab(page: Page, tab: string, ...sections: string[]): Promise<void> {
	await page
		.getByRole('navigation', { name: 'Écrans de la partie' })
		.getByRole('button', { name: tab, exact: true })
		.click();
	for (const id of sections) {
		// Onglets en tableau de bord (B-19) : le détail d'une carte se déplie sous son
		// bouton « fold » ; les sections de l'onglet Trimestre gardent leur en-tête repliable.
		// Sections en cartes sans dépliant (refonte B-21) : rien à déplier.
		const fold = page.getByTestId(`section-${id}-toggle`);
		const toggle =
			(await fold.count()) > 0
				? fold
				: page.getByTestId(`section-${id}`).locator('button[aria-expanded]').first();
		if ((await toggle.count()) === 0) continue;
		if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
	}
}

/** Journal : toutes les années plutôt que la plus récente seule (B-21). */
async function showAllYears(page: Page): Promise<void> {
	const select = page.getByTestId('journal-year');
	if ((await select.count()) > 0) await select.selectOption('all');
}

/** Annonce la retraite depuis la barre du bas, avec confirmation (D-08). */
async function retire(page: Page): Promise<void> {
	await page.getByRole('button', { name: 'Se retirer de la vie politique' }).click();
	const confirm = page.getByTestId('retire-dialog');
	await expect(confirm).toBeVisible();
	await confirm.getByRole('button', { name: 'Annoncer ma retraite' }).click();
	await expect(page.getByTestId('retirement-announced')).toBeVisible();
}

/** Bouton d'un onglet de la navigation. */
const tabButton = (page: Page, tab: string) =>
	page
		.getByRole('navigation', { name: 'Écrans de la partie' })
		.getByRole('button', { name: tab, exact: true });

/** Boutons qui poursuivent après une note de cabinet ou le résultat d'un choix (P3-14). */
const MOVE_ON = /^(Préparer ce trimestre|Voir la décision|Continuer|Décision suivante)/u;

/** Referme la note de cabinet si elle est ouverte (P3-14). */
async function closeNote(page: Page): Promise<void> {
	const note = page.getByTestId('quarter-note');
	if (await note.isVisible()) await note.getByRole('button', { name: MOVE_ON }).click();
}

/** Valide le trimestre, puis referme la note de cabinet qui le suit (P3-14). */
async function nextQuarter(page: Page): Promise<void> {
	await page.getByRole('button', { name: 'Trimestre suivant' }).click();
	await closeNote(page);
}

/**
 * Referme notes et résultats, et tranche les décisions en prenant le premier
 * choix disponible.
 */
async function settleDecisions(page: Page): Promise<void> {
	const dialog = page.getByRole('dialog');
	for (let index = 0; index < 12 && (await dialog.isVisible()); index += 1) {
		const moveOn = dialog.getByRole('button', { name: MOVE_ON });
		if ((await moveOn.count()) > 0) await moveOn.first().click();
		else await dialog.getByRole('button').and(page.locator(':enabled')).first().click();
	}
}

/** Valide des trimestres vides jusqu'à l'apparition d'une décision (au plus `limit`). */
async function advanceUntilDecision(page: Page, limit = 40): Promise<void> {
	const decision = page.getByTestId('decision-dialog');
	for (let index = 0; index < limit; index += 1) {
		await closeNote(page);
		if (await decision.isVisible()) return;
		await page.getByRole('button', { name: 'Trimestre suivant' }).click();
	}
	await closeNote(page);
	await expect(decision).toBeVisible();
}

test.describe('parcours de jeu', () => {
	test('planifie, valide un trimestre et le retrouve au journal', async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		// Seed où le free-lance (rotation) est tiré au premier trimestre (B-16b).
		await startCareer(page, 'e2e-plan');

		await expect(page.getByTestId('save-status')).toContainText('Sauvegardé');
		// Agenda en cartes (B-11) : thème, carte, détail ; compteur d'occurrences par thème.
		await addFromAgenda(page, 'network', 'network.meet_officials', 'Rencontrer des élus locaux');
		await addFromAgenda(
			page,
			'personal',
			'personal.freelance',
			'Accepter des missions en free-lance'
		);
		await expect(page.getByTestId('time-used')).toHaveText('50/100');
		await expect(page.getByTestId('theme-network')).toContainText('1 au plan');
		await addFromAgenda(page, 'field', 'activism.leaflets', 'Distribuer des tracts');
		await page.getByTestId('card-activism.leaflets').click();
		await page
			.getByRole('button', { name: 'Retirer une occurrence de « Distribuer des tracts » du plan' })
			.click();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('time-used')).toHaveText('50/100');

		// Hors de portée : jamais montrée, le joueur la découvre en jouant (30 novembre 2026).
		await expect(page.getByTestId('card-activism.public_meeting')).toHaveCount(0);
		await expect(
			page.getByRole('button', { name: 'Ajouter « Organiser une réunion publique » au plan' })
		).toHaveCount(0);

		await nextQuarter(page);
		await expect(page.getByTestId('game-date')).toHaveText('T2 2000 · 30 ans');
		// Gain aléatoire du free-lance et effets du territoire tiré (P3-16) : valeurs
		// attendues calculées par le même moteur et la même seed.
		const content = loadContentFromFiles();
		const expected = transition(
			createGame({ seed: 'e2e-plan' }, content),
			commitTurn({
				steps: [
					{ kind: 'action', id: 'network.meet_officials' },
					{ kind: 'action', id: 'personal.freelance' }
				]
			}),
			content
		);
		if (!expected.ok) throw new Error(expected.error.message);
		// Influence du profil, du territoire et de la rencontre d'élus (tirée dans sa fourchette, B-12).
		await expect(page.getByTestId('resource-influence')).toHaveText(
			String(expected.state.resources.influence)
		);
		// Territoire d'origine : commune tirée, département et région par défaut.
		await expect(page.getByTestId('header-territory')).toContainText(
			expected.state.player.territory.homeTown.name
		);
		await expect(page.getByTestId('header-territory')).toContainText('Normandie');
		await expect(page.getByTestId('resource-personalCashCents')).toHaveText(
			formatResource('personalCashCents', expected.state.resources.personalCashCents)
		);

		await openTab(page, 'Journal');
		await expect(page.getByRole('heading', { name: 'T1 2000' })).toBeVisible();
		// Gain tiré dans sa fourchette (B-12) : lu au journal du même moteur.
		const resolved = expected.state.history.find((entry) => entry.type === 'turn.resolved');
		const officials =
			resolved?.type === 'turn.resolved'
				? resolved.steps.find((step) => step.id === 'network.meet_officials')
				: undefined;
		const gain = officials?.changes.find((change) => change.resource === 'influence')?.delta ?? 0;
		await expect(
			page.getByText(`Rencontrer des élus locaux — Influence ${formatDelta('influence', gain)}`)
		).toBeVisible();
		expect(errors).toEqual([]);
	});

	test('choisit la région d’origine à la création', async ({ page }) => {
		await page.goto('./?seed=e2e-region');
		await page.getByRole('button', { name: 'Nouvelle carrière' }).click();
		await page.getByRole('combobox', { name: 'Région' }).selectOption({ label: 'Bretagne' });
		await expect(page.getByTestId('region-departments')).toContainText('Finistère');
		await page.getByRole('button', { name: 'Commencer la carrière' }).click();
		await expect(page.getByTestId('header-territory')).toContainText('Bretagne');
		await openTab(page, 'Trimestre', 'situation');
		await expect(page.getByTestId('territory')).toContainText('Votre terre d’élection');
	});

	test('choisit le terrain d’engagement et en reçoit les actions (P3-17)', async ({ page }) => {
		await page.goto('./?seed=e2e-terrain');
		await page.getByRole('button', { name: 'Nouvelle carrière' }).click();
		await expect(page.getByRole('group', { name: 'Terrain d’engagement' })).toBeVisible();
		await expect(page.getByRole('radio', { name: /Vie associative/u })).toBeChecked();
		await page.getByRole('radio', { name: /Syndicalisme/u }).check();
		await expect(page.getByTestId('engagement-actions').first()).toContainText(
			'Tenir la permanence syndicale'
		);
		await page.getByRole('button', { name: 'Commencer la carrière' }).click();
		await openTab(page, 'Trimestre', 'situation');
		await expect(page.getByText(/· Syndicalisme ·/u)).toBeVisible();
		await page.getByTestId('theme-personal').click();
		await expect(page.getByTestId('card-engagement.union.office')).toContainText(
			'Tenir la permanence syndicale'
		);
	});

	test('affiche le calendrier électoral et la fonction principale', async ({ page }) => {
		await startCareer(page, 'e2e-carriere');
		await expect(page.getByTestId('header-function')).toHaveText(/^Fonction\s*:\s*Sans mandat$/u);
		await openTab(page, 'Ma commune', 'elections', 'mandates');
		await expect(page.getByTestId('main-function')).toHaveText('Fonction principale : Sans mandat');
		// Couleur de la commune et maire sortant (B-32).
		await expect(page.getByTestId('commune-colour-label')).not.toBeEmpty();
		await expect(page.getByTestId('commune-mayor')).not.toBeEmpty();
		await expect(page.getByTestId('commune-forces').getByRole('listitem')).toHaveCount(5);
		// Scrutins en cartes, fiche au clic (refonte B-21).
		const municipal = page.getByTestId('ballot-card-ballot.1');
		await expect(municipal).toContainText(/municipales/i);
		await expect(municipal).toContainText('T1 2001');
		await expect(municipal).toContainText('Dépôt avant le T3 2000');
		await expect(page.getByTestId('cumul')).toContainText('Cumul 0/3');
		// Soutiens : section de l'onglet Trimestre (D-02).
		await openTab(page, 'Trimestre', 'supports');
		await expect(page.getByTestId('support-support.working_class')).toContainText(
			'Classes populaires (40 % de l’électorat)'
		);
		await expect(page.getByTestId('support-support.apparatus')).toContainText('Appareil du parti');
		await expect(page.getByRole('meter', { name: 'Popularité' }).first()).toBeVisible();
		await openTab(page, 'Ma commune');

		// Candidature aux municipales, puis sondage de la campagne en cours.
		// Démarche sans temps (B-05) : « Signé · Annuler », listée à part au carnet.
		const remaining = await page.getByTestId('time-remaining').textContent();
		await page.getByTestId('open-ballot-ballot.1').click();
		const ballotSheet = page.getByTestId('ballot-sheet');
		await expect(ballotSheet).toContainText('Candidatures closes au T3 2000');
		await ballotSheet
			.getByRole('button', { name: 'Se présenter : Élections municipales du T1 2001' })
			.click();
		await ballotSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await expect(municipal).toContainText('Signé');
		await expect(page.getByTestId('plan-procedures')).toContainText('Démarches signées · 1');
		await expect(page.getByTestId('time-remaining')).toHaveText(remaining ?? '');
		await nextQuarter(page);
		// Un événement peut survenir : il ne fait pas partie de ce parcours.
		await expect(page.getByTestId('game-date')).toHaveText('T2 2000 · 30 ans');
		await settleDecisions(page);
		// Pastille d'onglet et carte de campagne (B-19) : préparation et engagements visibles.
		// Onglets par arène (B-30) : la campagne marque l'onglet de son arène.
		await expect(page.getByTestId('tab-badge-commune')).toHaveText('Campagne en cours');
		await expect(tabButton(page, 'Ma commune')).toHaveAccessibleDescription('Campagne en cours');
		await openTab(page, 'Ma commune');
		await expect(page.getByTestId('campaign-summary-campaign.1')).toContainText('Prép.');
		await page.getByTestId('open-ballot-ballot.1').click();
		await expect(ballotSheet).toContainText('Candidature déclarée');
		await expect(page.getByTestId('poll-campaign.1')).toContainText(/Sondage\s*\d+ à \d+ %/u);
		await expect(page.getByTestId('opponent-campaign.1')).toContainText('Adversaire : ');
		await expect(page.getByTestId('opponent-campaign.1')).not.toContainText('prochain trimestre');

		// Engagements tirés à la déclaration (B-14) : quatre cartes propres au scrutin (P3-22).
		const pledges = page.getByTestId('pledge-campaign-campaign.1');
		await expect(pledges).toContainText('Élections municipales (');
		await expect(pledges).toContainText('engagements 0/3');
		await expect(pledges).toContainText('4 thèmes tirés pour cette campagne');
		await expect(pledges).toContainText('Fonction visée : ');
		const offers = pledges.locator('[data-testid^="offer-campaign.1/"]');
		await expect(offers).toHaveCount(4);
		await expect(pledges.getByText('Sujet du moment')).toHaveCount(2);
		await expect(pledges).not.toContainText('Faire voter une baisse de l’impôt sur le revenu');
		const offer = offers.first();
		await expect(offer).toContainText('Levier : Mairie (');
		const label = (await offer.getByRole('heading').textContent())?.trim() ?? '';
		await offer.getByRole('button', { name: `Annoncer : ${label} (Élections` }).click();
		await expect(offer).toContainText('Signé');
		await ballotSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await nextQuarter(page);
		await settleDecisions(page);
		// Promesse annoncée : listée dans la fiche de son scrutin (refonte B-21).
		await openTab(page, 'Ma commune');
		await page.getByTestId('open-ballot-ballot.1').click();
		await expect(page.getByTestId('announced-campaign.1')).toContainText(label);
		await ballotSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();

		// Entourage : postes verrouillés tant que l'influence manque (fiche « Conditions »).
		await openTab(page, 'Mon réseau');
		await page.getByTestId('open-closed-posts').click();
		const networkSheet = page.getByTestId('network-sheet');
		await expect(networkSheet.getByTestId('post-post.chief_of_staff')).toContainText(
			'Il faut au moins 15 points d’influence'
		);
		// Recrutement (P3-20) : attractivité en mots et masse salariale convenue.
		await expect(networkSheet.getByTestId('attractiveness')).toHaveText('Structure émergente');
		await expect(networkSheet.getByTestId('recruitment-summary')).toContainText('Influence');
		await expect(networkSheet.getByTestId('payroll')).toContainText('par trimestre');
		await expect(networkSheet.getByTestId('post-post.chief_of_staff')).toContainText('Référence :');
		await networkSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
	});

	test('ouvre une arène avec la carrière et rappelle les scrutins au carnet (B-30)', async ({
		page
	}) => {
		await startCareer(page, 'e2e-carriere');
		// Au départ, une seule arène : la commune, avec son panneau d'entrée.
		const nav = page.getByRole('navigation', { name: 'Écrans de la partie' });
		await expect(nav.getByRole('group', { name: 'Vos arènes' }).getByRole('button')).toHaveText([
			'Ma commune'
		]);
		await expect(tabButton(page, 'Le Parlement')).toHaveCount(0);
		// Scrutins à venir au carnet et dans la barre du bas : la fiche s'ouvre sur place.
		await expect(page.getByTestId('upcoming-ballots')).toContainText('Législatives');
		await expect(page.getByTestId('footbar-ballot')).toContainText('Municipales');
		await page.getByTestId('upcoming-ballot.3').click();
		const ballotSheet = page.getByTestId('ballot-sheet');
		await ballotSheet
			.getByRole('button', { name: 'Se présenter : Élections législatives du T2 2002' })
			.click();
		await ballotSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await expect(page.getByTestId('upcoming-ballot.3')).toContainText('Candidature signée');
		// L'arène s'ouvre, marquée « Nouvelle arène » jusqu'à la première visite.
		await expect(page.getByTestId('tab-badge-parliament')).toHaveText('Nouvelle arène');
		await openTab(page, 'Le Parlement');
		await expect(page.getByTestId('arena-welcome')).toContainText(
			'Candidature signée : Élections législatives.'
		);
		await expect(page.getByTestId('ballot-card-ballot.3')).toContainText('Signé');
		// Annuler la candidature referme l'arène et renvoie au Trimestre.
		await page.getByTestId('upcoming-ballot.3').click();
		await ballotSheet
			.getByRole('button', { name: /^Annuler : candidature, Élections législatives/u })
			.click();
		await ballotSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await expect(tabButton(page, 'Le Parlement')).toHaveCount(0);
		await expect(page.getByTestId('screen-title')).toHaveText('Trimestre');
	});

	test('présente le quotidien de la région d’origine et lui seul (P3-18)', async ({ page }) => {
		await page.goto('./?seed=e2e-beffroi');
		await page.getByRole('button', { name: 'Nouvelle carrière' }).click();
		await page.getByRole('combobox', { name: 'Région' }).selectOption({ label: 'Hauts-de-France' });
		await page.getByRole('button', { name: 'Commencer la carrière' }).click();
		await openTab(page, 'Mon réseau', 'media');
		await expect(page.getByTestId('media-media.beffroi')).toContainText('Le Beffroi');
		await expect(page.getByTestId('media-media.beffroi')).toContainText('Presse régionale');
		await expect(page.getByTestId('media-media.bocage')).toHaveCount(0);
		await openTab(page, 'Vie privée', 'wealth');
		await expect(page.getByText('Racheter Le Beffroi')).toBeVisible();
	});

	test('accorde une interview et la retrouve dans le fil de presse', async ({ page }) => {
		await startCareer(page, 'e2e-medias');
		await openTab(page, 'Mon réseau', 'media');
		const bocage = page.getByTestId('media-media.bocage');
		await expect(bocage).toContainText('Le Courrier du Bocage');
		await expect(bocage).toContainText('Presse régionale');
		await expect(page.getByTestId('media-media.horizon')).toContainText(/ne vous suit pas encore/i);
		// Interviews et déjeuners dans la fiche du média (refonte B-21).
		const mediaSheet = page.getByTestId('media-sheet');
		await page.getByTestId('open-media-media.horizon').click();
		await expect(
			mediaSheet.getByRole('button', { name: 'Accorder une interview : L’Horizon' })
		).toBeDisabled();
		await mediaSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();

		// Interview au média régional : prévue au plan, publiée à la fin du trimestre.
		await page.getByTestId('open-media-media.bocage').click();
		await mediaSheet
			.getByRole('button', { name: 'Accorder une interview : Le Courrier du Bocage' })
			.click();
		await expect(mediaSheet).toContainText('Accorder une interview : prévu ce trimestre');
		await mediaSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await expect(bocage).toContainText('Prévu');
		await nextQuarter(page);
		await settleDecisions(page);
		// Fil de presse de l'en-tête : un article vous concernant passe en premier (P3-13).
		const feed = page.getByRole('banner').getByTestId('press-item');
		await expect(feed).toContainText('Le Courrier du Bocage');
		// Fil tournant : le compteur fait passer d'un titre du trimestre au suivant.
		const next = feed.getByTestId('press-next');
		if (await next.isVisible()) {
			const first = await feed.getByTestId('press-title').textContent();
			await expect(next).toHaveText(/^1\/\d+$/);
			await next.click();
			await expect(next).toHaveText(/^2\/\d+$/);
			await expect(feed.getByTestId('press-title')).not.toHaveText(first ?? '');
		}
		// Un clic sur la coupure ouvre la presse du trimestre dans La France.
		await feed.getByRole('button', { name: /lire les actualités/ }).click();
		await expect(tabButton(page, 'La France')).toHaveAttribute('aria-current', 'page');
		await expect(page.locator('#contenu')).toContainText('Le Courrier du Bocage');
		await expect(page.getByRole('heading', { name: 'Actualités', exact: true })).toBeVisible();
	});

	test('présente les institutions et réserve les réformes aux parlementaires', async ({ page }) => {
		await startCareer(page, 'e2e-institutions');
		await openTab(page, 'La France', 'context', 'institutions');
		await expect(page.getByTestId('era')).toContainText('Années 2000');
		await expect(page.getByRole('heading', { name: 'Institutions' }).first()).toBeVisible();
		await expect(page.getByText('Réservé aux parlementaires et aux ministres.')).toBeVisible();
		// Institutions en tableau (audit B-21) : réforme dans la fiche de chacune.
		const cumul = page.getByTestId('institution-card-institution.cumul');
		await expect(cumul).toContainText('Cumul des mandats');
		await expect(cumul).toContainText('Cumul limité');
		await expect(page.getByTestId('institution-card-institution.press')).toContainText(
			'Liberté encadrée'
		);
		await expect(page.getByRole('button', { name: /^Proposer :/ })).toHaveCount(0);
	});

	test('épingle une activité du plan, trace les tendances et ouvre les actualités', async ({
		page
	}) => {
		// Graine sans décision aux premiers trimestres (issues contrastées, B-24).
		await startCareer(page, 'e2e-interface-2');
		await addFromAgenda(page, 'network', 'network.meet_officials', 'Rencontrer des élus locaux');
		await addFromAgenda(page, 'personal', 'personal.family_dinner', 'Dîner en famille');
		// Ponctuelles par défaut (P3-11) ; seule la première est épinglée.
		await expect(page.getByTestId('plan-repeat')).toHaveText(
			'2 activités ce trimestre, aucune répétée ensuite'
		);
		const rest = page.getByRole('button', {
			name: 'Épingler « Dîner en famille » : répéter chaque trimestre'
		});
		await expect(rest).toHaveAttribute('aria-pressed', 'false');
		await page
			.getByRole('button', {
				name: 'Épingler « Rencontrer des élus locaux » : répéter chaque trimestre'
			})
			.click();
		await expect(
			page.getByRole('button', {
				name: '« Rencontrer des élus locaux » épinglée : répétée chaque trimestre'
			})
		).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('plan-repeat')).toHaveText(
			'2 activités ce trimestre, dont 1 répétée ensuite'
		);

		await nextQuarter(page);
		await expect(page.getByTestId('game-date')).toHaveText('T2 2000 · 30 ans');
		await settleDecisions(page);
		await expect(page.getByTestId('time-used')).toHaveText('20/100');
		await nextQuarter(page);
		await expect(page.getByTestId('game-date')).toHaveText('T3 2000 · 30 ans');
		await settleDecisions(page);

		await openTab(page, 'Trimestre', 'supports', 'situation');
		await expect(page.getByRole('heading', { name: 'Tendances', exact: true })).toBeVisible();
		await expect(page.getByTestId('trend-influence')).toBeVisible();

		await openTab(page, 'La France');
		await page.getByTestId('open-news').click();
		await expect(page.getByRole('heading', { name: 'Actualités', exact: true })).toBeVisible();
		await expect(page.getByText('Seulement les articles vous concernant')).toBeVisible();
	});

	test('montre une grande crise, la colère et le cordon sanitaire dans La France', async ({
		page
	}, testInfo) => {
		// Grande crise (B-25) : récession en cours, colère vive, extrême droite au-dessus de 20 %.
		const content = loadContentFromFiles();
		const base = createGame({ seed: 'e2e-crise' }, content);
		const start = turnOf(2009, 1);
		const parties = { ...base.world.parties };
		parties['party.fn'] = { ...parties['party.fn']!, strength: 30 };
		const state = {
			...base,
			world: {
				...base.world,
				parties,
				indicators: { economy: 25, socialClimate: 33, stability: 44 },
				crises: {
					current: {
						crisisId: 'crisis.subprime',
						startTurn: start,
						act: 'recession' as const,
						turnsLeft: 4,
						stoked: 0,
						swing: {}
					},
					history: [{ crisisId: 'crisis.subprime', startTurn: start, endTurn: null }],
					riskSince: null,
					calmUntil: start + 28,
					ratchet: {}
				}
			}
		};
		const exported = exportSave(createEnvelope(state, content, '2026-12-01T10:00:00.000Z'));
		const file = testInfo.outputPath(exported.fileName);
		writeFileSync(file, exported.text);

		await page.goto('./');
		await page.getByTestId('import-input').setInputFiles(file);
		await openTab(page, 'La France', 'conjuncture');
		const panel = page.getByTestId('conjuncture');
		await expect(panel.getByTestId('crisis-current')).toContainText('La crise des prêts pourris');
		await expect(panel.getByRole('listitem').filter({ hasText: 'Récession' })).toHaveAttribute(
			'aria-current',
			'step'
		);
		await expect(panel.getByTestId('anger')).toContainText('Explosive');
		await expect(panel.getByTestId('far-right')).toContainText('cordon sanitaire est en question');
		// Le risque n'est jamais chiffré.
		await expect(panel).not.toContainText('‰');
	});

	test('adhère à un parti depuis le monde politique', async ({ page }) => {
		await startCareer(page, 'e2e-parti');
		await expect(page.getByTestId('header-party')).toHaveText('sans étiquette');
		await openTab(page, 'La France', 'context', 'parties');
		await expect(page.getByRole('heading', { name: 'Contexte national' }).first()).toBeVisible();
		// Départ tiré selon la graine (B-23) : le RPR gouverne avec cette graine.
		await expect(
			page.getByText('Gouvernement conduit par Rassemblement pour la Réélection.')
		).toBeVisible();
		// Courbe des intentions de vote (B-23) : un relevé dès le départ, détail au clavier.
		await openTab(page, 'La France', 'polls');
		const curve = page.getByTestId('poll-curve');
		await expect(curve.getByTestId('poll-legend-party.rpr')).toContainText('RPR');
		await curve.getByRole('slider').focus();
		await page.keyboard.press('End');
		await expect(curve.getByTestId('poll-tooltip')).toContainText('Gouvernement : RPR');
		await expect(page.getByTestId('party-party.fn')).toContainText('Front du Non');

		// Démarche (B-05) : signée, annulable avant le tour, puis signée de nouveau. Les
		// partis sont en course aux intentions de vote ; l'adhésion est dans la fiche (audit B-21).
		const franceSheet = page.getByTestId('france-sheet');
		await page.getByTestId('open-party-party.ps').click();
		await franceSheet.getByRole('button', { name: 'Adhérer au Parti des Synthèses' }).click();
		await franceSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await expect(page.getByTestId('party-party.ps')).toContainText('Adhésion signée');
		await page.getByTestId('open-party-party.fn').click();
		await expect(
			franceSheet.getByRole('button', { name: 'Adhérer au Front du Non' })
		).toBeDisabled();
		await franceSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await page.getByTestId('open-party-party.ps').click();
		await franceSheet
			.getByRole('button', { name: 'Annuler : adhésion au Parti des Synthèses' })
			.click();
		await expect(page.getByTestId('plan-procedures')).toContainText('Démarches signées · 0');
		await franceSheet.getByRole('button', { name: 'Adhérer au Parti des Synthèses' }).click();
		await franceSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await expect(page.getByTestId('plan-procedures')).toContainText('Adhérer à un parti');
		await nextQuarter(page);
		// Un événement peut survenir : il ne fait pas partie de ce parcours.
		await expect(page.getByTestId('game-date')).toHaveText('T2 2000 · 30 ans');
		await settleDecisions(page);

		await expect(page.getByTestId('header-party')).toHaveText('étiquette PS');
		// Adhésion : l'onglet « Mon parti » s'ouvre, marqué comme nouvelle arène (B-30).
		await expect(page.getByTestId('tab-badge-party')).toHaveText('Nouvelle arène');
		await openTab(page, 'Mon parti', 'party');
		await expect(page.getByTestId('arena-welcome')).toContainText('Nouvelle arène');
		await expect(page.getByTestId('tab-badge-party')).toHaveCount(0);
		await expect(page.getByTestId('party-career')).toContainText('Parti des Synthèses');
		await expect(page.getByTestId('party-career')).toContainText('depuis le T1 2000');
		await openTab(page, 'La France', 'parties');
		await expect(page.getByTestId('party-party.ps')).toContainText('Votre parti');
	});

	test('joue le congrès du parti en décision et montre les courants (B-36)', async ({
		page
	}, testInfo) => {
		// Militant du PS dont le congrès se tient au trimestre suivant.
		const content = loadContentFromFiles();
		const base = createGame({ seed: 'e2e-congres' }, content);
		const member = applyPoliticalEffect(
			{ op: 'joinParty', party: 'party.ps' },
			base.player,
			base.world,
			base.turn,
			null,
			content
		).player;
		const state = {
			...base,
			player: {
				...member,
				partyCareer: { ...member.partyCareer!, nextCongressTurn: base.turn + 1 }
			}
		};
		const exported = exportSave(createEnvelope(state, content, '2026-12-03T10:00:00.000Z'));
		const file = testInfo.outputPath(exported.fileName);
		writeFileSync(file, exported.text);
		await page.goto('./');
		await page.getByTestId('import-input').setInputFiles(file);

		await openTab(page, 'Mon parti');
		await expect(page.getByTestId('congress-card')).toContainText('Campagne des motions');
		await expect(page.getByTestId('current-rupture')).toContainText('Le Sursaut');
		await page.getByRole('button', { name: 'Trimestre suivant' }).click();
		await closeNote(page);
		const decision = page.getByTestId('decision-dialog');
		await expect(decision).toContainText('Congrès : Parti des Synthèses');
		await decision.getByRole('button', { name: /Signer la motion du Sursaut/u }).click();
		await settleDecisions(page);
		await openTab(page, 'Mon parti');
		await expect(page.getByTestId('congress-card')).toContainText('Congrès ce trimestre');
		await expect(page.getByTestId('current-rupture')).toContainText('Votre courant');
		await page.getByTestId('open-congress').click();
		await expect(page.getByTestId('congress-sheet')).toContainText('La salle des motions');
	});

	test('fait voter un texte de loi au Parlement (B-37)', async ({ page }, testInfo) => {
		const content = loadContentFromFiles();
		const base = createGame({ seed: 'e2e-parlement' }, content);
		const partyId = base.world.governingPartyId;
		const member = applyPoliticalEffect(
			{ op: 'joinParty', party: partyId },
			base.player,
			base.world,
			base.turn,
			null,
			content
		).player;
		const billId = content.world.bills[0]!.id;
		const state = {
			...base,
			player: member,
			mandates: [
				{
					instanceId: 'term.1',
					mandateId: 'mandate.deputy',
					startTurn: base.turn,
					access: 'election' as const,
					status: 'active' as const,
					endTurn: null,
					endReason: null,
					side: null,
					portfolio: null
				}
			],
			world: {
				...base.world,
				parliament: {
					...base.world.parliament!,
					bill: {
						billId,
						tabledTurn: base.turn,
						voteTurn: base.turn + 1,
						forced: false,
						obstructed: false,
						playerVote: null
					}
				}
			}
		};
		const exported = exportSave(createEnvelope(state, content, '2026-12-03T10:00:00.000Z'));
		const file = testInfo.outputPath(exported.fileName);
		writeFileSync(file, exported.text);
		await page.goto('./');
		await page.getByTestId('import-input').setInputFiles(file);

		await openTab(page, 'Le Parlement');
		await expect(page.getByTestId('parliament-board')).toContainText(
			'Vous siégez dans la majorité'
		);
		await expect(page.getByTestId('parliament-bill')).toContainText('Texte en discussion');
		await page.getByTestId('open-bill').click();
		await expect(page.getByTestId('bill-sheet')).toContainText('Décompte de couloir');
		await page.getByTestId('bill-sheet').getByRole('button', { name: 'Fermer' }).last().click();

		await page.getByRole('button', { name: 'Trimestre suivant' }).click();
		await closeNote(page);
		const decision = page.getByTestId('decision-dialog');
		await expect(decision).toContainText('Vote solennel');
		await decision.getByRole('button', { name: /Voter le texte, comme le groupe/u }).click();
		await settleDecisions(page);
		await openTab(page, 'Le Parlement');
		await expect(page.getByTestId('parliament-bill')).toContainText('Vous votez pour.');
	});

	test('planifie un achat qui ne produit qu’au trimestre suivant', async ({ page }) => {
		await startCareer(page, 'e2e-achat');
		await openTab(page, 'Mon réseau');
		// Base militante organique (P3-19) : plus de militant acheté (fiche, refonte B-21).
		const sheet = page.getByTestId('network-sheet');
		const close = sheet.getByRole('button', { name: 'Fermer', exact: true }).last();
		await page.getByTestId('open-activists').click();
		await expect(sheet.getByTestId('activists')).toContainText('Base militante');
		await expect(sheet.getByTestId('activists-count')).toHaveText('3 militants');
		await close.click();
		await expect(page.getByText('Recruter un militant bénévole')).toHaveCount(0);
		await page.getByTestId('open-upgrade-network.think_tank').click();
		await sheet
			.getByRole('button', { name: 'Planifier l’achat « Adhérer à un cercle de réflexion »' })
			.click();
		await close.click();
		await page.getByTestId('open-group-network.think_tank').click();
		const group = sheet.getByTestId('group-network.think_tank');
		await expect(group).toContainText('Actif à partir du trimestre prochain');
		await close.click();
		await nextQuarter(page);
		// Un événement tiré peut demander une décision au passage (graine).
		await settleDecisions(page);
		await openTab(page, 'Mon réseau');
		await page.getByTestId('open-group-network.think_tank').click();
		await expect(group).toContainText('Cercle de réflexion');
		await expect(group).toContainText('Actif ce trimestre');

		// Départ gratuit, effectif dès ce trimestre : démarche annulable (B-05).
		await sheet
			.getByRole('button', { name: 'Se séparer d’un exemplaire : Cercle de réflexion' })
			.click();
		await expect(group).toContainText('Signé');
		await close.click();
		await nextQuarter(page);
		// Un événement tiré peut demander une décision au passage (graine).
		await settleDecisions(page);
		await openTab(page, 'Mon réseau');
		await expect(page.getByTestId('group-card-network.think_tank')).toHaveCount(0);
	});

	test('annonce le bonus de la base militante sur les actions de terrain (P3-19)', async ({
		page
	}) => {
		await startCareer(page, 'e2e-terrain-militant');
		await openTab(page, 'Trimestre');
		await page.getByTestId('card-activism.leaflets').click();
		await expect(page.getByTestId('field-bonus-activism.leaflets')).toContainText(
			'Action de terrain : bonus à partir du palier « Noyau »'
		);
	});

	test('grise une carte déjà au plan qu’on ne peut plus rejouer', async ({ page }) => {
		await startCareer(page, 'e2e-plan');
		await openTab(page, 'Trimestre');
		await page.getByTestId('theme-field').click();
		const play = page.getByTestId('play-activism.leaflets');
		// Tracts répétés jusqu'à épuiser le temps ou le budget du trimestre.
		for (let index = 0; index < 10 && (await play.isEnabled()); index += 1) await play.click();
		await expect(page.getByTestId('theme-field')).toContainText('au plan');
		await expect(play).toBeDisabled();
		await expect(page.getByTestId('card-activism.leaflets')).toHaveClass(/rc-card--locked/);
	});

	test('signe un don en démarche sans temps, l’annule et ne le reconduit pas (P3-23, B-05)', async ({
		page
	}) => {
		await startCareer(page, 'e2e-echelle');
		// L'agenda ne liste plus de démarche : le don se signe depuis l'organisation.
		await openTab(page, 'Trimestre');
		await expect(page.getByTestId('action-personal.donate')).toHaveCount(0);
		await openTab(page, 'Mon réseau');
		await expect(page.getByTestId('procedure-personal.donate')).toContainText(
			'Verser un don à son organisation'
		);
		// Formats dans la fiche de la démarche (refonte B-21).
		const opener = page.getByTestId('open-procedure-personal.donate');
		const row = page.getByTestId('procedure-sheet-personal.donate');
		const closeSheet = page
			.getByTestId('procedure-sheet')
			.getByRole('button', { name: 'Fermer', exact: true })
			.last();
		await opener.click();
		await expect(row).toContainText('Plafond annuel');
		await expect(
			row.getByRole('button', { name: 'Verser un don majeur à son organisation' })
		).toBeDisabled();
		await expect(row).toContainText('Il faut une section implantée');
		const remaining = await page.getByTestId('time-remaining').textContent();
		await row.getByRole('button', { name: 'Verser un don modeste à son organisation' }).click();
		const signed = page.getByTestId('plan-procedures');
		await expect(signed).toContainText('Démarches signées · 1');
		await expect(signed).toContainText('Verser un don modeste à son organisation');
		await expect(page.getByTestId('time-remaining')).toHaveText(remaining ?? '');
		// Un seul format par trimestre.
		await expect(
			row.getByRole('button', { name: 'Verser un don soutenu à son organisation' })
		).toBeDisabled();
		// Annulée depuis le carnet, puis signée de nouveau et appliquée une seule fois.
		await closeSheet.click();
		await signed
			.getByRole('button', { name: 'Annuler « Verser un don modeste à son organisation »' })
			.click();
		await expect(signed).toContainText('Aucune ce trimestre.');
		await opener.click();
		await row.getByRole('button', { name: 'Verser un don modeste à son organisation' }).click();
		await closeSheet.click();
		await nextQuarter(page);
		await settleDecisions(page);
		await expect(page.getByTestId('plan-procedures')).toContainText('Aucune ce trimestre.');
		await openTab(page, 'Mon réseau');
		await opener.click();
		await expect(row).toContainText('500 € déjà versés cette année');
	});

	test('explique comment faire grandir la base militante (PT-B1-006)', async ({ page }) => {
		await startCareer(page, 'e2e-leviers');
		await openTab(page, 'Mon réseau');
		await page.getByTestId('open-activists').click();
		const levers = page.getByTestId('activist-levers');
		await expect(levers).toContainText('Ce qui fait venir des militants');
		await expect(levers).toContainText('Ce qui les fait partir');
		await expect(levers).toContainText('Adhérer à un parti');
		const sheet = page.getByTestId('network-sheet');
		await sheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await page.getByTestId('open-upgrade-organization.local_office').click();
		await expect(sheet.getByTestId('upgrade-activists-organization.local_office')).toContainText(
			'+ 120 places d’accueil'
		);
	});

	test('refuse une sauvegarde d’une ancienne version, l’exporte et ne la remplace que sur confirmation', async ({
		page
	}, testInfo) => {
		// Décision 0002 : une version antérieure n'est jamais migrée. La seule version
		// antérieure possible aujourd'hui est la préversion (format 1) ; les versions
		// précédentes de la beta suivent le même chemin (tests unitaires).
		await startCareer(page, 'e2e-ancienne');
		const key = 'la-republique-cest-moi:save';
		const stored = await page.evaluate((saveKey) => {
			const envelope = JSON.parse(localStorage.getItem(saveKey) ?? '{}') as Record<string, unknown>;
			const current = JSON.stringify({ ...envelope, saveVersion: 1 });
			const previous = JSON.stringify({ ...envelope, saveVersion: 1, savedAt: 'avant' });
			localStorage.setItem(saveKey, current);
			localStorage.setItem(`${saveKey}:previous`, previous);
			return { current, previous };
		}, key);
		const readStorage = () =>
			page.evaluate(
				(saveKey) => ({
					current: localStorage.getItem(saveKey),
					previous: localStorage.getItem(`${saveKey}:previous`)
				}),
				key
			);

		await page.reload();
		const alert = page.getByRole('alert');
		await expect(alert).toContainText('vient d’une préversion du jeu');
		await expect(alert).toContainText('vous pouvez l’exporter pour la garder');
		await expect(page.getByRole('button', { name: 'Reprendre la carrière' })).toHaveCount(0);

		// Export : le fichier est la sauvegarde stockée, octet pour octet.
		const download = page.waitForEvent('download');
		await alert.getByRole('button', { name: 'Exporter cette sauvegarde' }).click();
		const file = await download;
		expect(file.suggestedFilename()).toBe('la-republique-cest-moi-sauvegarde-v1.json');
		const exportedPath = testInfo.outputPath('exportee.json');
		await file.saveAs(exportedPath);
		expect(readFileSync(exportedPath, 'utf8')).toBe(stored.current);

		// Import du même fichier : même refus, rien n'est écrit.
		await page.getByTestId('import-input').setInputFiles(exportedPath);
		await expect(page.getByRole('alert').first()).toContainText('préversion');
		expect(await readStorage()).toEqual(stored);

		// Nouvelle partie : confirmation demandée ; une annulation ne touche à rien.
		await page.getByRole('button', { name: 'Nouvelle carrière' }).click();
		await page.getByRole('button', { name: 'Commencer la carrière' }).click();
		const confirm = page.getByRole('dialog', { name: 'Commencer une nouvelle carrière ?' });
		await expect(confirm).toBeVisible();
		await confirm.getByRole('button', { name: 'Annuler' }).click();
		expect(await readStorage()).toEqual(stored);

		await page.getByRole('button', { name: 'Commencer la carrière' }).click();
		await page.getByRole('button', { name: 'Remplacer et commencer' }).click();
		await expect(page.getByTestId('game-date')).toHaveText('T1 2000 · 30 ans');
		const after = await readStorage();
		expect(after.current).not.toBe(stored.current);
		expect(after.previous).toBe(stored.previous);
	});

	test('se joue au tour par tour : un seul bouton d’avance (D-07)', async ({ page }) => {
		await startCareer(page, 'e2e-tour');
		await expect(page.getByRole('button', { name: 'Année suivante' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Jusqu’à une alerte' })).toHaveCount(0);
		await nextQuarter(page);
		await settleDecisions(page);
		await expect(page.getByTestId('game-date')).toHaveText('T2 2000 · 30 ans');
		await expect(tabButton(page, 'Trimestre')).toHaveAttribute('aria-current', 'page');
	});

	test('prend un emploi au trimestre suivant, le paie et le quitte avec préavis (B-10)', async ({
		page
	}) => {
		await startCareer(page, 'e2e-emploi');
		await openTab(page, 'Vie privée', 'employment');
		const offer = page.getByTestId('job-job.temp_agency');
		await expect(offer).toContainText(/Employée? de bureau en intérim/);
		// Horaires dans la fiche de l'offre (refonte B-21).
		await page.getByTestId('open-job-job.temp_agency').click();
		const jobSheet = page.getByTestId('job-sheet');
		await expect(jobSheet).toContainText('Plein temps');
		await jobSheet
			.getByRole('button', { name: /Accepter à plein temps : Employée? de bureau en intérim/ })
			.click();
		await expect(jobSheet).toContainText('Signé');
		await jobSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await expect(offer).toContainText('Signée');
		await expect(page.getByTestId('section-summary-employment')).toContainText('Sans emploi');

		await nextQuarter(page);
		await settleDecisions(page);
		// T2 : l'emploi a commencé, soixante-dix points réservés et un salaire fixe.
		await openTab(page, 'Vie privée', 'employment');
		await expect(page.getByTestId('current-job')).toContainText(/Employée? de bureau en intérim/);
		await expect(page.getByTestId('current-job')).toContainText('70 points réservés');
		await expect(page.getByTestId('section-summary-employment')).toContainText('plein temps');
		await expect(page.getByTestId('time-reserved')).toContainText(
			'70 points réservés par votre emploi.'
		);
		await openTab(page, 'Trimestre', 'fixed');
		await expect(page.getByTestId('fixed')).toContainText('Salaire : employé de bureau en intérim');

		// Démission : on travaille encore ce trimestre.
		await openTab(page, 'Vie privée', 'employment');
		// Démission dans la fiche de l'emploi actuel (la carte n'a plus la place du bouton).
		await page.getByTestId('open-current-job').click();

		await jobSheet.getByRole('button', { name: 'Donner sa démission' }).click();
		await jobSheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
		await expect(page.getByTestId('current-job')).toContainText('Démission signée');
		await expect(page.getByTestId('section-employment')).toContainText(
			'Vous travaillez encore ce trimestre, libre au suivant.'
		);
	});

	test('ouvre chaque section à plat, avec sa ligne de résumé (D-02, audit B-21)', async ({
		page
	}) => {
		await startCareer(page, 'e2e-sections');
		// Plus de section repliable : fixe, situation et soutiens sont visibles d'emblée.
		await expect(page.getByTestId('fixed')).toContainText('Base militante');
		const situation = page.getByTestId('section-situation');
		await expect(situation.getByTestId('section-summary-situation')).toContainText('Influence');
		await expect(situation.locator('button[aria-expanded]')).toHaveCount(0);
		await expect(page.getByTestId('territory')).toBeVisible();
		// « À faire ici » : le temps encore libre du trimestre.
		await expect(page.getByTestId('screen-todo')).toContainText('pts à placer');
	});

	test('conserve une décision en attente au rechargement et l’applique une fois', async ({
		page
	}) => {
		await startCareer(page, 'e2e-decision');
		await advanceUntilDecision(page);
		const dialog = page.getByTestId('decision-dialog');
		const title = await dialog.getByRole('heading').textContent();
		const date = await page.getByTestId('game-date').textContent();
		await expect(page.getByRole('button', { name: 'Trimestre suivant' })).toBeDisabled();

		await page.reload();
		await page.getByRole('button', { name: 'Reprendre la carrière' }).click();
		await expect(page.getByTestId('decision-dialog').getByRole('heading')).toHaveText(title ?? '');
		await expect(page.getByTestId('game-date')).toHaveText(date ?? '');

		// La fenêtre de décision ne se ferme pas avec Échap ; le choix se fait au clavier.
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toBeVisible();
		// Aucun choix n'est présélectionné à l'ouverture : le focus est sur la fenêtre.
		await expect(dialog.locator('.rc-choice:focus')).toHaveCount(0);
		await page.keyboard.press('1');
		// Résultat dans la même fenêtre (P3-14), focus sur « Continuer ».
		await expect(page.getByTestId('decision-outcome')).toBeVisible();
		await expect(
			page.getByRole('button', { name: /^(Continuer|Décision suivante)/u })
		).toBeFocused();
		await page.keyboard.press('Enter');
		await settleDecisions(page);
		await expect(page.getByRole('dialog')).toBeHidden();

		await openTab(page, 'Journal');
		await showAllYears(page);
		await expect(page.getByText(/^Décision — /)).toHaveCount(1);
	});

	test('importe une sauvegarde et mène au bilan de fin de carrière', async ({ page }, testInfo) => {
		// Personnage très âgé à la santé minimale : le prochain trimestre est le dernier.
		const content = loadContentFromFiles();
		const base = createGame({ seed: 'e2e-fin' }, content);
		const state = { ...base, player: { ...base.player, birthTurn: turnOf(1875, 1), health: 1 } };
		const exported = exportSave(createEnvelope(state, content, '2026-11-24T10:00:00.000Z'));
		const file = testInfo.outputPath(exported.fileName);
		writeFileSync(file, exported.text);

		await page.goto('./');
		await page.getByTestId('import-input').setInputFiles(file);
		await expect(page.getByTestId('game-date')).toHaveText('T1 2000 · 125 ans');
		await nextQuarter(page);

		// Bilan (P3-08) : nécrologie adaptée à la cause (épuisement), distinctions et moments marquants.
		await expect(
			page.getByRole('heading', { name: 'À la tâche jusqu’au bout, à 125 ans' })
		).toBeVisible();
		await expect(page.getByTestId('end-dates')).toContainText('125 ans');
		await expect(page.getByTestId('distinction-distinction.private_life')).toContainText(
			'La Vie à côté'
		);
		await expect(page.getByRole('heading', { name: 'Moments marquants' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Trimestre suivant' })).toBeDisabled();
		await expect(page.getByText('La carrière est terminée.')).toBeVisible();

		// Une nouvelle carrière demande confirmation avant de remplacer la sauvegarde.
		await page.getByRole('main').getByRole('button', { name: 'Nouvelle carrière' }).click();
		await page.getByRole('button', { name: 'Commencer la carrière' }).click();
		await expect(
			page.getByRole('dialog', { name: 'Commencer une nouvelle carrière ?' })
		).toBeVisible();
		await page.getByRole('button', { name: 'Remplacer et commencer' }).click();
		await expect(page.getByTestId('game-date')).toHaveText('T1 2000 · 30 ans');
	});

	test('présente l’exposition, le risque judiciaire et le registre des faits', async ({
		page
	}, testInfo) => {
		const content = loadContentFromFiles();
		const base = createGame({ seed: 'e2e-justice' }, content);
		const state = {
			...base,
			player: { ...base.player, exposure: 40 },
			facts: [
				{
					factId: 'fact.1',
					offenseId: 'offense.illegal_financing',
					turn: 0,
					severity: 2,
					divertedCents: 60_000,
					authorId: null,
					accompliceIds: [],
					eventId: 'finance.generous_donor'
				}
			]
		};
		const exported = exportSave(createEnvelope(state, content, '2026-11-25T10:00:00.000Z'));
		const file = testInfo.outputPath(exported.fileName);
		writeFileSync(file, exported.text);

		await page.goto('./');
		await page.getByTestId('import-input').setInputFiles(file);
		await openTab(page, 'Vie privée', 'justice');
		const card = page.getByTestId('section-justice');
		await expect(card.getByText('Exposition médiatique', { exact: true })).toBeVisible();
		await expect(card.getByText('Risque judiciaire', { exact: true })).toBeVisible();
		const facts = card.getByTestId('facts');
		await expect(facts.getByRole('rowheader')).toContainText('Financement occulte');
		await expect(facts).toContainText('auteur');
		await expect(card).toContainText('Fonds détournés cumulés');
	});

	test('présente le maire sortant en rival, ses dossiers scellés et ses cartes (B-33)', async ({
		page
	}) => {
		await startCareer(page, 'e2e-rivaux');
		await openTab(page, 'Mon réseau', 'rivals');
		const local = page.getByTestId('rival-slot-local');
		await expect(local).toContainText('Rival local');
		await expect(local).toContainText('Maire de la commune');
		await expect(page.getByTestId('rival-slot-party')).toContainText('cadre du parti');
		await local.getByRole('button', { name: /Voir le rival/ }).click();
		const sheet = page.getByTestId('rival-sheet');
		await expect(sheet).toContainText('Dossier scellé');
		await expect(sheet).toContainText('Négocier un pacte');
		// Coups bas payés sur l'argent personnel (playtest 0.3.0) : pas de complément de poche.
		await expect(sheet.getByTestId('pocket-rival-rival.investigate')).toHaveCount(0);
		await expect(sheet.getByTestId('plan-rival-rival.investigate')).toBeEnabled();
		// Scandales offensifs (B-34) : sans dossier en main, pas de fuite ; l'affaire inventée s'affiche.
		await expect(sheet).toContainText('Fuiter un dossier');
		await expect(sheet).toContainText('Inventer un scandale');
		await expect(sheet.getByTestId('plan-rival-rival.leak')).toBeDisabled();
		await sheet.getByRole('button', { name: 'Fermer', exact: true }).last().click();
	});

	test('montre les relations sans dévoiler les traits cachés', async ({ page }, testInfo) => {
		const content = loadContentFromFiles();
		const base = createGame({ seed: 'e2e-relations' }, content);
		const sophie = base.characters['cast.sophie_roux']!;
		const hidden = sophie.traits.filter((trait) => !sophie.knownTraits.includes(trait));
		const state = {
			...base,
			relationships: {
				'cast.sophie_roux': {
					metTurn: 0,
					attitude: 15,
					memories: [
						{ turn: 0, text: 'Vous lui avez accordé un entretien.', tone: 'positive' as const }
					]
				}
			}
		};
		const exported = exportSave(createEnvelope(state, content, '2026-11-24T10:00:00.000Z'));
		const file = testInfo.outputPath(exported.fileName);
		writeFileSync(file, exported.text);

		await page.goto('./');
		await page.getByTestId('import-input').setInputFiles(file);
		await openTab(page, 'Mon réseau');
		await page.getByTestId('open-person-cast.sophie_roux').click();
		const card = page.getByTestId('person-cast.sophie_roux');
		await expect(card).toContainText('Sophie Roux, du quotidien régional');
		await expect(card).toContainText('Attitude : favorable');
		await expect(card).toContainText('Vous lui avez accordé un entretien.');
		for (const trait of hidden) {
			await expect(card).not.toContainText(content.traits[trait]!.label);
		}
		if (hidden.length > 0) await expect(card).toContainText('encore à découvrir');
	});

	test('refuse un fichier qui n’est pas une sauvegarde, avec un message lisible', async ({
		page
	}, testInfo) => {
		const file = testInfo.outputPath('pas-une-sauvegarde.json');
		writeFileSync(file, '{"format":"autre-jeu"}');
		await page.goto('./');
		await page.getByTestId('import-input').setInputFiles(file);
		await expect(page.getByRole('alert')).toContainText(
			'Ce fichier n’est pas une sauvegarde du jeu.'
		);
	});

	test(
		'présente ressources, pastilles et alertes au style P3-26, contrastes AA',
		{ tag: '@layout' },
		async ({ page }) => {
			await startCareer(page);
			// En-tête : tuiles d'identité, date en calendrier, jauges en barres nommées.
			await expect(page.getByTestId('resource-influence')).toBeVisible();
			await expect(page.getByRole('meter', { name: 'Stress' }).first()).toBeVisible();

			// Agenda : coûts et effets en pastilles, phrase complète gardée pour l'accessibilité.
			await openTab(page, 'Trimestre');
			await page.getByTestId('theme-network').click();
			const row = page.getByTestId('card-network.meet_officials');
			await expect(row.locator('[data-sense="gain"]').first()).toBeVisible();
			await expect(row).toContainText('points de temps');
			await expect(page.getByRole('meter', { name: 'Temps utilisé' })).toBeVisible();

			// Contrastes AA du texte visible (4,5:1), contrôles désactivés exceptés (WCAG 1.4.3).
			for (const [tab, ...sections] of [
				['Trimestre', 'situation', 'supports'],
				['Ma commune', 'commune', 'elections', 'mandates'],
				['Vie privée', 'wealth'],
				['Mon réseau', 'team', 'rivals', 'organisation', 'relations', 'media'],
				['La France', 'parties', 'polls', 'conjuncture', 'context', 'press', 'institutions']
			] as const) {
				await openTab(page, tab, ...sections);
				const failures = await page.evaluate(() => {
					const parse = (color: string): number[] =>
						(color.match(/[\d.]+/g) ?? []).map(Number).concat(1).slice(0, 4);
					const luminance = ([r, g, b]: number[]): number => {
						const channel = (value: number): number => {
							const c = value / 255;
							return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
						};
						return 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!);
					};
					const background = (element: Element | null): number[] | null => {
						for (let node = element; node; node = node.parentElement) {
							const style = getComputedStyle(node);
							if (style.backgroundImage !== 'none') return null;
							const color = parse(style.backgroundColor);
							if (color[3]! >= 1) return color;
							if (color[3]! > 0) return null;
						}
						return [255, 255, 255, 1];
					};
					const issues: string[] = [];
					const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
					for (let text = walker.nextNode(); text; text = walker.nextNode()) {
						const element = text.parentElement;
						if (!element || !text.textContent?.trim()) continue;
						if (element.closest('.sr-only, [disabled], [aria-hidden="true"] svg')) continue;
						const rect = element.getBoundingClientRect();
						if (rect.width === 0 || rect.height === 0) continue;
						const style = getComputedStyle(element);
						if (Number(style.opacity) < 1 || style.visibility === 'hidden') continue;
						const back = background(element);
						if (!back) continue;
						const fore = parse(style.color);
						const [a, b] = [luminance(fore), luminance(back)];
						const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
						if (ratio < 4.5)
							issues.push(`${text.textContent.trim().slice(0, 40)} (${ratio.toFixed(2)})`);
					}
					return issues;
				});
				expect(failures, tab).toEqual([]);
			}
		}
	);

	test(
		'range les onglets en cartes résumées sur deux colonnes (B-19)',
		{ tag: '@layout' },
		async ({ page }) => {
			await startCareer(page);
			const top = async (id: string): Promise<number> =>
				(await page.getByTestId(`section-${id}`).boundingBox())?.y ?? -1;
			for (const [tab, left, right] of [['Vie privée', 'health', 'justice']] as const) {
				await openTab(page, tab);
				// Deux cartes côte à côte, un seul titre par carte.
				expect(await top(left), tab).toBe(await top(right));
				await expect(page.getByTestId(`section-${left}`).locator('.rc-section__title')).toHaveCount(
					1
				);
			}
			// L'équipe en cinq postes, résumée sans ouvrir le détail.
			await openTab(page, 'Mon réseau');
			// Postes ouverts en cartes, postes fermés en pile (B-21).
			await expect(page.getByTestId('posts-closed')).toContainText('postes fermés');
			await expect(page.getByTestId('recruitment-summary')).toHaveCount(0);
			await page.getByTestId('open-team-overview').click();
			await expect(page.getByTestId('recruitment-summary')).toBeVisible();
		}
	);

	test('coupe les animations sous prefers-reduced-motion', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await startCareer(page);
		const durations = await page.evaluate(() =>
			[...document.querySelectorAll('header *')].map((element) => {
				const style = getComputedStyle(element);
				return Math.max(parseFloat(style.animationDuration), parseFloat(style.transitionDuration));
			})
		);
		expect(Math.max(...durations)).toBeLessThan(0.01);
	});

	test(
		'reste lisible sans défilement horizontal en cours de partie',
		{ tag: '@layout' },
		async ({ page }) => {
			await startCareer(page);
			for (const tab of [
				['Trimestre', 'fixed', 'situation', 'supports'],
				['Ma commune', 'commune', 'elections', 'mandates'],
				['Vie privée', 'employment', 'health', 'justice', 'wealth'],
				['Mon réseau', 'team', 'organisation', 'relations', 'media'],
				['La France', 'context', 'parties', 'polls', 'conjuncture', 'institutions', 'press'],
				['Journal']
			]) {
				await openTab(page, ...(tab as [string, ...string[]]));
				const overflow = await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth
				);
				expect(overflow, tab[0]).toBeLessThanOrEqual(0);
				// Seules les colonnes défilent : jamais la page entière (textes « sr-only » contenus).
				const vertical = await page.evaluate(
					() => document.documentElement.scrollHeight - document.documentElement.clientHeight
				);
				expect(vertical, tab[0]).toBeLessThanOrEqual(0);
				await expect(page.getByRole('button', { name: 'Trimestre suivant' })).toBeInViewport();
			}
		}
	);
});

test.describe('plan permanent (P3-13)', () => {
	test(
		'montre le carnet du trimestre dans chaque onglet et le modifie sur place',
		{ tag: '@layout' },
		async ({ page }) => {
			await startCareer(page, 'e2e-carnet');
			await addFromAgenda(page, 'network', 'network.meet_officials', 'Rencontrer des élus locaux');
			const notebook = page.getByTestId('plan-notebook');
			for (const tab of [
				'Trimestre',
				'Ma commune',
				'Vie privée',
				'Mon réseau',
				'La France',
				'Journal'
			]) {
				await openTab(page, tab);
				await expect(notebook, tab).toBeVisible();
				await expect(notebook.getByTestId('notebook-step'), tab).toHaveCount(1);
			}
			// Épingler puis retirer depuis le carnet, sans passer par l'agenda.
			await notebook
				.getByRole('button', {
					name: 'Épingler « Rencontrer des élus locaux » : répéter chaque trimestre'
				})
				.click();
			await expect(page.getByTestId('plan-repeat')).toHaveText(
				'1 activité ce trimestre, toutes répétées ensuite'
			);
			await notebook
				.getByRole('button', { name: 'Retirer « Rencontrer des élus locaux »' })
				.click();
			await expect(notebook).toContainText('Aucune activité.');
			await expect(page.getByTestId('time-remaining')).toHaveText(/^100\s*points libres sur 100$/u);
		}
	);

	test(
		'ouvre le panneau sans perdre l’onglet ni le défilement',
		{ tag: '@layout' },
		async ({ page }) => {
			// Seed où le free-lance (rotation) est tiré au premier trimestre (B-16b).
			await startCareer(page, 'e2e-plan');
			await openTab(page, 'Trimestre');
			const main = page.locator('#contenu');
			await main.evaluate((element) => element.scrollTo(0, 300));
			const before = await main.evaluate((element) => element.scrollTop);
			expect(before).toBeGreaterThan(0);

			await page.getByRole('button', { name: 'Modifier le plan' }).click();
			const sheet = page.getByRole('dialog', { name: 'Modifier le plan' });
			await expect(sheet).toBeVisible();
			await sheet.getByRole('searchbox', { name: 'Rechercher une activité' }).fill('free lance');
			await expect(sheet.getByText('Aucune activité ne correspond.')).toBeVisible();
			await sheet.getByRole('searchbox', { name: 'Rechercher une activité' }).fill('free-lance');
			await sheet
				.getByRole('button', { name: 'Ajouter « Accepter des missions en free-lance » au plan' })
				.click();
			await expect(sheet.getByRole('list', { name: 'Étapes du plan' })).toContainText(
				'Accepter des missions en free-lance'
			);
			await page.keyboard.press('Escape');
			await expect(sheet).toBeHidden();

			await expect(tabButton(page, 'Trimestre')).toHaveAttribute('aria-current', 'page');
			expect(await main.evaluate((element) => element.scrollTop)).toBe(before);
			await expect(page.getByTestId('plan-notebook').getByTestId('notebook-step')).toHaveCount(1);
		}
	);

	test(
		'regroupe les alertes dans un bandeau sous l’en-tête',
		{ tag: '@layout' },
		async ({ page }) => {
			await startCareer(page);
			const bar = page.getByTestId('alert-bar');
			for (const tab of ['Ma commune', 'Trimestre', 'Journal']) await openTab(page, tab);
			await expect(bar).toBeVisible();
			const infos = bar.getByRole('button', { name: /information/ });
			await expect(infos).toHaveAttribute('aria-expanded', 'false');
			await infos.click();
			await expect(infos).toHaveAttribute('aria-expanded', 'true');
			await expect(page.locator('#alert-bar-list')).toContainText('Élections municipales');
			await page.keyboard.press('Escape');
			await expect(page.locator('#alert-bar-list')).toBeHidden();
		}
	);

	test(
		'fait tourner les titres du trimestre dans l’en-tête',
		{ tag: '@layout' },
		async ({ page }, testInfo) => {
			test.setTimeout(60_000);
			// Dernier trimestre à trois articles d'ambiance, dans trois médias différents.
			const content = loadContentFromFiles();
			const base = createGame({ seed: 'e2e-fil' }, content);
			const played = transition(base, commitTurn(), content);
			if (!played.ok) throw new Error(played.error.message);
			const ambient = (mediaId: string, headlineId: string) => ({
				mediaId,
				topic: 'ambient' as const,
				tone: 'neutral' as const,
				headlineId,
				subjectId: null,
				detail: null,
				supports: [],
				exposure: 0
			});
			const history = played.state.history.map((entry) =>
				entry.type === 'turn.resolved' && entry.turn === base.turn
					? {
							...entry,
							press: {
								relations: [],
								articles: [
									ambient('media.horizon', 'headline.ambient_pothole'),
									ambient('media.gazette', 'headline.ambient_pool'),
									ambient('media.bocage', 'headline.ambient_poll')
								]
							}
						}
					: entry
			);
			const state = { ...played.state, history };
			const exported = exportSave(createEnvelope(state, content, '2026-11-26T10:00:00.000Z'));
			const file = testInfo.outputPath(exported.fileName);
			writeFileSync(file, exported.text);

			await page.goto('./');
			await page.getByTestId('import-input').setInputFiles(file);
			await settleDecisions(page);
			const feed = page.getByRole('banner').getByTestId('press-item');
			const next = feed.getByTestId('press-next');
			await expect(next).toHaveText('1/3');
			const first = await feed.innerText();
			// Rotation automatique, sans clic : environ 6 s pour un titre court, plus s’il défile.
			await page.mouse.move(5, 600);
			await expect(next).toHaveText('2/3', { timeout: 25_000 });
			expect(await feed.innerText()).not.toBe(first);
			// Survol : pause sur place, sans retour au début ; le compteur fait avancer à la main.
			const title = feed.getByTestId('press-title');
			const progress = (): Promise<number> =>
				title.evaluate((element) => Number(element.getAnimations()[0]?.currentTime ?? 0));
			await page.waitForTimeout(1500);
			const before = await progress();
			expect(before).toBeGreaterThan(0);
			await feed.hover();
			const paused = await progress();
			expect(paused).toBeGreaterThanOrEqual(before);
			await page.waitForTimeout(1000);
			expect(await progress()).toBe(paused);
			await next.click();
			await expect(next).toHaveText('3/3');
			await next.click();
			await expect(next).toHaveText('1/3');
			await page.waitForTimeout(7000);
			await expect(next).toHaveText('1/3');
		}
	);

	test('garde le plan à un clic sous 1 100 px', async ({ page }) => {
		await page.setViewportSize({ width: 1024, height: 768 });
		await startCareer(page, 'e2e-etroit');
		await expect(page.getByTestId('plan-notebook')).toBeHidden();
		const compact = page.getByTestId('plan-compact');
		await expect(compact).toContainText('Plan · 0 activité · 0/100');
		await addFromAgenda(page, 'network', 'network.meet_officials', 'Rencontrer des élus locaux');
		await expect(compact).toContainText('Plan · 1 activité · 20/100');
		await compact.click();
		await expect(page.getByRole('dialog', { name: 'Modifier le plan' })).toBeVisible();
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(overflow).toBeLessThanOrEqual(0);
	});
});

test.describe('résultats et note de cabinet (P3-14)', () => {
	test('présente la note après un trimestre, la rouvre, sans la rejouer à la reprise', async ({
		page
	}) => {
		await startCareer(page, 'e2e-note-2');
		await page.getByRole('button', { name: 'Trimestre suivant' }).click();
		const note = page.getByTestId('quarter-note');
		await expect(note).toBeVisible();
		await expect(note.getByRole('heading', { name: 'Note de cabinet' })).toBeVisible();
		await expect(note).toContainText('Bilan du T1 2000');
		await expect(note).toContainText('Votre point de départ');
		await expect(note.getByTestId('note-stat')).toHaveCount(6);
		const prepare = note.getByRole('button', { name: 'Préparer ce trimestre' });
		await expect(prepare).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(note).toBeHidden();
		await expect(tabButton(page, 'Trimestre')).toHaveAttribute('aria-current', 'page');

		// Réouverture depuis la date de l'en-tête ; Échap la referme.
		await page.getByTestId('reopen-note').click();
		await expect(note).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(note).toBeHidden();

		// Reprise : la note n'est pas rejouée, mais reste disponible.
		await page.reload();
		await page.getByRole('button', { name: 'Reprendre la carrière' }).click();
		await expect(page.getByTestId('game-date')).toHaveText('T2 2000 · 30 ans');
		await expect(note).toBeHidden();
		await expect(page.getByTestId('reopen-note')).toHaveText('Note du T1 2000');
	});

	test('met en scène la fin du trimestre une seule fois, passable d’un clic (B-26)', async ({
		page
	}) => {
		await startCareer(page, 'e2e-note-2');
		await page.getByRole('button', { name: 'Trimestre suivant' }).click();
		const note = page.getByTestId('quarter-note');
		const sheet = note.locator('.rc-window');
		await expect(sheet).not.toHaveClass(/rc-juice-skip/u);
		// Un clic dans la note termine la séquence : tout est lisible d'emblée.
		await note.getByRole('heading', { name: 'Note de cabinet' }).click();
		await expect(sheet).toHaveClass(/rc-juice-skip/u);
		await page.keyboard.press('Escape');
		// Rouverte depuis l'en-tête, la note ne rejoue pas la mise en scène.
		await page.getByTestId('reopen-note').click();
		await expect(sheet).toHaveClass(/rc-juice-skip/u);
	});

	test('ne met rien en scène sous prefers-reduced-motion (B-26)', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await startCareer(page, 'e2e-note-2');
		await page.getByRole('button', { name: 'Trimestre suivant' }).click();
		await expect(page.getByTestId('quarter-note').locator('.rc-window')).toHaveClass(
			/rc-juice-skip/u
		);
	});

	test('montre le résultat d’un choix dans la même fenêtre, une seule fois', async ({ page }) => {
		await startCareer(page, 'e2e-decision');
		await advanceUntilDecision(page);
		const dialog = page.getByTestId('decision-dialog');
		const choice = dialog.locator('ul button:enabled').first();
		const label = (await choice.locator('span').first().textContent()) ?? '';
		await choice.click();

		const outcome = dialog.getByTestId('decision-outcome');
		await expect(outcome).toBeVisible();
		await expect(outcome.getByRole('heading')).toHaveText(`« ${label} »`);
		await expect(outcome.locator('#decision-text')).not.toBeEmpty();
		await outcome.getByRole('button', { name: /^(Continuer|Décision suivante)/u }).click();
		await settleDecisions(page);
		await expect(dialog).toBeHidden();

		await page.reload();
		await page.getByRole('button', { name: 'Reprendre la carrière' }).click();
		await expect(page.getByTestId('decision-dialog')).toBeHidden();
		await openTab(page, 'Journal');
		await showAllYears(page);
		await expect(page.getByText(/^Décision — /)).toHaveCount(1);
	});

	test('met en scène un résultat d’élection dans la note, avec son graphique', async ({ page }) => {
		// Vraie campagne municipale : candidature au T1 2000, scrutin à la fin du T1 2001.
		// Seed choisie pour un scrutin tranché au premier tour (changée en B-13, puis en B-16c :
		// les nouveaux événements d’origine menaient l’ancienne à un second tour).
		await startCareer(page, 'e2e-scrutin-6');
		await openTab(page, 'Ma commune');
		await page.getByTestId('open-ballot-ballot.1').click();
		await page
			.getByTestId('ballot-sheet')
			.getByRole('button', { name: 'Se présenter : Élections municipales du T1 2001' })
			.click();
		await page
			.getByTestId('ballot-sheet')
			.getByRole('button', { name: 'Fermer', exact: true })
			.last()
			.click();
		for (let quarter = 0; quarter < 5; quarter += 1) {
			await nextQuarter(page);
			await settleDecisions(page);
		}
		await expect(page.getByTestId('game-date')).toHaveText('T2 2001 · 31 ans');
		await page.getByTestId('reopen-note').click();
		const fact = page.getByTestId('note-fact').first();
		await expect(fact).toHaveAttribute('data-kind', /^(victory|defeat)$/u);
		await expect(fact).toContainText(/(Victoire|Défaite) — Élections municipales/u);
		// Procès-verbal commun (P3-29) : candidatures, tours et issue du joueur.
		// Soir d'élection (B-26) : barres du tour décisif et tampon de la Une.
		await expect(fact.getByTestId('election-night')).toContainText(/Victoire|Défaite/u);
		const report = fact.getByTestId('ballot-report');
		await expect(report).toBeVisible();
		await expect(report.getByRole('row', { name: /Votre liste/u })).toBeVisible();
		await expect(fact.getByTestId('note-record')).toContainText(
			'Bilan électoral de votre carrière'
		);
	});
});

test.describe('premiers pas guidés (P3-40)', () => {
	test('guide les premiers objectifs, se masque et se réactive depuis l’accueil', async ({
		page
	}) => {
		await startCareer(page, 'e2e-premiers-pas');
		// Le lancement ouvre l'onglet Trimestre : la carte complète y présente les objectifs.
		const card = page.getByTestId('first-steps');
		await expect(card).toContainText('Premiers pas 1/6');
		await expect(card).toContainText('Composer un premier trimestre');
		await nextQuarter(page);
		await expect(card).toContainText('Premiers pas 2/6');
		await expect(card).toContainText('Adhérer à un parti ou rester indépendant');
		await card.getByRole('button', { name: 'Aller à : La France' }).click();
		await expect(page.getByTestId('first-steps-bubble')).toBeVisible();
		// Masqués, ils disparaissent partout, puis se réactivent depuis l'accueil.
		await page.getByRole('button', { name: 'Masquer les premiers pas' }).click();
		await expect(page.getByTestId('first-steps-bubble')).toHaveCount(0);
		await page.reload();
		await page.getByRole('button', { name: 'Réactiver les premiers pas' }).click();
		await page.getByRole('button', { name: 'Reprendre la carrière' }).click();
		await expect(page.getByTestId('first-steps')).toBeVisible();
	});
});

test.describe('retraite et carnet des carrières (P3-37, P3-41)', () => {
	test('confirme la retraite, ouvre le bilan et archive la carrière au carnet', async ({
		page
	}) => {
		await startCareer(page, 'e2e-carnet');
		// D-08 : la retraite quitte l'agenda et s'annonce depuis la barre du bas.
		await expect(
			page.getByRole('button', { name: 'Ajouter « Se retirer de la vie politique » au plan' })
		).toHaveCount(0);
		// Démarche sans temps (B-05) : même un plan plein n'empêche pas de l'annoncer.
		const remaining = await page.getByTestId('time-remaining').textContent();
		await retire(page);
		await expect(page.getByTestId('time-remaining')).toHaveText(remaining ?? '');
		await expect(page.getByTestId('plan-procedures')).toContainText(
			'Se retirer de la vie politique'
		);
		// Annulable tant que le trimestre n'est pas joué.
		await page
			.getByTestId('retirement-announced')
			.getByRole('button', { name: 'Renoncer' })
			.click();
		await expect(page.getByTestId('retirement-announced')).toHaveCount(0);
		await retire(page);
		await page.getByRole('button', { name: 'Trimestre suivant' }).click();
		await expect(page.getByText(/Portrait/u).first()).toBeVisible();
		// Partage (P3-42) : seed affichée, retour téléchargé avec une note.
		await expect(page.getByTestId('career-seed')).toHaveText('Graine de la partie : e2e-carnet');
		await page.getByRole('button', { name: 'Exporter un retour' }).click();
		const feedback = page.getByTestId('feedback-dialog');
		await feedback.getByLabel('Votre note (facultative)').fill('Partie très drôle.');
		const download = page.waitForEvent('download');
		await feedback.getByRole('button', { name: 'Télécharger le retour' }).click();
		expect((await download).suggestedFilename()).toBe('retour-e2e-carnet.json');
		// Le carnet, à l'accueil, garde la carrière, puis s'efface sur demande.
		await page.goto('./');
		const logbook = page.getByTestId('logbook');
		await expect(logbook.getByTestId('logbook-entry')).toHaveCount(1);
		await expect(logbook).toContainText('Graine : e2e-carnet');
		await logbook.getByRole('button', { name: 'Vider le carnet' }).click();
		await expect(logbook.getByTestId('logbook-entry')).toHaveCount(0);
	});

	test('garde toute la barre du bas après une décision qui bloquait la retraite', async ({
		page
	}) => {
		await startCareer(page, 'e2e-decision');
		await advanceUntilDecision(page);
		// Décision en attente : retraite indisponible, motif en infobulle (« Pourquoi ? »).
		const footer = page.getByTestId('turn-controls');
		await expect(
			footer.getByRole('button', { name: 'Se retirer de la vie politique' })
		).toBeDisabled();
		await expect(footer.getByText('Pourquoi ?')).toHaveCount(1);
		await settleDecisions(page);
		// L'infobulle disparaît avec son motif : le reste de la barre doit rester en place
		// (la bulle déplacée dans `body` emportait tout ce qui la suivait).
		await expect(footer.getByText('Pourquoi ?')).toHaveCount(0);
		await expect(footer.getByRole('button', { name: 'Trimestre suivant' })).toBeEnabled();
		await expect(footer.getByRole('button', { name: 'Exporter' })).toBeVisible();
		await expect(footer.getByTestId('save-status')).toBeVisible();
		await nextQuarter(page);
		await expect(footer.getByRole('button', { name: 'Trimestre suivant' })).toBeVisible();
	});
});

test.describe('rejouer une partie (P3-42)', () => {
	test('relance la même seed et le même profil après confirmation', async ({ page }) => {
		await startCareer(page, 'e2e-rejouer');
		await retire(page);
		await page.getByRole('button', { name: 'Trimestre suivant' }).click();
		await page.getByRole('button', { name: 'Rejouer cette partie' }).click();
		await page.getByRole('button', { name: 'Remplacer et commencer' }).click();
		await expect(page.getByTestId('game-date')).toHaveText('T1 2000 · 30 ans');
	});
});

test.describe('livraison (P3-10)', () => {
	test('tient à 1 100 px de large sans défilement horizontal', async ({ page }) => {
		await page.setViewportSize({ width: 1100, height: 800 });
		await startCareer(page, 'e2e-1100');
		for (const name of [
			'Trimestre',
			'Ma commune',
			'Vie privée',
			'Mon réseau',
			'La France',
			'Journal'
		]) {
			await openTab(page, name);
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - window.innerWidth
			);
			expect(overflow, name).toBeLessThanOrEqual(0);
		}
	});
});

test.describe('agenda en cartes (B-11)', () => {
	test('montre thèmes, classiques, main du trimestre et fiche ; la rotation ne s’épingle pas', async ({
		page
	}) => {
		await startCareer(page);
		const themes = page.getByRole('group', { name: 'Thèmes de l’agenda' });
		// Thèmes vides masqués : ni Parti ni Mandat sans adhésion ni mandat.
		await expect(themes.getByRole('button')).toHaveText([
			/Terrain/u,
			/Médias/u,
			/Réseau et argent/u,
			/Vie perso/u
		]);
		// Deux classiques et une main garantie de trois cartes tirées (30 novembre 2026).
		const cards = (theme: string) =>
			page.getByTestId(`cards-${theme}`).locator('[data-testid^="card-"]');
		expect(await cards('field').count()).toBeGreaterThanOrEqual(4);
		// Même sans notoriété, les Médias ont leur main complète (playtest B-18).
		await page.getByTestId('theme-media').click();
		expect(await cards('media').count()).toBeGreaterThanOrEqual(4);
		await page.getByTestId('theme-field').click();
		await expect(page.getByTestId('card-activism.leaflets')).not.toContainText('Ce trimestre');
		const rotation = page.getByTestId('card-activism.football_club');
		await expect(rotation).toContainText('Ce trimestre');

		// Fiche en surimpression : description, pastilles, ajout (qui la referme).
		await rotation.click();
		const detail = page.getByTestId('card-detail');
		await expect(detail).toContainText('Soutenir le club de football local');
		await expect(detail).toContainText('elle ne s’épingle pas');
		// Effets incertains (B-12) : sans entourage, la classe moyenne (origine par défaut)
		// lit les soutiens d’instinct (B-13) ; les autres grandeurs restent non chiffrées.
		await expect(page.getByTestId('forecast-note-activism.football_club')).toContainText(
			'Fourchettes chiffrées par : votre instinct (origine).'
		);
		await expect(page.getByTestId('last-time-activism.football_club')).toHaveCount(0);
		await detail
			.getByRole('button', { name: 'Ajouter « Soutenir le club de football local » au plan' })
			.click();
		const notebook = page.getByTestId('plan-notebook');
		await expect(notebook.getByTestId('notebook-step')).toHaveCount(1);
		await expect(notebook.getByTestId('pin-off-0')).toBeVisible();
		await expect(
			notebook.getByRole('button', { name: /Épingler « Soutenir le club de football local »/u })
		).toHaveCount(0);

		// Famille à l'échelle : trois formats dans le détail.
		await page.getByTestId('theme-network').click();
		await expect(page.getByTestId('play-organization.fundraising')).toContainText('3 formats');
		await page.getByTestId('card-organization.fundraising').click();
		await expect(detail.getByRole('list', { name: 'Formats' }).getByRole('listitem')).toHaveCount(
			3
		);
		await page.keyboard.press('Escape');

		// Carte ciblée : la cible se choisit dans le détail.
		await page.getByTestId('theme-media').click();
		await page.getByTestId('card-media.interview').click();
		await expect(
			detail.getByRole('list', { name: /Cibles/u }).getByRole('listitem')
		).not.toHaveCount(0);
		await page.keyboard.press('Escape');

		// « Modifier le plan » ne cherche que dans les cartes du trimestre.
		await page.getByRole('button', { name: 'Modifier le plan' }).click();
		const sheet = page.getByRole('dialog', { name: 'Modifier le plan' });
		await sheet.getByRole('searchbox', { name: 'Rechercher une activité' }).fill('vacances');
		await expect(sheet.getByText('Aucune activité ne correspond.')).toBeVisible();
	});
	test('vise une grande ville aux municipales, puis adoube un dauphin (B-35)', async ({
		page
	}, testInfo) => {
		const content = loadContentFromFiles();
		const base = createGame({ seed: 'e2e-demenagement' }, content);
		const town = {
			name: base.player.territory.homeTown.name,
			sizeId: base.player.territory.homeTown.sizeId
		};
		const term = (instanceId: string, mandateId: string) => ({
			instanceId,
			mandateId,
			startTurn: -20,
			access: 'election' as const,
			status: 'active' as const,
			endTurn: null,
			endReason: null,
			side: mandateId === 'mandate.mayor' ? null : ('majority' as const),
			portfolio: null,
			town
		});
		const state = {
			...base,
			resources: { ...base.resources, personalCashCents: 2_000_000 },
			world: { ...base.world, commune: { ...base.world.commune!, mayorId: null } },
			mandates: [term('term.1', 'mandate.municipal_councillor'), term('term.2', 'mandate.mayor')]
		};
		const exported = exportSave(createEnvelope(state, content, '2026-12-03T10:00:00.000Z'));
		const file = testInfo.outputPath(exported.fileName);
		writeFileSync(file, exported.text);

		await page.goto('./');
		await page.getByTestId('import-input').setInputFiles(file);
		await openTab(page, 'Ma commune');
		const relocation = page.getByTestId('relocation');
		await expect(relocation).toContainText('Viser une grande ville de la région');
		const first = relocation.getByTestId('city-city.1');
		await expect(first).toContainText('Grande ville');
		await expect(first).toContainText('Se représente');
		await first.scrollIntoViewIfNeeded();
		await page.screenshot({ path: testInfo.outputPath('villes-proposees.png'), fullPage: false });
		await first.getByTestId('plan-city-city.1').click();
		await expect(first).toContainText('Prévu ce trimestre');
		await nextQuarter(page);
		await settleDecisions(page);
		await openTab(page, 'Ma commune');
		await expect(page.getByTestId('relocation-moved')).toContainText(
			`Vous siégez encore à ${town.name}`
		);
		const dauphin = page.getByTestId('dauphin');
		await dauphin.scrollIntoViewIfNeeded();
		await page.screenshot({ path: testInfo.outputPath('dauphin.png'), fullPage: false });
		await dauphin.getByTestId('plan-dauphin').click();
		await expect(dauphin).toContainText('Prévu ce trimestre');
	});
});
