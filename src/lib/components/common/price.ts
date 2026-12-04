/**
 * Prix affiché sur une carte : le montant d'un coût, sans son signe. L'argent se
 * lit à son « € » ; toute autre ressource est nommée (« 10 influence »), pour
 * qu'on sache ce que la carte demande (playtest 0.3.0).
 */
export function costPrice(cost: string): string {
	const match = /^([^−-]*)[−-]\s*(.*)$/u.exec(cost);
	if (!match) return cost;
	const name = match[1]!.trim();
	const amount = match[2]!;
	return amount.includes('€') || name === '' ? amount : `${amount} ${name.toLocaleLowerCase('fr')}`;
}

/** Prix de plusieurs coûts, joints par « + » ; `null` sans coût. */
export function costsPrice(costs: readonly string[]): string | null {
	return costs.map(costPrice).join(' + ') || null;
}
