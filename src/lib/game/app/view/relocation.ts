/**
 * Déménagement (B-35) dans Ma commune : les villes proposées l'année des
 * municipales (couleur, maire sortant, poids de votre parti, ce que rapporte
 * la mairie), puis, une fois parti, l'ancienne ville et le dauphin à adouber.
 * Les chances du dauphin ne sont données qu'en mots.
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Point d’entrée : `../view-model.ts`.
 */
import type { Content } from '../../content/types.ts';
import { localShares } from '../../engine/commune.ts';
import {
	ageAt,
	dauphinChance,
	formatTurn,
	nextMunicipal,
	nextSizeId,
	partyShare,
	pendingMove,
	relocationIssue,
	relocationOffers,
	yearOf,
	type GameState,
	type PlanStep,
	type RelocationOffer
} from '../../engine/index.ts';
import { formatMoney } from '../format.ts';
import { addability } from './agenda.ts';
import { seriesColor } from './candidacy.ts';
import { fillParty } from './commune.ts';
import { amounts } from './shared.ts';

export interface RelocationPartyView {
	readonly label: string;
	readonly color: string;
}

/** Ville proposée : de quoi comparer d'un coup d'œil. */
export interface RelocationOfferView {
	readonly offerId: string;
	readonly name: string;
	/** « Grande ville », « Arrondissement de Paris », « Paris ». */
	readonly kind: string;
	/** Département et région. */
	readonly place: string;
	/** Couleur politique (« Bastion du PS »). */
	readonly colour: string;
	readonly mayor: {
		readonly name: string;
		readonly party: RelocationPartyView;
		readonly age: number;
		readonly standing: string;
	};
	/** Votre parti ici et au national, en % ; `null` sans parti. */
	readonly yourParty: {
		readonly label: string;
		readonly color: string;
		readonly local: number;
		readonly national: number;
	} | null;
	/** Avertissement sur la tête de liste (maire sortant de votre parti qui se représente). */
	readonly headNote: string | null;
	/** Ce que rapporte la mairie, en clair. */
	readonly perks: string;
	readonly planned: boolean;
	readonly addable: boolean;
	readonly reason: string | null;
}

export interface RelocationView {
	readonly actionId: string;
	readonly label: string;
	readonly description: string;
	readonly timeCost: number;
	readonly costs: readonly string[];
	/** `open` : villes proposées ; `later` : fenêtre à venir ; `moved` : parti, avant le scrutin. */
	readonly status: 'open' | 'later' | 'moved';
	readonly headline: string;
	readonly text: string;
	/** Prix du parachuté, en une phrase. */
	readonly price: string | null;
	readonly offers: readonly RelocationOfferView[];
	/** Dauphin dans l'ancienne ville, une fois parti. */
	readonly dauphin: {
		readonly actionId: string;
		readonly name: string;
		readonly party: RelocationPartyView;
		readonly town: string;
		readonly label: string;
		readonly description: string;
		readonly timeCost: number;
		readonly costs: readonly string[];
		readonly odds: string;
		readonly anointed: boolean;
		readonly outcome: string | null;
		readonly planned: boolean;
		readonly addable: boolean;
		readonly reason: string | null;
	} | null;
}

const MOVE_ACTION = 'commune.target_city';
const DAUPHIN_ACTION = 'commune.anoint_dauphin';

function partyOf(partyId: string | null, content: Content): RelocationPartyView {
	return {
		label: partyId ? (content.parties[partyId]?.acronym ?? partyId) : 'Sans étiquette',
		color: seriesColor(partyId, content)
	};
}

/** Chance d'élection en mots, comme pour les fusions de listes (jamais le pourcentage). */
function oddsLabel(percent: number): string {
	if (percent >= 70) return 'Bien parti pour l’emporter';
	if (percent >= 50) return 'Chances réelles';
	if (percent >= 30) return 'Match ouvert';
	return 'Mal parti';
}

/** Ce que rapporte la mairie de cette taille, comparé à une commune de départ. */
function perksOf(sizeId: string, content: Content): string {
	const size = content.territory.sizes.find((entry) => entry.id === sizeId);
	if (!size) return '';
	const parts = [
		size.payPercent > 100
			? `indemnités et budget × ${(size.payPercent / 100).toLocaleString('fr-FR')}`
			: '',
		size.mayorStaffCreditCents > 0
			? `cabinet de ${formatMoney(size.mayorStaffCreditCents)} par trimestre`
			: '',
		size.mayorStature > 0 ? `stature nationale + ${size.mayorStature}` : '',
		`${size.councilSeats} sièges au conseil`
	].filter(Boolean);
	const text = parts.join(', ');
	return `Maire : ${text}.`;
}

function offerView(
	offer: RelocationOffer,
	state: GameState,
	plan: readonly PlanStep[],
	content: Content
): RelocationOfferView {
	const size = content.territory.sizes.find(
		(entry) => entry.id === offer.territory.homeTown.sizeId
	);
	const region = content.regions[offer.territory.regionId];
	const department = region?.departments.find(
		(entry) => entry.code === offer.territory.departmentCode
	);
	const colour = content.territory.commune?.colours.find(
		(entry) => entry.id === offer.commune.colourId
	);
	const colourParty = offer.commune.colourPartyId
		? (content.parties[offer.commune.colourPartyId]?.acronym ?? '')
		: '';
	const partyId = state.player.partyId;
	const national = content.partyIds.map((id) => ({
		partyId: id,
		percent: partyShare(state.world, id)
	}));
	const local = localShares(national, offer.commune);
	const step: PlanStep = { kind: 'action', id: MOVE_ACTION, target: offer.offerId };
	const planned = plan.some(
		(entry) => entry.kind === 'action' && entry.id === MOVE_ACTION && entry.target === offer.offerId
	);
	const add = planned ? { addable: false, reason: null } : addability(state, plan, step, content);
	const runningMate =
		partyId !== null && offer.commune.mayorPartyId === partyId && !offer.commune.mayorStandsDown;
	return {
		offerId: offer.offerId,
		name: offer.territory.homeTown.name,
		kind: size?.label ?? offer.territory.homeTown.sizeId,
		place:
			offer.territory.departmentCode === content.territory.relocation?.paris.departmentCode
				? (region?.name ?? '')
				: `${department?.name ?? offer.territory.departmentCode}, ${region?.name ?? ''}`,
		colour: colour ? fillParty(colour.label, colourParty) : 'Commune disputée',
		mayor: {
			name: offer.mayor.name,
			party: partyOf(offer.mayor.partyId, content),
			age: ageAt(offer.mayor.birthTurn, state.turn),
			standing: offer.commune.mayorStandsDown ? 'Ne se représente pas' : 'Se représente'
		},
		yourParty: partyId
			? {
					...partyOf(partyId, content),
					local: local.find((share) => share.partyId === partyId)?.percent ?? 0,
					national: national.find((share) => share.partyId === partyId)?.percent ?? 0
				}
			: null,
		headNote: runningMate
			? 'Le maire, de votre parti, se représente : il garde la tête de liste.'
			: null,
		perks: perksOf(offer.territory.homeTown.sizeId, content),
		planned,
		addable: add.addable,
		reason: add.reason ?? null
	};
}

/**
 * Déménagement dans Ma commune, ou `null` quand il n'y a rien à dire (pas
 * maire, déjà au sommet, ou catalogue sans déménagement).
 */
export function buildRelocation(
	state: GameState,
	plan: readonly PlanStep[],
	content: Content
): RelocationView | null {
	const rules = content.territory.relocation;
	const action = content.actions[MOVE_ACTION];
	if (!rules || !action) return null;
	const base = {
		actionId: MOVE_ACTION,
		label: action.label,
		description: action.description,
		timeCost: action.timeCost,
		costs: amounts(action.costs, -1)
	};
	const price = `Prix du parachuté : la moitié de vos militants reste ici ; au premier scrutin là-bas, ni prime de sortant ni toute votre notoriété, et « il ne connaît pas la ville » (− ${rules.parachutePenalty} à votre liste).`;

	// Parti, avant le scrutin : l'ancienne ville et le dauphin.
	const move = pendingMove(state.player, state.turn);
	if (move) {
		const dauphinAction = content.actions[DAUPHIN_ACTION];
		const dauphin = state.characters[move.dauphinId];
		const step: PlanStep = { kind: 'action', id: DAUPHIN_ACTION };
		const planned = plan.some((entry) => entry.kind === 'action' && entry.id === DAUPHIN_ACTION);
		const add = planned ? { addable: false, reason: null } : addability(state, plan, step, content);
		return {
			...base,
			status: 'moved',
			headline: `Vous vivez désormais à ${move.to.homeTown.name}`,
			text: `Vous siégez encore à ${move.from.homeTown.name} jusqu’aux municipales du ${formatTurn(move.ballotTurn)} ; vos mandats y prendront fin. Perdre ici, ce serait n’avoir plus aucun mandat local.`,
			price: move.parachute ? price : null,
			offers: [],
			dauphin:
				dauphin && dauphinAction
					? {
							actionId: DAUPHIN_ACTION,
							name: dauphin.name,
							party: partyOf(dauphin.partyId, content),
							town: move.from.homeTown.name,
							label: dauphinAction.label,
							description: dauphinAction.description,
							timeCost: dauphinAction.timeCost,
							costs: amounts(dauphinAction.costs, -1),
							odds: oddsLabel(dauphinChance(move, state.player.popularity, content)),
							anointed: move.dauphinAnointed,
							outcome:
								move.dauphinOutcome === 'elected'
									? `Élu maire de ${move.from.homeTown.name}`
									: move.dauphinOutcome === 'beaten'
										? `Battu à ${move.from.homeTown.name}`
										: null,
							planned,
							addable: add.addable,
							reason: add.reason ?? null
						}
					: null
		};
	}

	const sizeId = state.player.territory.homeTown.sizeId;
	const next = nextSizeId(sizeId, content);
	const mayor = state.mandates.some(
		(mandate) => mandate.status === 'active' && mandate.mandateId === 'mandate.mayor'
	);
	if (next === null || !mayor) return null;
	const nextLabel =
		next === rules.paris.districtSize
			? 'un arrondissement de Paris'
			: next === rules.ladder[rules.ladder.length - 1]
				? 'l’Hôtel de Ville de Paris'
				: 'une grande ville de la région';
	const offers = relocationOffers(
		{
			turn: state.turn,
			player: state.player,
			mandates: state.mandates,
			campaigns: state.campaigns,
			ballots: state.ballots,
			seed: state.rng.seed,
			world: state.world,
			characters: state.characters
		},
		content
	);
	if (offers.length === 0) {
		const issue = relocationIssue(state, content);
		const municipal = nextMunicipal(state.ballots);
		const lead = content.balance.elections.alertLeadTurns;
		return {
			...base,
			status: 'later',
			headline: `Viser ${nextLabel}`,
			text:
				municipal && issue?.includes('municipales')
					? `Aux municipales de ${yearOf(municipal.turn)}, à partir du ${formatTurn(municipal.turn - lead)} et jusqu’à la clôture des candidatures, vous pourrez briguer ${nextLabel} : plus dure à prendre, mais qui rapporte davantage.`
					: (issue ?? ''),
			price: null,
			offers: [],
			dauphin: null
		};
	}
	return {
		...base,
		status: 'open',
		headline: `Viser ${nextLabel}`,
		text:
			offers.length > 1
				? `${offers.length} villes vous tendent les bras pour les municipales. Choisir l’une, c’est y conduire la bataille au lieu de chez vous.`
				: 'Paris se joue à l’Hôtel de Ville : vous y conduiriez la liste au lieu de votre arrondissement.',
		price: offers[0]!.parachute ? price : null,
		offers: offers.map((offer) => offerView(offer, state, plan, content)),
		dauphin: null
	};
}
