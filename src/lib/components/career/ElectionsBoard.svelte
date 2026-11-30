<script lang="ts">
	import { ChevronRight, ClipboardCheck, Megaphone, Vote } from '@lucide/svelte';
	import ProcedureButton from '#lib/components/common/ProcedureButton.svelte';
	import Sheet from '#lib/components/common/Sheet.svelte';
	import Stamp from '#lib/components/common/Stamp.svelte';
	import Tip from '#lib/components/common/Tip.svelte';
	import InfoCard from '#lib/components/tabs/InfoCard.svelte';
	import Meter from '#lib/components/tabs/Meter.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import PromisesCard from './PromisesCard.svelte';

	/**
	 * Scrutins et campagnes en cartes (refonte de l'onglet Politique, B-21) : les
	 * campagnes déclarées d'abord, puis les scrutins à venir. Un clic ouvre la fiche
	 * du scrutin : candidature et investiture, ou campagne (préparation, sondage,
	 * financement, engagements). Aucun dépliant.
	 */
	interface Props {
		session: GameSession;
	}

	let { session }: Props = $props();
	const career = $derived(session.snapshot.view?.career ?? null);
	const ballots = $derived(
		career
			? [
					...career.calendar.filter((ballot) => ballot.campaign !== null),
					...career.calendar.filter((ballot) => ballot.campaign === null)
				]
			: []
	);
	let chosen = $state<string | null>(null);
	const ballot = $derived(ballots.find((entry) => entry.ballotId === chosen) ?? null);
	let sheet: { show: () => void; close: () => void } | undefined = $state();

	function open(id: string): void {
		chosen = id;
		sheet?.show();
	}

	const when = (turns: number): string => (turns === 0 ? 'Ce trimestre' : `Dans ${turns} trim.`);
	const inTurns = (turns: number): string =>
		turns === 0
			? 'scrutin à la fin de ce trimestre'
			: `dans ${turns} trimestre${turns > 1 ? 's' : ''}`;
	const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
	const short = (label: string): string => label.replace(/^Élections /u, '');
</script>

{#if career}
	{#if ballots.length === 0}
		<p class="rc-panel text-sm text-muted">Aucun scrutin annoncé.</p>
	{:else}
		<ul class="rc-hand" aria-label="Scrutins et campagnes">
			{#each ballots as entry (entry.ballotId)}
				{@const campaign = entry.campaign}
				<li>
					<InfoCard
						theme={campaign ? 'var(--color-cat-field)' : 'var(--color-cat-institution)'}
						icon={campaign ? ClipboardCheck : Vote}
						mark={when(entry.turnsLeft)}
						price={campaign?.poll ? `${campaign.poll.min}–${campaign.poll.max} %` : null}
						kicker="{short(entry.label)}{entry.early ? ' anticipées' : ''} · {entry.dateLabel}"
						title={capital(entry.stake)}
						testid={campaign
							? `campaign-summary-${campaign.campaignId}`
							: `ballot-card-${entry.ballotId}`}
					>
						{#if !campaign}
							{entry.filing.replace(/^Candidatures closes au /u, 'Dépôt avant le ')}
						{/if}
						{#snippet foot()}
							{#if campaign}
								<span class="text-xs text-muted tabular-nums">Prép. {campaign.preparation}</span>
							{/if}
							{#if !campaign && entry.candidacyPlanned}
								<Stamp label="Signé" tone="institution" />
							{/if}
							<button
								type="button"
								class="rc-btn rc-btn--secondary rc-btn--sm ml-auto"
								aria-label="{campaign
									? 'Gérer la campagne'
									: 'Voir la candidature'} : {entry.label} du {entry.dateLabel}"
								data-testid="open-ballot-{entry.ballotId}"
								onclick={() => open(entry.ballotId)}
							>
								{campaign ? 'Gérer' : entry.candidacyPlanned ? 'Voir' : 'Se présenter'}<ChevronRight
									class="size-3.5"
									aria-hidden="true"
								/>
							</button>
						{/snippet}
					</InfoCard>
				</li>
			{/each}
		</ul>
	{/if}

	<Sheet
		bind:this={sheet}
		theme={ballot?.campaign ? 'var(--color-cat-field)' : 'var(--color-cat-institution)'}
		icon={ballot?.campaign ? ClipboardCheck : Vote}
		mark={ballot ? when(ballot.turnsLeft) : null}
		kicker={ballot
			? `${ballot.label}${ballot.early ? ' (anticipées)' : ''} · ${ballot.dateLabel}`
			: null}
		title={ballot ? capital(ballot.stake) : ''}
		sub={ballot
			? `Scrutin ${inTurns(ballot.turnsLeft)} · ${ballot.filing}${ballot.endsMandate ? ' · votre mandat arrive à son terme' : ''}`
			: null}
		testid="ballot-sheet"
		onclose={() => (chosen = null)}
	>
		{#if ballot}
			{@const campaign = ballot.campaign}
			<div class="flex flex-col gap-4" data-testid="ballot-{ballot.ballotId}">
				{#if ballot.refund}<p class="text-sm text-muted">{ballot.refund}</p>{/if}

				{#if campaign}
					{@const announced = career.promises.pledges.filter(
						(pledge) => pledge.campaignId === campaign.campaignId && pledge.status === 'Annoncée'
					)}
					<section class="flex flex-col gap-3" aria-label="Campagne">
						<h4 class="rc-rubric !my-0">Campagne</h4>
						<p class="text-sm">
							{campaign.investiture} · {campaign.declared}
						</p>
						<div class="grid gap-4 sm:grid-cols-2">
							<div class="flex flex-col gap-1.5">
								<div class="flex items-baseline justify-between gap-2 text-sm">
									<Tip
										text="Porte-à-porte, réunions publiques et meetings la font monter (agenda)."
									>
										Préparation
									</Tip>
									<b class="tabular-nums">{campaign.preparation}</b>
								</div>
								<Meter
									label="Préparation"
									value={campaign.preparation}
									color="var(--color-res-preparation)"
									ticks={[25, 50, 75]}
								/>
							</div>
							<div class="flex flex-col gap-1.5" data-testid="poll-{campaign.campaignId}">
								{#if campaign.poll}
									<div class="flex items-baseline justify-between gap-2 text-sm">
										<Tip
											text="Fourchette face à l’adversaire principal : un sondage n’est pas un résultat."
										>
											Sondage
										</Tip>
										<b class="tabular-nums">{campaign.poll.min} à {campaign.poll.max} %</b>
									</div>
									<Meter
										label="Sondage"
										value={campaign.poll.min}
										upTo={campaign.poll.max}
										color="var(--color-cat-party)"
										ticks={[50]}
									/>
								{:else}
									<p class="text-sm text-muted">
										Le premier sondage paraît au trimestre suivant la déclaration.
									</p>
								{/if}
							</div>
						</div>
						<p class="text-sm" data-testid="opponent-{campaign.campaignId}">
							<span class="text-muted">Adversaire :</span>
							{campaign.opponent ?? 'connu au prochain trimestre'}
						</p>
					</section>

					<section class="flex flex-col gap-2" aria-label="Financement">
						<h4 class="rc-rubric !my-0">Financement</h4>
						{#if campaign.advance}
							<p class="text-sm" data-testid="advance-{campaign.campaignId}">{campaign.advance}</p>
						{/if}
						{#if campaign.loan}
							<p class="text-sm" data-testid="loan-{campaign.campaignId}">{campaign.loan}</p>
						{/if}
						{#if campaign.loanOffer}
							{@const offer = campaign.loanOffer}
							{@const borrow = {
								kind: 'action',
								id: offer.actionId,
								target: campaign.campaignId
							} as const}
							<div
								class="flex flex-wrap items-center gap-2"
								data-testid="loan-offer-{campaign.campaignId}"
							>
								<Tip
									text="Emprunter à la banque le remboursement public attendu : frais de dossier et intérêts ; à défaut de remboursement, la dette vous suit."
									class="text-sm"
								>
									Emprunt bancaire
								</Tip>
								<ProcedureButton
									label="{offer.format} · {offer.label}"
									ariaLabel="{offer.label} ({ballot.label})"
									subject="{offer.label} ({ballot.label})"
									signed={offer.planned}
									addable={offer.addable}
									reason={offer.planned ? null : offer.reason}
									onsign={() => session.controller.addStep(borrow)}
									oncancel={() => session.controller.cancelStep(borrow)}
								/>
							</div>
						{/if}
						{#if campaign.advanceOffers.length > 0}
							<div class="flex flex-col gap-1.5" data-testid="advance-offers-{campaign.campaignId}">
								<Tip
									text="Une avance par campagne, rendue à partir d’un score honorable, perdue sinon."
									class="self-start text-sm"
								>
									Avancer des fonds personnels
								</Tip>
								<div class="flex flex-wrap gap-2">
									{#each campaign.advanceOffers as offer (offer.actionId)}
										{@const advance = {
											kind: 'action',
											id: offer.actionId,
											target: campaign.campaignId
										} as const}
										<ProcedureButton
											label="{offer.format} · {offer.label}"
											ariaLabel="{offer.label} ({ballot.label})"
											subject="{offer.label} ({ballot.label})"
											signed={offer.planned}
											addable={offer.addable}
											reason={offer.planned ? null : offer.reason}
											onsign={() => session.controller.addStep(advance)}
											oncancel={() => session.controller.cancelStep(advance)}
										/>
									{/each}
								</div>
							</div>
						{/if}
						{#if !campaign.advance && !campaign.loan && !campaign.loanOffer && campaign.advanceOffers.length === 0}
							<p class="text-sm text-muted">Rien à financer pour l’instant.</p>
						{/if}
					</section>

					<section class="flex flex-col gap-2" aria-label="Engagements">
						{#if announced.length > 0}
							<h4 class="rc-rubric !my-0">Promesses annoncées</h4>
							<ul class="flex flex-col gap-1 text-sm" data-testid="announced-{campaign.campaignId}">
								{#each announced as pledge (pledge.pledgeId)}
									<li class="flex items-baseline gap-2">
										<span class="rc-label shrink-0 !text-[10px]">{pledge.theme}</span>
										<span>{pledge.label}</span>
									</li>
								{/each}
							</ul>
						{/if}
						<PromisesCard
							{session}
							promises={career.promises}
							mode="offers"
							campaignId={campaign.campaignId}
						/>
					</section>
				{:else}
					<section class="flex flex-col gap-3" aria-label="Candidature">
						<h4 class="rc-rubric !my-0">Candidature</h4>
						<p class="text-sm">
							Se déclarer tôt laisse le temps de préparer la campagne, mais expose plus longtemps
							aux coups durs ; se déclarer tard limite la préparation.
						</p>
						{#if career.declareActionId}
							{@const declare = {
								kind: 'action',
								id: career.declareActionId,
								target: ballot.ballotId
							} as const}
							<div class="flex flex-wrap items-center gap-2">
								<ProcedureButton
									label="Se présenter"
									icon={Megaphone}
									ariaLabel="Se présenter : {ballot.label} du {ballot.dateLabel}"
									subject="candidature, {ballot.label} du {ballot.dateLabel}"
									signed={ballot.candidacyPlanned}
									addable={ballot.candidacyAddable}
									reason={ballot.candidacyReason}
									onsign={() => session.controller.addStep(declare)}
									oncancel={() => session.controller.cancelStep(declare)}
								/>
							</div>
						{/if}
						{#if ballot.investiture}
							{@const investiture = ballot.investiture}
							{@const request = {
								kind: 'action',
								id: investiture.actionId,
								target: ballot.ballotId
							} as const}
							<div class="flex flex-col gap-1.5" data-testid="investiture">
								<h4 class="rc-rubric !my-0">Investiture</h4>
								<p class="text-sm">
									<span class="font-semibold">{investiture.appraisal}</span>
								</p>
								<ul class="flex flex-wrap gap-1.5">
									{#each investiture.factors as factor (factor.label)}
										<li
											class="rounded-full border px-2 py-0.5 text-xs font-semibold {factor.favorable
												? 'border-gain-line bg-gain-soft text-positive'
												: 'border-cost-line bg-cost-soft text-danger'}"
										>
											{factor.favorable ? '+' : '−'}
											{factor.label}
										</li>
									{/each}
								</ul>
								{#if investiture.status}
									<p class="text-sm text-muted">{investiture.status}</p>
								{:else}
									<div>
										<ProcedureButton
											label="Demander l’investiture"
											ariaLabel="Demander l’investiture : {ballot.label} du {ballot.dateLabel}"
											subject="investiture, {ballot.label} du {ballot.dateLabel}"
											signed={investiture.planned}
											addable={investiture.addable}
											reason={investiture.reason}
											onsign={() => session.controller.addStep(request)}
											oncancel={() => session.controller.cancelStep(request)}
										/>
									</div>
								{/if}
							</div>
						{/if}
						{#if ballot.listPlace}
							{@const place = ballot.listPlace}
							{@const join = {
								kind: 'action',
								id: place.actionId,
								target: ballot.ballotId
							} as const}
							<div>
								<ProcedureButton
									label="Demander une place sur une liste"
									ariaLabel="Demander une place sur une liste : {ballot.label} du {ballot.dateLabel}"
									subject="place sur une liste, {ballot.label} du {ballot.dateLabel}"
									signed={place.planned}
									addable={place.addable}
									reason={place.reason}
									onsign={() => session.controller.addStep(join)}
									oncancel={() => session.controller.cancelStep(join)}
								/>
							</div>
						{/if}
					</section>
				{/if}
			</div>
		{/if}
		{#snippet foot()}
			<p class="mr-auto text-xs text-muted">
				Porte-à-porte et meetings de campagne s’ajoutent depuis l’agenda.
			</p>
			<button type="button" class="rc-btn rc-btn--secondary" onclick={() => sheet?.close()}>
				Fermer
			</button>
		{/snippet}
	</Sheet>
{/if}
