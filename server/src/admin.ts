/**
 * Outils d'exploitation (B-27), lancés dans le conteneur :
 *   node server/src/admin.ts backup <fichier>   copie cohérente de la base
 *   node server/src/admin.ts hide <id>          masque un record (modération)
 *   node server/src/admin.ts show <id>          le rétablit
 *   node server/src/admin.ts list [n]           derniers records
 */
import { readConfig } from './config.ts';
import { RecordStore } from './store.ts';

const [command, argument] = process.argv.slice(2);
const store = new RecordStore(readConfig().databasePath);
try {
	switch (command) {
		case 'backup': {
			if (!argument) throw new Error('Chemin de la copie attendu.');
			await store.backupTo(argument);
			console.log(`Copie écrite : ${argument}`);
			break;
		}
		case 'hide':
		case 'show': {
			const id = Number(argument);
			if (!store.setHidden(id, command === 'hide')) throw new Error(`Record inconnu : ${argument}`);
			console.log(`Record ${id} ${command === 'hide' ? 'masqué' : 'rétabli'}.`);
			break;
		}
		case 'list': {
			const rows = store.db
				.prepare(
					'SELECT id, version, pseudonym, ambition, quarters, hidden, submitted_at FROM records ORDER BY id DESC LIMIT ?'
				)
				.all(Number(argument ?? 20));
			console.table(rows);
			break;
		}
		default:
			throw new Error('Commande attendue : backup, hide, show ou list.');
	}
} finally {
	store.close();
}
