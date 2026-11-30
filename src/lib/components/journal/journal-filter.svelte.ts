/**
 * Filtre du journal (état d'interface, hors sauvegarde) : partagé pour que
 * l'onglet Politique ouvre directement l'historique électoral.
 */
export type JournalFilter = 'all' | 'decision' | 'money' | 'press' | 'elections';

export const journalFilter = $state<{ value: JournalFilter }>({ value: 'all' });

/** Année affichée : `null` pour l'année la plus récente, `'all'` pour toutes. */
export const journalYear = $state<{ value: number | 'all' | null }>({ value: null });
