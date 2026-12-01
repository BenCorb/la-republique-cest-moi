/** Démarrage du service de classement (B-27). */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { RULES_VERSION } from '../../src/lib/game/engine/index.ts';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { SubmissionQueue } from './queue.ts';
import { RecordStore } from './store.ts';
import { workerRunner } from './worker-runner.ts';

const config = readConfig();
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
	version: string;
};
const store = new RecordStore(config.databasePath);
const queue = new SubmissionQueue(config.maxQueue);
const runner = workerRunner({ timeoutMs: config.replayTimeoutMs, memoryMb: config.replayMemoryMb });
// Le catalogue n'est chargé que dans le fil de rejeu (mémoire du Pi) : il donne sa version.
const versions = {
	gameVersion: pkg.version,
	rulesVersion: RULES_VERSION,
	contentVersion: await runner.warmUp()
};
const server = createServer(createApp({ config, store, queue, runner, versions }));
server.requestTimeout = 30_000;
server.headersTimeout = 15_000;
server.listen(config.port, config.host, () => {
	console.log(
		`Classement ${versions.gameVersion} (règles ${versions.rulesVersion}, ${versions.contentVersion}) sur ${config.host}:${config.port}`
	);
});

const stop = (): void => {
	server.close();
	void queue
		.drained()
		.then(() => runner.close())
		.finally(() => {
			store.close();
			process.exit(0);
		});
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
