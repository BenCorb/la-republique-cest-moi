/**
 * Rapport d'équilibrage du catalogue (`npm run content:report`, B-08, D-12) :
 * rendement par point de temps, volumes de cartes, montants hors fourchette
 * habituelle. Le rapport signale sans échouer (sauf catalogue invalide).
 *
 * Exécuté directement par Node (suppression native des types TypeScript).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { loadContentFromFiles } from '../src/lib/game/content/load-node.ts';
import { buildContentReport, renderContentReport } from '../src/lib/game/content/report.ts';

const HELP = `Usage : npm run content:report -- [options]

  --format <format>   text ou json (défaut : text)
  --output <chemin>   Écrit le rapport dans un fichier au lieu de stdout
  --help              Affiche cette aide`;

export interface ReportOptions {
	readonly format: 'text' | 'json';
	readonly output: string | null;
}

export function parseReportArgs(args: readonly string[]): ReportOptions | null {
	let format: ReportOptions['format'] = 'text';
	let output: string | null = null;
	for (let index = 0; index < args.length; index += 1) {
		const option = args[index]!;
		if (option === '--help') return null;
		const value = args[index + 1];
		if (!value || value.startsWith('--')) throw new Error(`Valeur manquante après ${option}.`);
		index += 1;
		if (option === '--format') {
			if (value !== 'text' && value !== 'json') throw new Error(`Format inconnu : ${value}.`);
			format = value;
		} else if (option === '--output') {
			output = value;
		} else {
			throw new Error(`Option inconnue : ${option}.`);
		}
	}
	return { format, output };
}

function main(): void {
	try {
		const options = parseReportArgs(process.argv.slice(2));
		if (!options) {
			console.log(HELP);
			return;
		}
		const report = buildContentReport(loadContentFromFiles());
		const serialized =
			options.format === 'json'
				? `${JSON.stringify(report, null, 2)}\n`
				: renderContentReport(report);
		if (options.output) {
			const path = resolve(options.output);
			mkdirSync(dirname(path), { recursive: true });
			writeFileSync(path, serialized, 'utf8');
			console.error(`Rapport écrit dans ${path}.`);
		} else {
			process.stdout.write(serialized);
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}

if (import.meta.main) main();
