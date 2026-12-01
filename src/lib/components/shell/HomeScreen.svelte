<script lang="ts">
	import { Download, Play, RotateCcw, Sparkles, Upload } from '@lucide/svelte';
	import CardFace from '#lib/components/agenda/CardFace.svelte';
	import { downloadExport } from '#lib/game/app/browser.ts';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import GameShell from './GameShell.svelte';
	import SaveBanner from './SaveBanner.svelte';
	import LogbookCard from './LogbookCard.svelte';
	import LeaderboardPanel from './LeaderboardPanel.svelte';
	import type { LeaderboardClient } from '#lib/game/app/leaderboard-client.ts';
	import type { LogbookEntry } from '#lib/game/app/view-model.ts';
	import type { HomeTab } from './tabs.ts';

	/**
	 * Accueil (DESIGN.md §4.1) : reprendre (mis en évidence, avec dates), nouvelle
	 * carrière, import. Toute sauvegarde existante, lisible ou non, n'est remplacée
	 * qu'après confirmation (gérée par la page). Gabarit B-21 : grand titre, éventail
	 * de cartes décoratif, carnet des carrières en coupures.
	 */
	interface Props {
		session: GameSession;
		onNewCareer: () => void;
		onImport: (text: string) => void;
		/** Premiers pas masqués (P3-40), réactivables d'ici. */
		firstStepsHidden?: boolean;
		onShowFirstSteps?: () => void;
		/** Carnet des carrières (P3-41). */
		logbook?: readonly LogbookEntry[];
		onRemoveLogbook?: (id: string | null) => void;
		/** Classement en ligne (B-27), absent si le build n'a pas de service. */
		leaderboard?:
			| {
					readonly client: LeaderboardClient;
					readonly pseudonym: string;
					readonly initialAmbition?: string;
					readonly challenge: string | null;
					readonly onClearChallenge: () => void;
			  }
			| undefined;
		homeTab?: HomeTab;
		onHomeTab?: (tab: HomeTab) => void;
		/** Lien de défi illisible ou d'une autre version (B-27). */
		challengeError?: string | null;
	}

	let {
		session,
		onNewCareer,
		onImport,
		firstStepsHidden = false,
		onShowFirstSteps,
		logbook = [],
		onRemoveLogbook,
		leaderboard,
		homeTab = 'logbook',
		onHomeTab,
		challengeError = null
	}: Props = $props();
	const options = $derived(session.controller.creationOptions());
	const home = $derived(session.snapshot.home);
	let fileInput: HTMLInputElement | undefined = $state();

	function exportRefused(): void {
		const exported = session.controller.exportRefused();
		if (exported) downloadExport(exported);
	}

	async function readFile(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (file) onImport(await file.text());
	}
	/** Éventail décoratif (maquette) : cinq cartes d'agenda, une par grand thème. */
	const FAN = [
		{ label: 'Faire le marché du dimanche', icon: 'shopping-basket', theme: 'field', time: 15 },
		{ label: 'Réunion publique et meeting', icon: 'mic-vocal', theme: 'media', time: 30 },
		{ label: 'Siéger au conseil municipal', icon: null, theme: 'mandate', time: 20 },
		{ label: 'Golf avec un banquier', icon: 'hand-coins', theme: 'network', time: 15 },
		{ label: 'Dîner en famille', icon: 'chef-hat', theme: 'personal', time: 10 }
	] as const;
</script>

<GameShell hero>
	<div class="mx-auto flex max-w-[1248px] flex-col gap-7 px-6 pt-10 pb-8 xl:px-24">
		<SaveBanner {session} />

		<section
			class="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]"
			aria-labelledby="accueil-titre"
		>
			<div class="flex flex-col gap-4">
				<h2 id="accueil-titre" class="rc-label text-muted">Votre carrière politique</h2>
				<p
					class="font-display text-5xl leading-[0.98] font-bold text-ink xl:text-[64px]"
					aria-hidden="true"
				>
					La République,<br />c’est moi !
				</p>
				<p class="max-w-[52ch] text-[15px] leading-relaxed text-muted italic">
					Vous avez 30 ans, quelques années d’économies et beaucoup d’ambition. Premier trimestre
					2000 : un trimestre à la fois, le temps n’avance que lorsque vous le décidez, jusqu’à la
					retraite ou la chute.
				</p>

				{#if home.unreadable}
					<div role="alert" class="rounded-lg border border-danger bg-surface p-4 text-sm">
						<p class="font-semibold text-danger">{home.unreadable.message}</p>
						<p class="mt-1">
							Elle est conservée telle quelle : vous pouvez l’exporter pour la garder. Elle ne sera
							remplacée que si vous commencez une nouvelle carrière ou importez une sauvegarde,
							après confirmation.
						</p>
						<button
							type="button"
							class="rc-btn rc-btn--secondary rc-btn--sm mt-3"
							onclick={exportRefused}
						>
							<Download class="size-4" aria-hidden="true" /> Exporter cette sauvegarde
						</button>
					</div>
				{/if}

				{#if !home.storageAvailable}
					<p class="rounded-lg border-l-4 border-warning bg-surface px-3 py-2 text-sm">
						Ce navigateur ne permet pas d’enregistrer la partie (navigation privée ou stockage
						bloqué). Vous pourrez jouer et exporter, mais pas reprendre plus tard.
					</p>
				{/if}

				<div class="flex flex-wrap items-center gap-4">
					{#if home.existing}
						<div
							class="flex items-center gap-4 rounded-xl border border-primary bg-surface py-2.5 pr-3 pl-4"
						>
							<div class="leading-[18px]">
								<b>
									Carrière en cours : {home.existing.dateLabel}{home.existing.ended
										? ' (terminée)'
										: ''}
								</b><br />
								<span class="text-[13px] text-muted">
									Sauvegardée le {home.existing.savedAtLabel}
								</span>
							</div>
							<button
								type="button"
								class="rc-btn rc-btn--primary rc-btn--lg shrink-0"
								onclick={() => session.controller.resume()}
							>
								<Play class="size-4" aria-hidden="true" />
								{home.existing.ended ? 'Voir le bilan' : 'Reprendre la carrière'}
							</button>
						</div>
					{/if}
					<button
						type="button"
						class="rc-btn {home.existing ? 'rc-btn--secondary' : 'rc-btn--primary rc-btn--lg'}"
						onclick={onNewCareer}
					>
						{#if home.existing}<RotateCcw class="size-4" aria-hidden="true" />{:else}<Sparkles
								class="size-4"
								aria-hidden="true"
							/>{/if} Nouvelle carrière
					</button>
					<button type="button" class="rc-btn rc-btn--ghost" onclick={() => fileInput?.click()}>
						<Upload class="size-4" aria-hidden="true" /> Importer une sauvegarde
					</button>
					<input
						bind:this={fileInput}
						type="file"
						accept="application/json,.json"
						class="sr-only"
						tabindex="-1"
						aria-label="Fichier de sauvegarde à importer"
						data-testid="import-input"
						onchange={readFile}
					/>
				</div>
			</div>

			<!-- Éventail de cartes : décoratif, ignoré par le lecteur d'écran. -->
			<div class="relative hidden h-[330px] lg:block" aria-hidden="true">
				{#each FAN as card, index (card.label)}
					<div
						class="absolute top-6 left-1/2 origin-bottom"
						style:translate="{(index - 2) * 92 - 88}px {index === 2
							? -6
							: Math.abs(index - 2) * 14}px"
						style:rotate="{(index - 2) * 9}deg"
						style:z-index={index === 2 ? 5 : 4 - Math.abs(index - 2)}
					>
						<div class={index === 2 ? 'rounded-[14px] shadow-[var(--shadow-drawn)]' : ''}>
							<CardFace
								label={card.label}
								icon={card.icon}
								theme={card.theme}
								timeCost={card.time}
							/>
						</div>
					</div>
				{/each}
			</div>
		</section>

		{#if challengeError}
			<p class="rounded-lg border-l-4 border-warning bg-surface px-3 py-2 text-sm" role="alert">
				{challengeError}
			</p>
		{/if}

		{#if leaderboard && onHomeTab}
			<div class="rc-seg self-start" role="group" aria-label="Carnet ou classement">
				<button
					type="button"
					aria-pressed={homeTab === 'logbook'}
					onclick={() => onHomeTab('logbook')}
				>
					Carnet des carrières
				</button>
				<button
					type="button"
					aria-pressed={homeTab === 'leaderboard'}
					data-testid="home-leaderboard"
					onclick={() => onHomeTab('leaderboard')}
				>
					Classement
				</button>
			</div>
		{/if}
		{#if leaderboard && homeTab === 'leaderboard'}
			<LeaderboardPanel
				client={leaderboard.client}
				ambitions={options.ambitions.filter((entry) => session.controller.isRankable(entry.id))}
				origins={options.origins}
				engagements={options.engagements}
				pseudonym={leaderboard.pseudonym}
				{...leaderboard.initialAmbition ? { initialAmbition: leaderboard.initialAmbition } : {}}
				challenge={leaderboard.challenge}
				onClearChallenge={leaderboard.onClearChallenge}
			/>
		{:else if onRemoveLogbook}
			<LogbookCard entries={logbook} onRemove={onRemoveLogbook} />
		{/if}
	</div>

	{#snippet status()}
		<p class="min-w-0 flex-1">
			Beta {__APP_VERSION__} · sauvegardée dans ce navigateur ; une mise à jour de la beta peut empêcher
			de reprendre une partie en cours
		</p>
		{#if firstStepsHidden && onShowFirstSteps}
			<button type="button" class="rc-btn rc-btn--ghost rc-btn--sm" onclick={onShowFirstSteps}>
				Réactiver les premiers pas
			</button>
		{/if}
	{/snippet}
</GameShell>
