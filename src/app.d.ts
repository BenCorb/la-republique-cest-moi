// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	/** Version du jeu (package.json), injectée par Vite (`vite.config.ts`). */
	const __APP_VERSION__: string;
	const __LEADERBOARD_URL__: string;

	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
