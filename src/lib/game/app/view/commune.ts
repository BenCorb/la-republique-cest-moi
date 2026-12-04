/**
 * Ma commune (B-32) : couleur politique, maire sortant, dernières municipales,
 * rapport de forces local et, pour un élu de la majorité, la course à la
 * succession. Tout ce qui est montré est public (résultats, maire, poids des
 * partis tirés des scrutins) ; le score du premier adjoint reste caché.
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Point d’entrée : `../view-model.ts`.
 */
import type { Content } from '../../content/types.ts';
import { activeMayor, bigPartyIds, localShares, type CommuneState } from '../../engine/commune.ts';
import { evaluateCondition } from '../../engine/conditions.ts';
import type { GameState } from '../../engine/index.ts';
import { ageAt, partyShare, yearOf } from '../../engine/index.ts';
import { agree } from '../../engine/identity.ts';
import { characterGender } from '../../engine/rivals.ts';
import { seriesColor } from './candidacy.ts';

export interface CommunePartyView {
	readonly partyId: string | null;
	/** Sigle, ou « Div. » pour une liste sans étiquette. */
	readonly label: string;
	readonly name: string;
	/** Couleur d'identité du parti (`--color-series-n`). */
	readonly color: string;
	readonly percent: number;
}

export interface CommuneForceView extends CommunePartyView {
	/** Part nationale du parti, pour comparaison. */
	readonly national: number;
	/** Grand parti du scrutin (au moins `bigPartyMinPercent` au national). */
	readonly big: boolean;
}

export interface CommuneView {
	/** « Bastion du PS », « Commune disputée ». */
	readonly colour: string;
	/** Une phrase : depuis quand, qui tient la mairie. */
	readonly story: string;
	/** Maire sortant (personnage), `null` quand c'est le joueur. */
	readonly mayor: {
		readonly name: string;
		readonly party: CommunePartyView;
		readonly since: string;
		readonly age: number;
		/** « Se représente », « Ne se représente pas », `null` avant la campagne. */
		readonly standing: string | null;
	} | null;
	readonly playerMayor: boolean;
	/** Dernières municipales : année et premier tour. */
	readonly lastElection: {
		readonly label: string;
		readonly shares: readonly CommunePartyView[];
	};
	/** Rapport de forces local aujourd'hui (5 premiers partis), part nationale en regard. */
	readonly forces: readonly CommuneForceView[];
	/** Seuil de grand parti, en clair. */
	readonly bigRule: string;
	/** Succession du maire : prétention affichée, `null` hors majorité municipale. */
	readonly succession: {
		readonly claim: number;
		readonly max: number;
		readonly text: string;
	} | null;
}

const VOWEL = /^[AEIOUYÉ]/u;

/** Remplit un gabarit de couleur avec le sigle du parti, articles élidés (« de l’UDF »). */
export function fillParty(text: string, acronym: string): string {
	const elided = VOWEL.test(acronym);
	return text
		.replaceAll('du {party}', elided ? `de l’${acronym}` : `du ${acronym}`)
		.replaceAll('Le {party}', elided ? `L’${acronym}` : `Le ${acronym}`)
		.replaceAll('le {party}', elided ? `l’${acronym}` : `le ${acronym}`)
		.replaceAll('{party}', acronym);
}

function partyView(partyId: string | null, percent: number, content: Content): CommunePartyView {
	const party = partyId ? content.parties[partyId] : undefined;
	return {
		partyId,
		label: party?.acronym ?? 'Div.',
		name: party?.name ?? 'Liste sans étiquette',
		color: seriesColor(partyId, content),
		percent
	};
}

/** Scrutin municipal à venir dont la campagne est ouverte (grands partis figés). */
function openMunicipal(state: GameState): GameState['ballots'][number] | null {
	return (
		state.ballots.find(
			(ballot) =>
				ballot.status === 'scheduled' &&
				ballot.bigParties !== null &&
				ballot.electionId === 'election.municipal'
		) ?? null
	);
}

export function buildCommune(state: GameState, content: Content): CommuneView | null {
	const commune: CommuneState | undefined = state.world.commune;
	if (!commune) return null;
	const colour = content.territory.commune?.colours.find((entry) => entry.id === commune.colourId);
	const colourParty = commune.colourPartyId
		? (content.parties[commune.colourPartyId]?.acronym ?? commune.colourPartyId)
		: '';
	const mayor = activeMayor(commune, state.characters);
	const playerMayor = commune.mayorId === null;
	const since = String(yearOf(commune.mayorSince));
	const partySince = String(yearOf(commune.partySince));
	const mayorName = playerMayor ? 'vous' : (mayor?.name ?? 'le maire');
	const filled = colour
		? fillParty(colour.description, colourParty)
				.replaceAll('{since}', partySince)
				.replaceAll('{mayorSince}', since)
				.replaceAll('{mayor}', mayorName)
		: '';
	// Accords du maire (playtest 0.3.0) : ceux d'un maire tiers ici ; ceux du joueur
	// maire sont résolus avec toute la projection.
	const story = mayor && !playerMayor ? agree(filled, characterGender(mayor, content)) : filled;
	const ballot = openMunicipal(state);
	const big = ballot?.bigParties ?? bigPartyIds(state.world, content);
	const national = content.partyIds.map((id) => ({
		partyId: id,
		percent: partyShare(state.world, id)
	}));
	const local = localShares(national, commune).slice(0, 5);
	const eligible = evaluateCondition(state, {
		op: 'eq',
		stat: 'player.successorEligible',
		value: 1
	});
	const succession = content.territory.commune?.succession;
	return {
		colour: colour ? fillParty(colour.label, colourParty) : 'Commune',
		story,
		mayor:
			mayor && !playerMayor
				? {
						name: mayor.name,
						party: partyView(mayor.partyId, 0, content),
						since: `Maire depuis ${since}`,
						age: ageAt(mayor.birthTurn, state.turn),
						standing: ballot
							? commune.mayorStandsDown
								? 'Ne se représente pas'
								: 'Se représente'
							: null
					}
				: null,
		playerMayor,
		lastElection: {
			label: `Municipales de ${yearOf(commune.lastElection.turn)}`,
			shares: commune.lastElection.shares.map((share) =>
				partyView(share.partyId, share.percent, content)
			)
		},
		forces: local.map((share) => ({
			...partyView(share.partyId, share.percent, content),
			national: national.find((entry) => entry.partyId === share.partyId)?.percent ?? 0,
			big: big.includes(share.partyId)
		})),
		bigRule: `Grand parti : ${content.balance.elections.contests.local.bigPartyMinPercent} % au national ou plus. Il ne confie pas sa liste à un inconnu.`,
		succession:
			eligible && succession
				? {
						claim: commune.successorClaim,
						max: succession.claimMax,
						text: 'Si le fauteuil se libère, le conseil élira le membre de la majorité le mieux placé : rang sur la liste, appareil, rapports avec le maire, et ce que vous aurez fait savoir.'
					}
				: null
	};
}
