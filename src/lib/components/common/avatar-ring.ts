/** Liseré du médaillon d'une personne selon son rôle public (P3-26). */
export type AvatarRing = 'family' | 'party' | 'rival' | 'staff' | 'media' | 'other';

export function ringOf(role: string): AvatarRing {
	const lower = role.toLocaleLowerCase('fr');
	if (lower.startsWith('famille')) return 'family';
	if (lower.includes('adversaire') || lower.includes('rival')) return 'rival';
	if (lower.includes('journal') || lower.includes('presse')) return 'media';
	if (lower.includes('parti') || lower.includes('dirigeant')) return 'party';
	if (lower.includes('collabor') || lower.includes('équipe')) return 'staff';
	return 'other';
}
