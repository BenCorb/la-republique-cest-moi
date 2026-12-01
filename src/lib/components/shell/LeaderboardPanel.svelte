<script lang="ts">
	import { RefreshCw, Trophy } from '@lucide/svelte';
	import { agree } from '#lib/game/app/view-model.ts';
	import type { Leaderboard, LeaderboardClient } from '#lib/game/app/leaderboard-client.ts';
	import { minorVersion, pseudonymMatches } from '#lib/game/leaderboard/index.ts';

	/**
	 * Classement en ligne (B-27) : trimestres pour atteindre l'objectif de carrière,
	 * meilleur record de chaque pseudonyme, pour la version mineure jouée. Filtres :
	 * objectif, origine, terrain, ou un défi précis. Chargé à l'ouverture de
	 * l'onglet ; injoignable, il le dit sans gêner le reste de l'accueil.
	 */
	interface Option {
		readonly id: string;
		readonly label: string;
	}
	interface Props {
		client: LeaderboardClient;
		ambitions: readonly Option[];
		origins: readonly Option[];
		engagements: readonly Option[];
		/** Pseudonyme de ce navigateur, surligné. */
		pseudonym: string;
		/** Objectif affiché à l'ouverture (après une publication). */
		initialAmbition?: string;
		/** Mini-classement d'un défi (code). */
		challenge?: string | null;
		onClearChallenge?: () => void;
	}

	let {
		client,
		ambitions,
		origins,
		engagements,
		pseudonym,
		initialAmbition,
		challenge = null,
		onClearChallenge
	}: Props = $props();

	let ambition = $state((() => initialAmbition ?? ambitions[0]?.id ?? '')());
	let origin = $state('');
	let engagement = $state('');
	let board = $state<Leaderboard | null>(null);
	let error = $state<string | null>(null);
	let loading = $state(false);
	let request = 0;

	const label = (options: readonly Option[], id: string): string =>
		agree(options.find((option) => option.id === id)?.label ?? id, 'male');

	async function load(): Promise<void> {
		const current = (request += 1);
		loading = true;
		const reply = await client.leaderboard({
			version: minorVersion(__APP_VERSION__),
			...(challenge ? { challenge } : { ambition }),
			...(origin && !challenge ? { origin } : {}),
			...(engagement && !challenge ? { engagement } : {})
		});
		if (current !== request) return;
		loading = false;
		board = reply.ok ? reply.value : null;
		error = reply.ok ? null : reply.message;
	}

	$effect(() => {
		// Relu à chaque changement de filtre.
		void [ambition, origin, engagement, challenge];
		void load();
	});
</script>

<section class="flex flex-col gap-3" aria-labelledby="classement-titre" data-testid="leaderboard">
	<div class="rc-section !mb-0 items-center">
		<h2 id="classement-titre" class="rc-section__title flex items-center gap-2">
			<Trophy class="size-5 text-muted" aria-hidden="true" /> Classement
		</h2>
		<span class="rc-section__meta">
			version {minorVersion(__APP_VERSION__)} · trimestres pour atteindre l’objectif
		</span>
		<button
			type="button"
			class="rc-btn rc-btn--ghost rc-btn--sm ml-auto"
			disabled={loading}
			onclick={() => void load()}
		>
			<RefreshCw class="size-4" aria-hidden="true" /> Actualiser
		</button>
	</div>

	{#if challenge}
		<p class="flex flex-wrap items-center gap-3 text-sm">
			<span>Défi <b class="font-mono">{challenge}</b> : tous ceux qui ont joué cette partie.</span>
			{#if onClearChallenge}
				<button type="button" class="rc-btn rc-btn--ghost rc-btn--sm" onclick={onClearChallenge}>
					Tout le classement
				</button>
			{/if}
		</p>
	{:else}
		<div class="flex flex-wrap items-end gap-3 text-[13px]">
			<label class="flex flex-col gap-1">
				<span class="font-semibold">Objectif</span>
				<select
					class="h-10 rounded-full border border-line-strong bg-surface px-4 text-sm font-semibold"
					data-testid="leaderboard-ambition"
					bind:value={ambition}
				>
					{#each ambitions as option (option.id)}
						<option value={option.id}>{agree(option.label, 'male')}</option>
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1">
				<span class="font-semibold">Origine</span>
				<select
					class="h-10 rounded-full border border-line-strong bg-surface px-4 text-sm"
					bind:value={origin}
				>
					<option value="">Toutes</option>
					{#each origins as option (option.id)}
						<option value={option.id}>{option.label}</option>
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1">
				<span class="font-semibold">Terrain</span>
				<select
					class="h-10 rounded-full border border-line-strong bg-surface px-4 text-sm"
					bind:value={engagement}
				>
					<option value="">Tous</option>
					{#each engagements as option (option.id)}
						<option value={option.id}>{option.label}</option>
					{/each}
				</select>
			</label>
		</div>
	{/if}

	{#if error}
		<p class="rounded-lg border-l-4 border-warning bg-surface px-3 py-2 text-sm" role="status">
			{error}
		</p>
	{:else if board && board.entries.length === 0}
		<p class="text-sm text-muted" role="status">
			Aucun record pour l’instant. Choisissez cet objectif à la création, atteignez-le, puis publiez
			votre record depuis le bilan.
		</p>
	{:else if board}
		<table class="rc-table rc-board" data-testid="leaderboard-table">
			<thead>
				<tr>
					<th scope="col" class="text-right">Rang</th>
					<th scope="col">Pseudonyme</th>
					<th scope="col" class="text-right">Trimestres</th>
					<th scope="col" class="hidden md:table-cell">Origine</th>
					<th scope="col" class="hidden md:table-cell">Terrain</th>
					{#if challenge}<th scope="col">Objectif</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each board.entries as entry (entry.pseudonym)}
					<tr
						data-podium={entry.rank <= 3 ? '' : undefined}
						data-mine={pseudonymMatches(entry.pseudonym, pseudonym) ? '' : undefined}
					>
						<td class="rc-board__rank">{entry.rank}</td>
						<td class="font-semibold">{entry.pseudonym}</td>
						<td class="rc-board__score">{entry.quarters}</td>
						<td class="hidden text-muted md:table-cell">{label(origins, entry.origin)}</td>
						<td class="hidden text-muted md:table-cell">{label(engagements, entry.engagement)}</td>
						{#if challenge}<td>{label(ambitions, entry.ambition)}</td>{/if}
					</tr>
				{/each}
			</tbody>
		</table>
		{#if board.total > board.entries.length}
			<p class="text-xs text-muted">
				{board.entries.length} premiers sur {board.total} classés.
			</p>
		{/if}
	{:else}
		<p class="text-sm text-muted" role="status">Chargement du classement…</p>
	{/if}
</section>
