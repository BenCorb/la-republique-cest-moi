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

/** Initiales d'un nom (deux au plus), pour les médaillons des cartes (B-21). */
export function initialsOf(name: string): string {
	return (
		name
			.split(/[\s-]+/)
			.filter((part) => /^\p{Lu}/u.test(part))
			.slice(0, 2)
			.map((part) => part[0])
			.join('') || name.slice(0, 1).toLocaleUpperCase('fr-FR')
	);
}

/** Couleur de carte d'une personne selon son cercle (B-21). */
export const RING_THEME: Readonly<Record<AvatarRing, string>> = {
	family: 'var(--color-cat-personal)',
	rival: 'var(--color-danger)',
	media: 'var(--color-cat-media)',
	party: 'var(--color-cat-party)',
	staff: 'var(--color-cat-field)',
	other: 'var(--color-cat-other)'
};
