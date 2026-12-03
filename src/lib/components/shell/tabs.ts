import type { ArenaId } from '#lib/game/app/view-model.ts';

/**
 * Onglets de la partie : Trimestre, les arènes ouvertes avec la carrière (chantier
 * B-30 : commune, parti, région, Parlement, Gouvernement), puis les onglets fixes.
 * Aucun onglet factice (DESIGN.md §3) : une arène n'apparaît que si elle sert.
 */
export type FixedTab = 'quarter' | 'private' | 'network' | 'france' | 'journal';
export type GameTab = FixedTab | ArenaId;

/** Libellés des onglets, partagés par la navigation et les premiers pas (P3-40). */
export const TAB_LABELS: Readonly<Record<GameTab, string>> = {
	quarter: 'Trimestre',
	commune: 'Ma commune',
	party: 'Mon parti',
	region: 'Ma région',
	parliament: 'Le Parlement',
	government: 'Le Gouvernement',
	private: 'Vie privée',
	network: 'Mon réseau',
	france: 'La France',
	journal: 'Journal'
};

/** Onglet d'arène (contenu ouvert avec la carrière). */
export const isArenaTab = (tab: GameTab): tab is ArenaId =>
	tab === 'commune' ||
	tab === 'party' ||
	tab === 'region' ||
	tab === 'parliament' ||
	tab === 'government';

/** Onglets du bas de l'accueil : carnet de ce navigateur ou classement en ligne (B-27). */
export type HomeTab = 'logbook' | 'leaderboard';
