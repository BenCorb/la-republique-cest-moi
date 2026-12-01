/** Limite de débit en mémoire, par clé (adresse), sur une fenêtre glissante (B-27). */
export class RateLimiter {
	private readonly hits = new Map<string, number[]>();
	private readonly limit: number;
	private readonly windowMs: number;

	constructor(limit: number, windowMs: number) {
		this.limit = limit;
		this.windowMs = windowMs;
	}

	/** Compte un appel ; `false` si la clé a déjà atteint sa limite dans la fenêtre. */
	take(key: string, now: number): boolean {
		const since = now - this.windowMs;
		const recent = (this.hits.get(key) ?? []).filter((at) => at > since);
		if (recent.length >= this.limit) {
			this.hits.set(key, recent);
			return false;
		}
		recent.push(now);
		this.hits.set(key, recent);
		if (this.hits.size > 10_000) this.prune(now);
		return true;
	}

	/** Oublie les clés sans appel récent (borne la mémoire). */
	prune(now: number): void {
		const since = now - this.windowMs;
		for (const [key, times] of this.hits) {
			if (times.every((at) => at <= since)) this.hits.delete(key);
		}
	}
}
