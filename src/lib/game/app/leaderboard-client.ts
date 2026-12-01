/**
 * Client du classement en ligne (B-27) : seul module du jeu qui parle au réseau.
 * Le jeu reste jouable sans lui : chaque appel a un délai court et rend une erreur
 * lisible, jamais une exception ; aucune donnée de partie n'en dépend.
 */
import type {
	LeaderboardEntry,
	LeaderboardQuery,
	RecordSubmission,
	SubmissionStatus
} from '../leaderboard/index.ts';

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export type Reply<T> =
	{ readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

export interface Leaderboard {
	readonly version: string;
	readonly total: number;
	readonly entries: readonly LeaderboardEntry[];
}

export const UNREACHABLE =
	'Le classement est injoignable pour le moment. Votre partie n’en dépend pas : réessayez plus tard.';

export class LeaderboardClient {
	private readonly base: string;
	private readonly fetcher: Fetcher;
	private readonly timeoutMs: number;

	constructor(base: string, fetcher: Fetcher, timeoutMs = 10_000) {
		this.base = base.replace(/\/+$/u, '');
		this.fetcher = fetcher;
		this.timeoutMs = timeoutMs;
	}

	/** Le service est-il configuré pour ce build ? */
	get enabled(): boolean {
		return this.base !== '';
	}

	leaderboard(query: LeaderboardQuery): Promise<Reply<Leaderboard>> {
		const params = new URLSearchParams();
		for (const [key, value] of Object.entries(query)) {
			if (typeof value === 'string' && value !== '') params.set(key, value);
		}
		return this.call<Leaderboard>(`/api/leaderboard?${params.toString()}`);
	}

	submit(submission: RecordSubmission): Promise<Reply<{ id: string } & SubmissionStatus>> {
		return this.call(`/api/records`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(submission)
		});
	}

	status(id: string): Promise<Reply<{ id: string } & SubmissionStatus>> {
		return this.call(`/api/records/${encodeURIComponent(id)}`);
	}

	private async call<T>(path: string, init: RequestInit = {}): Promise<Reply<T>> {
		if (!this.enabled) return { ok: false, message: UNREACHABLE };
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), this.timeoutMs);
		try {
			const response = await this.fetcher(`${this.base}${path}`, {
				...init,
				signal: controller.signal
			});
			const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
			if (!response.ok || body === null) {
				return { ok: false, message: body?.error ?? UNREACHABLE };
			}
			return { ok: true, value: body };
		} catch {
			return { ok: false, message: UNREACHABLE };
		} finally {
			clearTimeout(timer);
		}
	}
}
