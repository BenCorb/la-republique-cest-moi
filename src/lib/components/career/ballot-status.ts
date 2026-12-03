import type { BallotView } from '#lib/game/app/view-model.ts';

/** État court d'un scrutin pour le carnet et la barre du bas (onglets par arène, B-30). */
export interface BallotStatus {
	readonly text: string;
	/** `urgent` : dernier trimestre pour déposer, ou scrutin de campagne ce trimestre. */
	readonly tone: 'urgent' | 'active' | 'open' | 'closed';
}

/** Nom court du scrutin : « Municipales », « Législatives anticipées ». */
export const shortBallot = (ballot: BallotView): string => {
	const label = ballot.label.replace(/^Élections /u, '');
	return `${label.charAt(0).toUpperCase()}${label.slice(1)}${ballot.early ? ' anticipées' : ''}`;
};

/** Le joueur a signé une candidature (ou une demande de place) pour ce scrutin. */
const signed = (ballot: BallotView): boolean =>
	ballot.candidacyPlanned || ballot.listPlace?.planned === true;

export function ballotStatus(ballot: BallotView): BallotStatus {
	if (ballot.campaign)
		return ballot.turnsLeft === 0
			? { text: 'Scrutin ce trimestre', tone: 'urgent' }
			: { text: `En campagne · prép. ${ballot.campaign.preparation}`, tone: 'active' };
	if (signed(ballot)) return { text: 'Candidature signée', tone: 'active' };
	const open =
		ballot.filingTurnsLeft >= 0 && (ballot.candidacyAddable || ballot.listPlace?.addable === true);
	if (!open) return { text: 'Candidature fermée pour vous', tone: 'closed' };
	if (ballot.filingTurnsLeft === 0)
		return { text: 'Dernier trimestre pour déposer', tone: 'urgent' };
	return {
		text: `Dépôt avant le ${ballot.filing.replace(/^Candidatures closes au /u, '')}`,
		tone: 'open'
	};
}

/**
 * Scrutin à rappeler dans la barre du bas : une campagne qui se vote ce trimestre ou
 * un dernier trimestre de dépôt d'abord, puis l'échéance la plus proche (clôture des
 * candidatures pour un scrutin ouvert, scrutin pour une campagne ou une candidature
 * signée). `null` quand aucun scrutin ne concerne le joueur.
 */
export function nextBallot(calendar: readonly BallotView[]): BallotView | null {
	const due = (ballot: BallotView): number | null => {
		const tone = ballotStatus(ballot).tone;
		if (tone === 'closed') return null;
		if (tone === 'urgent') return -1;
		return tone === 'open' ? ballot.filingTurnsLeft : ballot.turnsLeft;
	};
	let best: BallotView | null = null;
	for (const ballot of calendar) {
		const turns = due(ballot);
		if (turns !== null && (best === null || turns < due(best)!)) best = ballot;
	}
	return best;
}
