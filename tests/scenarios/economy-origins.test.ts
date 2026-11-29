import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/lib/game/content/load.ts';
import { hashSeed } from '../../src/lib/game/engine/random.ts';
import { simulateCareer } from '../../src/lib/game/simulation/index.ts';

const content = loadContent();
const LONG_SCENARIO_TIMEOUT = 60_000;

/** Seeds dont le simulateur tire l'origine voulue (même tirage que `simulateCareer`). */
function seedsFor(origin: string, count: number): string[] {
	const seeds: string[] = [];
	for (let index = 0; seeds.length < count && index < 500; index += 1) {
		const seed = `b08-origine-${index}`;
		const drawn = content.originIds[hashSeed(`${seed}:origine`) % content.originIds.length];
		if (drawn === origin) seeds.push(seed);
	}
	return seeds;
}

describe(
	'scénario : carrières viables au barème réaliste (B-08)',
	{ timeout: LONG_SCENARIO_TIMEOUT },
	() => {
		for (const origin of ['origin.working_class', 'origin.upper_class']) {
			it(`mène des carrières complètes et élues depuis ${origin}`, () => {
				const runs = seedsFor(origin, 3).flatMap((seed) =>
					(['ambitious', 'prudent'] as const).map((strategy) =>
						simulateCareer(seed, strategy, 400, content)
					)
				);
				expect(runs).toHaveLength(6);
				for (const run of runs) {
					expect(run.origin).toBe(origin);
					expect(run.error).toBeNull();
					expect(run.invariantViolations).toEqual([]);
					expect(run.status).toBe('ended');
				}
				// Au moins une carrière ambitieuse remporte un scrutin et obtient un mandat.
				const ambitious = runs.filter((run) => run.strategy === 'ambitious');
				expect(ambitious.some((run) => run.campaignsWon > 0 && run.highestMandate !== null)).toBe(
					true
				);
			});
		}
	}
);
