import type { PlayerView, SectionId } from '#lib/game/app/view-model.ts';
import type { GameTab } from './tabs.ts';

/** Une chose à faire dans l'onglet, avec la section où agir. */
export interface ScreenTodo {
	readonly label: string;
	readonly section: SectionId | null;
	readonly level: 'danger' | 'warning';
}

const plural = (count: number, word: string, many = `${word}s`): string =>
	`${count} ${count > 1 ? many : word}`;

/**
 * « À faire ici » (audit B-21, décision déléguée, provisoire) : deux ou trois
 * actions utiles de l'onglet, chacune menant à sa section. Lecture seule de la
 * projection, sans règle de jeu : le moteur reste seul juge de ce qui est permis.
 */
export function screenTodos(view: PlayerView, tab: GameTab): readonly ScreenTodo[] {
	if (view.phase === 'ended') return [];
	const items: ScreenTodo[] = [];
	if (tab === 'quarter') {
		if (!view.plan.valid) items.push({ label: 'plan à corriger', section: null, level: 'danger' });
		else if (view.plan.timeRemaining > 0)
			items.push({
				label: `${view.plan.timeRemaining} pts à placer`,
				section: null,
				level: 'warning'
			});
	}
	const arena = view.arenas.find((entry) => entry.id === tab);
	if (arena && arena.id !== 'party') {
		const campaigns = arena.ballots.filter((ballot) => ballot.campaign !== null).length;
		if (campaigns > 0)
			items.push({
				label: plural(campaigns, 'campagne à mener', 'campagnes à mener'),
				section: 'elections',
				level: 'danger'
			});
		const toPrepare = arena.pledges.filter(
			(pledge) => pledge.inProgress && pledge.prepareAddable && !pledge.preparePlanned
		).length;
		if (toPrepare > 0)
			items.push({
				label: plural(toPrepare, 'promesse à préparer', 'promesses à préparer'),
				section: 'promises',
				level: 'warning'
			});
	}
	if (tab === 'private') {
		if (view.justice.cases.some((legalCase) => !legalCase.closed))
			items.push({ label: 'affaire en justice', section: 'justice', level: 'danger' });
		if (view.health.tone === 'danger')
			items.push({ label: 'santé', section: 'health', level: 'danger' });
		else if (view.stress.tone === 'danger')
			items.push({ label: 'stress', section: 'health', level: 'warning' });
		if (!view.employment.current && view.employment.offers.length > 0)
			items.push({
				label: plural(view.employment.offers.length, 'offre d’emploi', 'offres d’emploi'),
				section: 'employment',
				level: 'warning'
			});
	}
	if (tab === 'network') {
		const open = view.entourage.posts.filter((post) => !post.lockedReason && !post.occupant);
		const resumes = open.reduce((total, post) => total + post.candidates.length, 0);
		if (resumes > 0)
			items.push({
				label: plural(resumes, 'CV à examiner', 'CV à examiner'),
				section: 'team',
				level: 'warning'
			});
		else if (open.length > 0)
			items.push({
				label: plural(open.length, 'poste à pourvoir', 'postes à pourvoir'),
				section: 'team',
				level: 'warning'
			});
	}
	if (tab === 'france') {
		const critical = view.news[0]?.items.some((item) => item.aboutPlayer && item.critical);
		if (critical) items.push({ label: 'article critique', section: 'press', level: 'warning' });
	}
	return items.slice(0, 3);
}
