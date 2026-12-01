/**
 * Couleur d'identité d'un parti (audit visuel global) : la même partout où les
 * partis sont comparés (barres d'intentions de vote, courbe, légende). Rang du
 * parti dans l'ordre du catalogue, palette `--color-series-1…8` ; au-delà, gris.
 */
export function partyColor(partyIds: readonly string[], partyId: string): string {
	const index = partyIds.indexOf(partyId);
	return index >= 0 && index < 8 ? `var(--color-series-${index + 1})` : 'var(--color-muted)';
}
