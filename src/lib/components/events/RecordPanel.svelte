<script lang="ts">
	import { Check, Link, Send, Trophy } from '@lucide/svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import type { LeaderboardClient } from '#lib/game/app/leaderboard-client.ts';
	import type { PublishableRecord } from '#lib/game/app/controller.ts';
	import type { RecordSubmission, SubmissionStatus } from '#lib/game/leaderboard/index.ts';

	/**
	 * Record du bilan (B-27) : objectif atteint en N trimestres, publié au classement
	 * en ligne sous un pseudonyme, ou envoyé à un ami comme défi (même graine, même
	 * profil). Le service rejoue la partie avant de la classer ; s'il est injoignable,
	 * rien d'autre ne change.
	 */
	interface Props {
		record: PublishableRecord;
		client: LeaderboardClient;
		/** Prépare l'envoi (pseudonyme contrôlé), ou rend le motif du refus. */
		prepare: (
			pseudonym: string
		) => { ok: true; submission: RecordSubmission } | { ok: false; message: string };
		/** Lien de défi à partager. */
		link: (code: string) => string;
		copy: (text: string) => Promise<boolean>;
		pseudonym: string;
		onPseudonym: (pseudonym: string) => void;
		/** Ouvre le classement de cet objectif (accueil). */
		onShowLeaderboard: (ambitionId: string) => void;
	}

	let { record, client, prepare, link, copy, pseudonym, onPseudonym, onShowLeaderboard }: Props =
		$props();

	let dialog: HTMLDialogElement | undefined = $state();
	// Pseudonyme repris du dernier envoi de ce navigateur, modifiable.
	let name = $state((() => pseudonym)());
	type Phase =
		| { kind: 'idle' }
		| { kind: 'sending'; detail: string }
		| { kind: 'done'; status: Extract<SubmissionStatus, { status: 'accepted' }> }
		| { kind: 'error'; message: string };
	let phase = $state<Phase>({ kind: 'idle' });
	let copied = $state(false);

	const POLL_MS = 1500;
	const POLL_LIMIT = 120;

	async function publish(): Promise<void> {
		const prepared = prepare(name);
		if (!prepared.ok) {
			phase = { kind: 'error', message: prepared.message };
			return;
		}
		onPseudonym(prepared.submission.pseudonym);
		phase = { kind: 'sending', detail: 'Envoi de la partie…' };
		const sent = await client.submit(prepared.submission);
		if (!sent.ok) {
			phase = { kind: 'error', message: sent.message };
			return;
		}
		let status: SubmissionStatus = sent.value;
		for (let attempt = 0; attempt < POLL_LIMIT; attempt += 1) {
			if (status.status === 'accepted') {
				phase = { kind: 'done', status };
				return;
			}
			if (status.status === 'rejected') {
				phase = { kind: 'error', message: status.message };
				return;
			}
			phase = {
				kind: 'sending',
				detail:
					status.status === 'queued'
						? `En file d’attente (${status.position}${status.position === 1 ? 're' : 'e'} position)…`
						: 'Le service rejoue votre partie, trimestre par trimestre…'
			};
			await new Promise((resolve) => setTimeout(resolve, POLL_MS));
			const polled = await client.status(sent.value.id);
			if (!polled.ok) {
				phase = { kind: 'error', message: polled.message };
				return;
			}
			status = polled.value;
		}
		phase = { kind: 'error', message: 'Le service n’a pas répondu à temps : réessayez plus tard.' };
	}

	async function challenge(): Promise<void> {
		copied = await copy(link(record.challenge));
		if (copied) setTimeout(() => (copied = false), 2500);
	}

	function ordinal(rank: number): string {
		return rank === 1 ? '1er' : `${rank}e`;
	}
</script>

<section class="rc-record" aria-labelledby="record-titre" data-testid="record">
	<div class="flex min-w-0 flex-col gap-1">
		<h3 id="record-titre" class="rc-label text-muted">Record</h3>
		<p class="font-display text-2xl leading-tight font-bold">
			{record.ambition} en {record.quarters} trimestres
		</p>
		<p class="text-[13px] text-muted">
			Publiez-le au classement, ou défiez un ami sur la même partie : même graine, même profil, même
			objectif.
		</p>
	</div>
	<div class="flex flex-wrap items-center gap-2">
		{#if client.enabled}
			<button
				type="button"
				class="rc-btn rc-btn--primary"
				data-testid="publish-record"
				onclick={() => {
					phase = { kind: 'idle' };
					dialog?.showModal();
				}}
			>
				<Trophy class="size-4" aria-hidden="true" /> Publier mon record
			</button>
		{/if}
		<button
			type="button"
			class="rc-btn rc-btn--secondary"
			data-testid="challenge-friend"
			onclick={challenge}
		>
			{#if copied}
				<Check class="size-4" aria-hidden="true" /> Lien copié
			{:else}
				<Link class="size-4" aria-hidden="true" /> Défier un ami
			{/if}
		</button>
		<span class="sr-only" role="status">{copied ? 'Lien du défi copié.' : ''}</span>
	</div>
	<p class="w-full font-mono text-xs text-muted" data-testid="challenge-code">
		Code du défi : {record.challenge}
	</p>
</section>

<dialog
	bind:this={dialog}
	aria-labelledby="publish-title"
	data-testid="publish-dialog"
	class="m-auto w-[min(34rem,92vw)] rounded-xl border border-line bg-paper-note p-5 text-ink shadow-[var(--shadow-window)] backdrop:bg-[rgba(23,30,40,0.55)]"
>
	<h2 id="publish-title" class="font-display text-xl font-bold">Publier mon record</h2>
	{#if phase.kind === 'done'}
		<div class="mt-4 flex items-center gap-5" data-testid="publish-result">
			<Stamp label="Homologué" tone="institution" large land />
			<div class="flex flex-col gap-1">
				<p class="font-display text-3xl leading-none font-bold tabular-nums">
					{ordinal(phase.status.rank)}
					<span class="text-base font-semibold text-muted">sur {phase.status.total}</span>
				</p>
				<p class="text-sm">
					{record.ambition} en {phase.status.quarters} trimestres{phase.status.duplicate
						? ' (déjà publié)'
						: ''}.
				</p>
			</div>
		</div>
		<div class="mt-5 flex justify-end gap-2">
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => dialog?.close()}>
				Fermer
			</button>
			<button
				type="button"
				class="rc-btn rc-btn--primary"
				onclick={() => {
					dialog?.close();
					onShowLeaderboard(record.ambitionId);
				}}
			>
				<Trophy class="size-4" aria-hidden="true" /> Voir le classement
			</button>
		</div>
	{:else}
		<p class="mt-2 text-sm text-muted">
			Le classement reçoit votre pseudonyme, votre profil de départ et la liste de vos décisions
			jusqu’à l’objectif ; il rejoue la partie pour vérifier le score. Ni le nom du personnage, ni
			compte, ni adresse e-mail.
		</p>
		<label class="mt-4 flex flex-col gap-1 text-sm">
			<span class="font-semibold">Pseudonyme</span>
			<input
				class="h-10 rounded-lg border border-line-strong bg-surface px-3 text-sm"
				data-testid="pseudonym-input"
				maxlength={24}
				autocomplete="nickname"
				spellcheck="false"
				disabled={phase.kind === 'sending'}
				bind:value={name}
			/>
			<span class="text-xs text-muted">3 à 24 caractères, visible de tous.</span>
		</label>
		{#if phase.kind === 'sending'}
			<p class="mt-3 text-sm font-semibold" role="status" data-testid="publish-progress">
				{phase.detail}
			</p>
		{:else if phase.kind === 'error'}
			<p class="mt-3 text-sm font-semibold text-danger" role="alert" data-testid="publish-error">
				{phase.message}
			</p>
		{/if}
		<div class="mt-5 flex justify-end gap-2">
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => dialog?.close()}>
				Annuler
			</button>
			<button
				type="button"
				class="rc-btn rc-btn--primary"
				data-testid="publish-send"
				disabled={phase.kind === 'sending'}
				onclick={publish}
			>
				<Send class="size-4" aria-hidden="true" /> Publier
			</button>
		</div>
	{/if}
</dialog>
