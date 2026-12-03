/**
 * Fiche de scrutin ouverte (onglets par arène, B-30) : une seule fiche pour la coque,
 * ouverte depuis les cartes d'arène, le carnet ou la barre du bas. État d'interface,
 * hors sauvegarde.
 */
export const ballotSheet = $state<{ id: string | null }>({ id: null });

export function openBallot(id: string): void {
	ballotSheet.id = id;
}

export function closeBallot(): void {
	ballotSheet.id = null;
}
