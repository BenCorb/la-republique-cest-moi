<script lang="ts">
	import BallotReport from './BallotReport.svelte';
	import { CalendarClock, LogOut, Megaphone, Vote } from '@lucide/svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';
	import PromisesCard from './PromisesCard.svelte';
	import MediaCard from './MediaCard.svelte';
	import ProcedureList from '../common/ProcedureList.svelte';
	import ProcedureButton from '../common/ProcedureButton.svelte';

	/**
	 * Carrière politique (P2-02), découpée en parties pour l'onglet Politique (D-02) :
	 * élections (calendrier, promesses, campagnes, résultats), mandats et cumul,
	 * parti, médias. Démissions, candidatures et motions sont des démarches (B-05).
	 */
	interface Props {
		session: GameSession;
		part: 'elections' | 'mandates' | 'party' | 'media';
	}

	let { session, part }: Props = $props();
	const career = $derived(session.snapshot.view?.career ?? null);
</script>

{#if career}
	<div class="grid gap-5 xl:grid-cols-2">
		{#if part === 'party' && career.partyCareer}
			{@const party = career.partyCareer}
			<section
				class="card flex flex-col gap-2"
				aria-labelledby="parti-title"
				data-testid="party-career"
			>
				<h2 id="parti-title" class="section-title">Votre parti</h2>
				<p class="text-sm">
					<span class="font-semibold">{party.rank}</span> du {party.party}, {party.since}
				</p>
				<p class="text-xs text-muted">{party.congress}</p>
				{#if party.bid}
					<p class="text-sm">{party.bid}</p>
				{/if}
				{#if party.appraisal}
					<p class="text-xs">
						<span class="font-semibold">{party.appraisal}</span>
						<span class="text-muted">
							— {party.factors
								.map((factor) => `${factor.favorable ? '+' : '−'} ${factor.label}`)
								.join(' · ')}
						</span>
					</p>
				{/if}
				{#if party.retry}
					<p class="text-xs text-warning">{party.retry}</p>
				{/if}
				<ProcedureList {session} groupId="party" title="Démarches au parti" />
				<p class="text-xs text-muted">
					Candidature à la direction et ralliements s’ajoutent depuis l’agenda (thème Parti).
				</p>
			</section>
		{/if}
		{#if part === 'mandates'}
			<section class="card flex flex-col gap-3 xl:col-span-2" aria-labelledby="mandats-title">
				<h2 id="mandats-title" class="sr-only">Mandats</h2>
				<p class="text-sm" data-testid="main-function">
					Fonction principale : <span class="font-semibold">{career.mainFunction}</span>
				</p>
				{#if career.mandates.length === 0}
					<p class="text-sm text-muted">
						Aucun mandat pour l’instant. Les sièges se libèrent parfois en cours de route ; les
						candidatures aux élections viendront ensuite.
					</p>
				{:else}
					<p class="text-xs text-muted">
						Vos mandats réservent {career.reservedTime} points de temps par trimestre.
					</p>
					<ul class="flex flex-col gap-3">
						{#each career.mandates as mandate (mandate.instanceId)}
							<li
								class="rounded border border-line p-3 {mandate.within ? 'ml-6 border-dashed' : ''}"
								data-testid="mandate-{mandate.instanceId}"
							>
								<div class="flex items-start justify-between gap-3">
									<h3 class="font-serif text-base">{mandate.label}</h3>
									<span class="shrink-0 rounded bg-sidebar px-2 py-0.5 text-xs tabular-nums">
										{mandate.timePerTurn} pts / trimestre
									</span>
								</div>
								<p class="text-xs text-muted">Depuis le {mandate.since} · {mandate.ends}</p>
								{#if mandate.within}
									<p class="text-xs text-muted">
										Exercée au sein du mandat « {mandate.within} » : ne compte pas à part dans le cumul.
									</p>
								{/if}
								<ul class="mt-1 text-sm">
									{#each mandate.income as income (income)}
										<li>Chaque trimestre : {income}</li>
									{/each}
									{#if mandate.stressPerTurn > 0}
										<li>Stress + {mandate.stressPerTurn} par trimestre</li>
									{/if}
								</ul>
								{#if career.resignActionId}
									{#if career.resignActionId}
										{@const resign = {
											kind: 'action',
											id: career.resignActionId,
											target: mandate.instanceId
										} as const}
										<div class="mt-2 flex justify-end">
											<ProcedureButton
												label="Démissionner"
												icon={LogOut}
												ariaLabel="Démissionner : {mandate.label}"
												subject="démission, {mandate.label}"
												signed={mandate.resignPlanned}
												addable={mandate.resignable}
												reason={mandate.resignReason}
												note="Effet à la fin du trimestre."
												onsign={() => session.controller.addStep(resign)}
												oncancel={() => session.controller.cancelStep(resign)}
											/>
										</div>
									{/if}
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
				<ProcedureList {session} groupId="mandate" />
				<div class="text-xs text-muted">
					<p data-testid="cumul">
						Cumul : {career.cumulCount} mandat{career.cumulCount > 1 ? 's' : ''} sur {career.maxMandates}
						au plus.
					</p>
					{#if career.incompatibilities.length > 0}
						<p>Incompatibles : {career.incompatibilities.join(' ; ')}.</p>
					{/if}
					{#if career.prerequisites.length > 0}
						<p>Prérequis : {career.prerequisites.join(' ; ')}.</p>
					{/if}
				</div>
				{#if career.pastMandates.length > 0}
					<div>
						<h3 class="text-xs font-semibold text-muted uppercase">Mandats passés</h3>
						<ul class="mt-1 text-sm">
							{#each career.pastMandates as past, index (index)}
								<li>{past.label} — {past.period}</li>
							{/each}
						</ul>
					</div>
				{/if}
			</section>
		{/if}

		{#if part === 'media'}
			<div class="xl:col-span-2"><MediaCard {session} media={career.media} /></div>
		{/if}

		{#if part === 'elections'}
			<section class="card flex flex-col gap-3" aria-labelledby="calendrier-title">
				<h2 id="calendrier-title" class="section-title flex items-center gap-2">
					<CalendarClock class="size-4" aria-hidden="true" /> Calendrier électoral
				</h2>
				<ul class="flex flex-col gap-2">
					{#each career.calendar as ballot (ballot.ballotId)}
						<li class="rounded bg-sidebar px-3 py-2 text-sm" data-testid="ballot-{ballot.ballotId}">
							<div class="flex items-baseline justify-between gap-3">
								<span class="font-medium">
									{ballot.label}{ballot.early ? ' (anticipées)' : ''}
								</span>
								<span class="tabular-nums">{ballot.dateLabel}</span>
							</div>
							<p class="text-xs text-muted">
								{ballot.turnsLeft === 0
									? 'Scrutin à la fin de ce trimestre'
									: `Dans ${ballot.turnsLeft} trimestre${ballot.turnsLeft > 1 ? 's' : ''}`} ·
								{ballot.filing}{ballot.endsMandate ? ' · Votre mandat arrive à son terme' : ''}
							</p>
							<p class="text-xs">Enjeu : {ballot.stake}</p>
							{#if ballot.refund}
								<p class="text-xs text-muted">{ballot.refund}</p>
							{/if}
							{#if ballot.campaign}
								<div
									class="mt-2 rounded bg-surface p-2"
									data-testid="campaign-{ballot.campaign.campaignId}"
								>
									<p class="text-xs font-semibold">
										Candidature déposée · {ballot.campaign.investiture}
									</p>
									<p class="text-xs text-muted">
										{ballot.campaign.declared} · Préparation : {ballot.campaign.preparation}
									</p>
									<p class="text-xs" data-testid="opponent-{ballot.campaign.campaignId}">
										Adversaire : {ballot.campaign.opponent ?? 'connu au prochain trimestre'}
									</p>
									{#if ballot.campaign.poll}
										<p class="text-xs" data-testid="poll-{ballot.campaign.campaignId}">
											Sondage : entre {ballot.campaign.poll.min} % et {ballot.campaign.poll.max} % face
											à l’adversaire principal. Un sondage n’est pas un résultat.
										</p>
									{/if}
									{#if ballot.campaign.advance}
										<p class="text-xs" data-testid="advance-{ballot.campaign.campaignId}">
											{ballot.campaign.advance}
										</p>
									{/if}
									{#if ballot.campaign.loan}
										<p class="text-xs" data-testid="loan-{ballot.campaign.campaignId}">
											{ballot.campaign.loan}
										</p>
									{/if}
									{#if ballot.campaign.loanOffer}
										{@const offer = ballot.campaign.loanOffer}
										{@const borrow = {
											kind: 'action',
											id: offer.actionId,
											target: ballot.campaign.campaignId
										} as const}
										<div
											class="mt-1 flex flex-col gap-1"
											data-testid="loan-offer-{ballot.campaign.campaignId}"
										>
											<p class="text-xs text-muted">
												Emprunter à la banque le remboursement public attendu (frais de dossier et
												intérêts ; à défaut de remboursement, la dette vous suit) :
											</p>
											<div class="flex flex-wrap gap-x-3 gap-y-1">
												<ProcedureButton
													label="{offer.format} · {offer.label}"
													ariaLabel="{offer.label} ({ballot.label})"
													subject="{offer.label} ({ballot.label})"
													signed={offer.planned}
													addable={offer.addable}
													onsign={() => session.controller.addStep(borrow)}
													oncancel={() => session.controller.cancelStep(borrow)}
												/>
											</div>
											{#if offer.reason && !offer.planned}
												<p class="text-xs text-muted">{offer.reason}</p>
											{/if}
										</div>
									{/if}
									{#if ballot.campaign.advanceOffers.length > 0}
										<div
											class="mt-1 flex flex-col gap-1"
											data-testid="advance-offers-{ballot.campaign.campaignId}"
										>
											<p class="text-xs text-muted">
												Avancer des fonds personnels (une avance par campagne, rendue à partir d’un
												score honorable, perdue sinon) :
											</p>
											<div class="flex flex-wrap gap-x-3 gap-y-1">
												{#each ballot.campaign.advanceOffers as offer (offer.actionId)}
													{@const advance = {
														kind: 'action',
														id: offer.actionId,
														target: ballot.campaign.campaignId
													} as const}
													<ProcedureButton
														label="{offer.format} · {offer.label}"
														ariaLabel="{offer.label} ({ballot.label})"
														subject="{offer.label} ({ballot.label})"
														signed={offer.planned}
														addable={offer.addable}
														onsign={() => session.controller.addStep(advance)}
														oncancel={() => session.controller.cancelStep(advance)}
													/>
												{/each}
											</div>
											{#each ballot.campaign.advanceOffers.filter((offer) => offer.reason && !offer.planned) as offer (offer.actionId)}
												<p class="text-xs text-muted">{offer.format} : {offer.reason}</p>
											{/each}
										</div>
									{/if}
								</div>
							{:else if career.declareActionId}
								{@const declare = {
									kind: 'action',
									id: career.declareActionId,
									target: ballot.ballotId
								} as const}
								<div class="mt-2 flex flex-wrap items-center justify-end gap-2">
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
									{#if ballot.investiture}
										{@const investiture = ballot.investiture}
										{@const request = {
											kind: 'action',
											id: investiture.actionId,
											target: ballot.ballotId
										} as const}
										<div class="flex w-full flex-col items-end gap-1" data-testid="investiture">
											<p class="text-xs">
												<span class="font-semibold">{investiture.appraisal}</span>
												<span class="text-muted">
													— {investiture.factors
														.map((factor) => `${factor.favorable ? '+' : '−'} ${factor.label}`)
														.join(' · ')}
												</span>
											</p>
											{#if investiture.status}
												<p class="text-xs text-muted">{investiture.status}</p>
											{:else}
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
									{/if}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
				<p class="text-xs text-muted">
					Se déclarer tôt laisse le temps de préparer la campagne, mais expose plus longtemps aux
					coups durs ; se déclarer tard limite la préparation. Porte-à-porte et meetings de campagne
					s’ajoutent depuis l’agenda.
				</p>
				{#if career.pastCampaigns.length > 0}
					<h3 class="section-title mt-2">Vos campagnes</h3>
					<ul class="flex flex-col gap-1 text-sm">
						{#each career.pastCampaigns as campaign (campaign.campaignId)}
							<li>
								<span class="font-medium">{campaign.label}, {campaign.dateLabel}</span> — {campaign.outcome}
								{#if campaign.advance}
									<span class="text-xs text-muted"> · {campaign.advance}</span>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
				<h3 class="section-title mt-2 flex items-center gap-2">
					<Vote class="size-4" aria-hidden="true" /> Derniers résultats
				</h3>
				{#if career.results.length === 0}
					<p class="text-sm text-muted">Aucun scrutin depuis le début de votre carrière.</p>
				{:else}
					<ul class="flex flex-col gap-2 text-sm">
						{#each career.results as result (result.ballotId)}
							<li>
								<span class="font-medium">
									{result.label}{result.early ? ' (anticipées)' : ''}, {result.dateLabel}
								</span>
								— en tête : {result.winner}
								<span class="block text-xs text-muted">{result.shares}</span>
								{#if result.report}
									<details class="mt-1">
										<summary class="cursor-pointer text-xs text-primary">
											Procès-verbal — {result.report.title}
										</summary>
										<div class="mt-1"><BallotReport report={result.report} /></div>
									</details>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<PromisesCard {session} promises={career.promises} mode="pledges" />
		{/if}
	</div>
{/if}
