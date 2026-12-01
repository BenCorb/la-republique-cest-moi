/**
 * Fiche de candidature (« ticket ») : rang sur la liste, parti, investiture ou
 * dissidence, d'un coup d'œil. Montrée dans la note de cabinet, la décision qui
 * tranche une place et son résultat (fiche elections-et-mandats).
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Point d’entrée : `../view-model.ts`.
 */
import type { Content } from '../../content/types.ts';
import type {
	Campaign,
	GameState,
	HistoryEntry,
	InvestitureRequest,
	PoliticalChange
} from '../../engine/index.ts';
import {
	effectiveSystem,
	formatTurn,
	listHeadIssue,
	listSystem,
	partyListOffer,
	pendingPlacement,
	refusedInvestiture,
	seatsFor
} from '../../engine/index.ts';
import type { ChipSense } from './shared.ts';
import { electionName } from './shared.ts';

/** Situation de la candidature, en un mot (tampon de la fiche). */
export type TicketStatus =
	'invested' | 'dissident' | 'independent' | 'guest' | 'pending' | 'refused' | 'renounced';

export interface CandidacyTicketView {
	readonly key: string;
	/** Scrutin localisé (« Élections municipales (Lyon) »). */
	readonly election: string;
	/** Date du scrutin (« T1 2008 »). */
	readonly dateLabel: string;
	/** Rang en gros : « Tête », « 7e » ; `null` sans place (scrutin uninominal, refus). */
	readonly rankLabel: string | null;
	/** Sous le rang : « de liste », « sur 33 sièges », « sans place ». */
	readonly rankCaption: string;
	/** Sigle du parti de la liste, `null` sans étiquette. */
	readonly partyLabel: string | null;
	readonly partyName: string | null;
	/** Couleur d'identité du parti (même règle que `party-color.ts`). */
	readonly partyColor: string;
	readonly status: TicketStatus;
	/** Mot du tampon (« Investi », « Dissident »…). */
	readonly statusLabel: string;
	readonly tone: ChipSense;
	/** Une phrase : ce que cela veut dire, ce qui reste à faire. */
	readonly text: string;
}

/** Couleur d'un parti : rang au catalogue, palette `--color-series-1…8` (voir `party-color.ts`). */
function seriesColor(partyId: string | null, content: Content): string {
	const index = partyId === null ? -1 : content.partyIds.indexOf(partyId);
	return index >= 0 && index < 8 ? `var(--color-series-${index + 1})` : 'var(--color-muted)';
}

const STATUS_LABELS: Readonly<Record<TicketStatus, string>> = {
	invested: '{Investi|Investie}',
	dissident: '{Dissident|Dissidente}',
	independent: 'Sans étiquette',
	guest: 'Sans carte',
	pending: 'À trancher',
	refused: '{Non investi|Non investie}',
	renounced: '{Retiré|Retirée}'
};

const STATUS_TONES: Readonly<Record<TicketStatus, ChipSense>> = {
	invested: 'gain',
	dissident: 'cost',
	independent: 'neutral',
	guest: 'neutral',
	pending: 'risk',
	refused: 'cost',
	renounced: 'neutral'
};

function ticket(
	key: string,
	ballotId: string,
	electionId: string,
	partyId: string | null,
	status: TicketStatus,
	rank: number | null,
	text: string,
	state: GameState,
	content: Content
): CandidacyTicketView {
	const definition = content.elections[electionId];
	const ballot = state.ballots.find((entry) => entry.ballotId === ballotId);
	const list =
		definition !== undefined &&
		listSystem(effectiveSystem(definition, state.player.territory, content));
	const seats = definition ? seatsFor(definition, state.player.territory, content) : 0;
	const party = partyId ? content.parties[partyId] : undefined;
	return {
		key,
		election: electionName(electionId, state, content),
		dateLabel: ballot ? formatTurn(ballot.turn) : '—',
		rankLabel: rank === null || !list ? null : rank === 1 ? 'Tête' : `${rank}e`,
		rankCaption:
			rank === null || !list
				? status === 'refused' || status === 'renounced'
					? 'sans place'
					: '{candidat|candidate}'
				: rank === 1
					? 'de liste'
					: `sur ${seats} sièges`,
		partyLabel: party?.acronym ?? null,
		partyName: party?.name ?? null,
		partyColor: seriesColor(partyId, content),
		status,
		statusLabel: STATUS_LABELS[status],
		tone: STATUS_TONES[status],
		text
	};
}

/** Fiche d'une candidature en cours ou jugée, telle qu'elle est aujourd'hui. */
export function campaignTicket(
	campaign: Campaign,
	state: GameState,
	content: Content
): CandidacyTicketView {
	const party = campaign.partyId ? content.parties[campaign.partyId] : undefined;
	const partyName = party?.name ?? 'parti';
	const definition = content.elections[campaign.electionId];
	const list =
		definition !== undefined &&
		listSystem(effectiveSystem(definition, state.player.territory, content));
	const ballot = state.ballots.find((entry) => entry.ballotId === campaign.ballotId);
	const negotiable =
		campaign.status === 'running' &&
		campaign.role === 'colistier' &&
		campaign.listRank > 2 &&
		ballot !== undefined &&
		ballot.filingClosesTurn >= state.turn;
	let status: TicketStatus;
	let text: string;
	if (campaign.placementPending) {
		const issue = listHeadIssue(campaign.electionId, state.player, content);
		status = 'pending';
		text =
			issue === null
				? `Le ${partyName} vous laisserait conduire la liste : tête de liste ou ${campaign.listRank}e place, à vous de trancher.`
				: `Tête de liste hors de portée : ${issue.charAt(0).toLowerCase()}${issue.slice(1, -1).replace(' ; ', ', ')}. ${campaign.listRank}e place à confirmer.`;
	} else if (campaign.role === 'colistier') {
		status = campaign.invested ? 'invested' : 'guest';
		text = campaign.invested
			? `${campaign.listRank}e sur la liste du ${partyName}, avec les moyens du parti.`
			: campaign.partyId === null
				? `{Accueilli|Accueillie} en ${campaign.listRank}e place sur la liste divers sans étiquette d’un notable local.`
				: `{Accueilli|Accueillie} en ${campaign.listRank}e place sur la liste du ${partyName}, sans en avoir la carte.`;
		if (negotiable)
			text += ` Place renégociable jusqu’au dépôt de la liste (${formatTurn(ballot.filingClosesTurn)}).`;
	} else if (campaign.partyId === null) {
		status = 'independent';
		text = list
			? 'Vous conduisez une liste sans étiquette : ni l’appui ni les moyens d’un parti.'
			: 'Candidature sans étiquette : ni l’appui ni les moyens d’un parti.';
	} else if (campaign.invested) {
		status = 'invested';
		text = list
			? `Vous conduisez la liste du ${partyName}, avec son investiture.`
			: `Candidature sous l’étiquette du ${partyName}, avec son investiture.`;
	} else {
		status = 'dissident';
		text = list
			? `Liste dissidente : sans l’étiquette ni les moyens du ${partyName}.`
			: `Candidature dissidente : sans l’étiquette ni les moyens du ${partyName}.`;
	}
	return ticket(
		`campaign:${campaign.campaignId}`,
		campaign.ballotId,
		campaign.electionId,
		campaign.partyId,
		status,
		campaign.role === 'colistier' || list ? campaign.listRank : null,
		text,
		state,
		content
	);
}

/** Fiche d'une demande au parti restée sans candidature (refusée ou abandonnée). */
function requestTicket(
	request: InvestitureRequest,
	state: GameState,
	content: Content
): CandidacyTicketView | null {
	const partyName = content.parties[request.partyId]?.name ?? 'parti';
	if (request.status === 'refused') {
		const reasons = request.reasons.length > 0 ? ` Motifs : ${request.reasons.join(', ')}.` : '';
		return ticket(
			`request:${request.requestId}`,
			request.ballotId,
			request.electionId,
			request.partyId,
			'refused',
			null,
			`Le ${partyName} ne vous confie pas sa candidature.${reasons} À vous de choisir : liste du parti, dissidence ou retrait.`,
			state,
			content
		);
	}
	if (request.status === 'renounced') {
		return ticket(
			`request:${request.requestId}`,
			request.ballotId,
			request.electionId,
			request.partyId,
			'renounced',
			null,
			`Vous vous effacez derrière le candidat du ${partyName}. L’appareil note la discipline.`,
			state,
			content
		);
	}
	return null;
}

/**
 * Fiches des candidatures touchées par ces changements (déclaration, place
 * renégociée ou tranchée, investiture accordée, refusée ou abandonnée), une
 * par candidature ou par demande, dans l'ordre d'apparition.
 */
export function ticketsOf(
	changes: readonly PoliticalChange[],
	state: GameState,
	content: Content
): CandidacyTicketView[] {
	const tickets = new Map<string, CandidacyTicketView>();
	for (const change of changes) {
		if (
			change.kind === 'candidacy' ||
			change.kind === 'listRank' ||
			change.kind === 'listPlacement'
		) {
			const campaign = state.campaigns.find((entry) => entry.campaignId === change.campaignId);
			if (campaign)
				tickets.set(`campaign:${campaign.campaignId}`, campaignTicket(campaign, state, content));
		} else if (change.kind === 'investiture') {
			const request = state.investitures.find((entry) => entry.requestId === change.requestId);
			// Accordée ou rattachée : la candidature créée porte sa propre fiche.
			const shown = request ? requestTicket(request, state, content) : null;
			if (shown) tickets.set(shown.key, shown);
		}
	}
	return [...tickets.values()];
}

/** Fiches du trimestre écoulé : démarches du plan, puis décisions du parti à la frontière. */
export function quarterTickets(
	entry: HistoryEntry,
	state: GameState,
	content: Content
): CandidacyTicketView[] {
	return ticketsOf(
		[...entry.steps.flatMap((step) => step.politics), ...(entry.deadlines?.mandates ?? [])],
		state,
		content
	);
}

/** Place en jeu dans la décision en cours : rang proposé et tête de liste, ouverte ou non. */
export interface PlacementOfferView {
	readonly ticket: CandidacyTicketView;
	readonly partyLabel: string;
	/** Rang proposé sur la liste du parti, `null` sans liste à ce scrutin. */
	readonly rank: number | null;
	readonly headOpen: boolean;
	/** Pourquoi la tête de liste est fermée, sinon `null`. */
	readonly headReason: string | null;
}

/**
 * Offre de la décision en attente : après un refus du parti, la place qu'il
 * propose sur sa liste ; après une place demandée, le rang obtenu et la tête
 * de liste si l'appareil suit.
 */
export function placementOffer(
	eventId: string,
	state: GameState,
	content: Content
): PlacementOfferView | null {
	const rules = content.balance.campaigns.investiture;
	if (eventId === rules.listPlaceEvent) {
		const campaign = pendingPlacement(state);
		if (!campaign) return null;
		const issue = listHeadIssue(campaign.electionId, state.player, content);
		return {
			ticket: campaignTicket(campaign, state, content),
			partyLabel: content.parties[campaign.partyId ?? '']?.acronym ?? '',
			rank: campaign.listRank,
			headOpen: issue === null,
			headReason: issue
		};
	}
	if (eventId === rules.refusedEvent) {
		const request = refusedInvestiture(state);
		const ballot = request
			? state.ballots.find((entry) => entry.ballotId === request.ballotId)
			: undefined;
		if (!request || !ballot) return null;
		const rank = partyListOffer(
			ballot,
			request.partyId,
			state.player,
			state.resources.influence,
			state.world,
			content
		);
		const partyName = content.parties[request.partyId]?.name ?? 'parti';
		return {
			ticket: ticket(
				`offer:${request.requestId}`,
				request.ballotId,
				request.electionId,
				request.partyId,
				'refused',
				rank,
				rank === null
					? `Le ${partyName} présente un autre candidat. Scrutin à un seul candidat par parti : se ranger ou partir en dissidence.`
					: `Le ${partyName} confie la tête de liste à un autre, mais vous garde une place : ${rank}e, si vous vous rattachez à sa liste.`,
				state,
				content
			),
			partyLabel: content.parties[request.partyId]?.acronym ?? '',
			rank,
			headOpen: false,
			headReason: request.reasons.join(', ') || null
		};
	}
	return null;
}
