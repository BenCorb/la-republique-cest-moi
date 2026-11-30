/**
 * Filtre du journal (état d'interface, hors sauvegarde) : partagé pour que
 * l'onglet Politique ouvre directement l'historique électoral.
 */
export type JournalFilter = 'all' | 'decision' | 'money' | 'press' | 'elections';

export const journalFilter = $state<{ value: JournalFilter }>({ value: 'all' });
