/**
 * Scrutins à venir du carnet et de la barre du bas (B-30) : état court et scrutin
 * rappelé en premier.
 */
import { describe, expect, it } from 'vitest';
import {
	ballotStatus,
	nextBallot,
	shortBallot
} from '../../src/lib/components/career/ballot-status.ts';
import { projectView } from '../../src/lib/game/app/view-model.ts';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { createGame } from '../../src/lib/game/engine/index.ts';

const content = loadContent();

describe('scrutins à venir (B-30)', () => {
	const state = createGame({ seed: 'e2e-carriere' }, content);
	const view = projectView(state, [], content);
	const byLabel = (label: string) =>
		view.career.calendar.find((ballot) => ballot.label.includes(label))!;

	it('disent l’état de la candidature en quelques mots', () => {
		expect(shortBallot(byLabel('municipales'))).toBe('Municipales');
		expect(ballotStatus(byLabel('municipales'))).toEqual({
			text: 'Dépôt avant le T3 2000',
			tone: 'open'
		});
		expect(ballotStatus(byLabel('sénatoriales')).tone).toBe('closed');
	});

	it('rappellent d’abord l’échéance la plus proche, même après une candidature signée', () => {
		expect(nextBallot(view.career.calendar)?.label).toBe('Élections municipales');
		const legislative = byLabel('législatives');
		const planned = projectView(
			state,
			[{ kind: 'action', id: view.career.declareActionId!, target: legislative.ballotId }],
			content
		);
		const signed = planned.career.calendar.find(
			(ballot) => ballot.ballotId === legislative.ballotId
		)!;
		expect(ballotStatus(signed)).toEqual({ text: 'Candidature signée', tone: 'active' });
		// Le dépôt des municipales (dans 2 trimestres) passe avant les législatives (dans 9).
		expect(nextBallot(planned.career.calendar)?.label).toBe('Élections municipales');
		expect(nextBallot([])).toBeNull();
	});
});
