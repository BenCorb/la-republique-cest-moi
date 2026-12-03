/**
 * Carrière partisane (P3-34, décisions du créateur du 27 novembre 2026).
 *
 * - Statuts : militant à l'adhésion, cadre par opportunité (appui de
 *   l'appareil, base militante et ancienneté suffisants, puis une chance par
 *   trimestre), chef du parti après un congrès gagné. Pas de scission en V1.
 * - Congrès réguliers (`congressCycleTurns`) : un cadre qui a déclaré sa
 *   candidature (posture rassemblement, appareil ou rupture, ralliements)
 *   l'emporte selon une chance seedée, tirée une seule fois ; l'appréciation
 *   affichée est qualitative. Battu, il attend un congrès et perd de l'appui ;
 *   chef contesté (appareil trop faible), il peut être renversé.
 * - Un chef remplace les renouvellements autonomes de la direction (le monde
 *   ne tire plus de nouveau dirigeant pour son parti) et accède mieux aux
 *   investitures.
 * - Courants et congrès joué (B-36) : trois courants par parti, un par
 *   posture, dont les poids se rejouent au vote des motions de chaque congrès.
 *   Le joueur signe une motion (décision du congrès), le rival au parti porte
 *   celle de son archétype ; la motion signée gagnante ou battue fait gagner ou
 *   perdre de l'appui de l'appareil. Le candidat peut négocier une synthèse ou
 *   se retirer ; le chef dont la motion est battue est contesté.
 *
 * Fonctions pures, tirages sur le PRNG reçu et seulement quand une décision
 * est possible : les autres tirages de la partie ne sont pas décalés.
 */
import { PARTY_POSTURES, RIVAL_ROLE, type Content, type PartyPosture } from '../content/types.ts';
import { majorityCurrent, normalizeCurrents } from './currents.ts';
import type { Turn } from './calendar.ts';
import { hashSeed, nextInt, type RngState } from './random.ts';
import { congressRivalPoints } from './rivals.ts';
import type {
	Character,
	PartyCareer,
	PlayerState,
	PoliticalChange,
	ScheduledEvent,
	WorldState
} from './state.ts';
import { applyPoliticalEffect } from './world.ts';

/** Facteur observable de l'appréciation d'un congrès. */
export interface CongressFactor {
	readonly label: string;
	readonly favorable: boolean;
}

/**
 * Appréciation d'une candidature à la direction : facteurs observables
 * (appareil, base militante, influence, ralliements, posture) et appréciation
 * qualitative ; la chance reste interne.
 */
export function congressAppraisal(
	player: PlayerState,
	influence: number,
	content: Content,
	/** Rival du parti (B-33) : son poids retranché, ou l'appui d'un rallié. */
	rival: { readonly points: number; readonly name: string | null } | null = null
): { chancePercent: number; label: string; factors: CongressFactor[] } {
	const rules = content.balance.partyCareer;
	const congress = rules.congress;
	const career = player.partyCareer;
	// Courant de la candidature (B-36) : son poids au-dessus ou au-dessous du tiers.
	const weight = career?.bid ? (career.currents?.[career.bid.posture] ?? 33) : 33;
	const currentBonus = Math.round(((weight - 33) * congress.currentWeightPercent) / 100);
	// Synthèse de nuit (B-36) : le rival ne mobilise plus contre vous.
	const synthesis = career?.congressMove === 'synthesis';
	const rivalPoints = synthesis ? Math.max(0, rival?.points ?? 0) : (rival?.points ?? 0);
	const apparatus = player.supports[content.balance.campaigns.apparatusGroup] ?? 0;
	const base = Math.min(100, Math.floor(player.activists / 10));
	const bid = player.partyCareer?.bid ?? null;
	const rallies = Math.min(rules.rallyCap, (bid?.rallies ?? 0) * rules.rallyPoints);
	const posture =
		bid?.posture === 'unity'
			? player.popularity * 0.15
			: bid?.posture === 'apparatus'
				? apparatus * 0.15
				: bid?.posture === 'rupture'
					? base * 0.2
					: 0;
	const score =
		(apparatus * rules.apparatusPercent +
			base * rules.activistsPercent +
			Math.min(100, influence) * rules.influencePercent) /
			100 +
		rallies +
		posture +
		currentBonus +
		(synthesis ? congress.synthesisBonus : 0) +
		rivalPoints;
	const chancePercent = Math.round(
		Math.min(rules.maxChancePercent, Math.max(rules.minChancePercent, score))
	);
	const factors: CongressFactor[] = [
		apparatus >= 50
			? { label: 'l’appareil vous suit', favorable: true }
			: { label: 'l’appareil hésite', favorable: false },
		base >= 30
			? { label: 'une base militante nombreuse', favorable: true }
			: { label: 'une base militante encore mince', favorable: false },
		influence >= 60
			? { label: 'une influence reconnue', favorable: true }
			: { label: 'une influence modeste', favorable: false },
		rallies > 0
			? {
					label:
						(bid?.rallies ?? 0) > 1
							? `${bid?.rallies ?? 0} ralliements obtenus`
							: 'un ralliement obtenu',
					favorable: true
				}
			: { label: 'aucun ralliement', favorable: false }
	];
	if (career?.bid) {
		factors.push(
			weight >= 33
				? { label: `votre courant pèse ${weight} % du parti`, favorable: true }
				: { label: `votre courant ne pèse que ${weight} % du parti`, favorable: false }
		);
	}
	if (synthesis) {
		factors.push({ label: 'une synthèse négociée dans la nuit', favorable: true });
	} else if (rival && rival.points !== 0) {
		const who = rival.name ?? 'votre rival';
		factors.push(
			rival.points > 0
				? { label: `${who} vous soutient`, favorable: true }
				: { label: `${who} mobilise contre vous`, favorable: false }
		);
	} else if (rival) {
		factors.push({ label: `${rival.name ?? 'votre rival'} tient le pacte`, favorable: true });
	}
	const label =
		chancePercent >= rules.favoriteFrom
			? 'Favori du congrès'
			: chancePercent >= rules.openFrom
				? 'Congrès ouvert'
				: 'Candidature d’outsider';
	return { chancePercent, label, factors };
}

/** Parti dirigé par le joueur, sinon `null`. */
export function partyLedByPlayer(player: PlayerState): string | null {
	return player.partyCareer?.rank === 'leader' ? player.partyId : null;
}

/** Rival au parti au congrès (B-36) : son courant (nul s'il vous soutient) et son poids. */
export interface CongressRival {
	readonly points: number;
	readonly current: PartyPosture | null;
	readonly push: number;
}

/**
 * Vote des motions (B-36) : chaque courant pèse son poids, plus l'apport du
 * joueur à sa motion (appareil et militants), plus celui du rival au parti, plus
 * un aléa dérivé de la graine. La motion en tête prend des points aux autres.
 */
export function motionsVote(
	career: PartyCareer,
	apparatus: number,
	activists: number,
	rival: CongressRival | null,
	seed: string,
	turn: Turn,
	content: Content
): { winner: PartyPosture; weights: Record<PartyPosture, number> } {
	const congress = content.balance.partyCareer.congress;
	const span = congress.voteNoise * 2 + 1;
	const playerPush =
		Math.round(apparatus / congress.playerApparatusDivisor) +
		Math.round(activists / congress.playerActivistsDivisor);
	const scores = Object.fromEntries(
		PARTY_POSTURES.map((id) => {
			let score =
				career.currents[id] +
				(hashSeed(`${seed}:motions:${turn}:${id}`) % span) -
				congress.voteNoise;
			if (career.current === id) score += playerPush;
			if (rival) {
				const rivalCurrent = rival.current ?? career.current;
				if (rivalCurrent === id) score += rival.push;
			}
			return [id, score];
		})
	) as Record<PartyPosture, number>;
	const winner = majorityCurrent(scores);
	const others = PARTY_POSTURES.filter((id) => id !== winner);
	const pool = others.reduce((sum, id) => sum + career.currents[id], 0);
	const shifted = Object.fromEntries(
		PARTY_POSTURES.map((id) => [
			id,
			id === winner
				? career.currents[id] + congress.winnerGain
				: career.currents[id] - (pool > 0 ? (congress.winnerGain * career.currents[id]) / pool : 0)
		])
	) as Record<PartyPosture, number>;
	return { winner, weights: normalizeCurrents(shifted, congress.minWeight) };
}

/**
 * Frontière du trimestre `turn` : promotion de cadre éventuelle, puis congrès
 * du parti s'il se tient à ce trimestre (candidature, contestation du chef).
 */
export function resolvePartyCareer(
	player: PlayerState,
	world: WorldState,
	influence: number,
	turn: Turn,
	rng: RngState,
	content: Content,
	/** Rival du parti au congrès (B-33, B-36), `null` sans rival. */
	rival: CongressRival | null = null
): { player: PlayerState; rng: RngState; changes: PoliticalChange[] } {
	const career = player.partyCareer;
	const partyId = player.partyId;
	if (!career || partyId === null) return { player, rng, changes: [] };
	const rules = content.balance.partyCareer;
	const apparatus = player.supports[content.balance.campaigns.apparatusGroup] ?? 0;
	const changes: PoliticalChange[] = [];
	let current = rng;
	let next: PartyCareer = career;
	let updated = player;

	// Promotion de cadre par opportunité.
	if (
		next.rank === 'member' &&
		apparatus >= rules.cadreMinApparatus &&
		player.activists >= rules.cadreMinActivists &&
		turn - next.rankSince >= rules.cadreMinTurns
	) {
		const roll = nextInt(current, 1, 100);
		current = roll.rng;
		if (roll.value <= rules.cadreChancePercent) {
			next = { ...next, rank: 'cadre', rankSince: turn + 1 };
			changes.push({ kind: 'partyRank', partyId, rank: 'cadre', reason: 'promotion' });
		}
	}

	// Congrès du parti, à la fin de son trimestre.
	if (turn === next.nextCongressTurn) {
		const congress = rules.congress;
		const following = turn + rules.congressCycleTurns;
		const retryTurn = following + rules.retryCongresses * rules.congressCycleTurns;
		let apparatusDelta = 0;
		// 1. Vote des motions (B-36) : le courant en tête, et le sort de la motion signée.
		const vote = motionsVote(next, apparatus, player.activists, rival, rng.seed, turn, content);
		const motionLost = next.current !== null && next.current !== vote.winner;
		if (next.current !== null) {
			apparatusDelta += motionLost ? -congress.lostApparatus : congress.wonApparatus;
		}
		changes.push({
			kind: 'congressVote',
			partyId,
			winner: vote.winner,
			playerCurrent: next.current,
			weights: vote.weights
		});
		// 2. Direction : chef contesté, ou candidature.
		if (next.rank === 'leader') {
			let ousted = false;
			// Contesté si l'appareil se dérobe ou si sa motion est battue (B-36).
			if (apparatus < rules.leaderChallengeApparatus || motionLost) {
				const roll = nextInt(current, 1, 100);
				current = roll.rng;
				const chance =
					next.congressMove === 'open'
						? Math.round((rules.leaderOustChancePercent * congress.openOustPercent) / 100)
						: rules.leaderOustChancePercent;
				ousted = roll.value <= chance;
			}
			next = ousted
				? { ...next, rank: 'cadre', rankSince: turn + 1, retryTurn }
				: { ...next, retryTurn: null };
			changes.push({
				kind: 'partyRank',
				partyId,
				rank: ousted ? 'cadre' : 'leader',
				reason: ousted ? 'ousted' : 'confirmed'
			});
			if (ousted) apparatusDelta -= rules.defeatApparatus;
		} else if (next.rank === 'cadre' && next.bid && next.congressMove === 'withdraw') {
			// Retrait contre une place au secrétariat national (B-36) : pas de défaite.
			next = { ...next, retryTurn: null };
			apparatusDelta += congress.withdrawApparatus;
			changes.push({ kind: 'partyRank', partyId, rank: 'cadre', reason: 'withdrew' });
		} else if (next.rank === 'cadre' && next.bid) {
			const appraisal = congressAppraisal(
				{ ...updated, partyCareer: next },
				influence,
				content,
				rival && rival.points !== 0 ? { points: rival.points, name: null } : null
			);
			const roll = nextInt(current, 1, 100);
			current = roll.rng;
			const won = roll.value <= appraisal.chancePercent;
			if (won) {
				next = { ...next, rank: 'leader', rankSince: turn + 1, retryTurn: null };
			} else {
				next = { ...next, retryTurn };
				apparatusDelta -=
					next.bid?.posture === 'rupture' ? rules.defeatApparatus * 2 : rules.defeatApparatus;
			}
			changes.push({
				kind: 'partyRank',
				partyId,
				rank: won ? 'leader' : 'cadre',
				reason: won ? 'congress_won' : 'congress_lost'
			});
		}
		next = {
			...next,
			nextCongressTurn: following,
			bid: null,
			currents: vote.weights,
			congressMove: null
		};
		if (apparatusDelta !== 0) {
			const outcome = applyPoliticalEffect(
				{
					op: 'addSupport',
					group: content.balance.campaigns.apparatusGroup,
					value: apparatusDelta
				},
				{ ...updated, partyCareer: next },
				world,
				turn,
				null,
				content
			);
			updated = outcome.player;
			changes.push(...outcome.changes);
		}
	}
	return { player: { ...updated, partyCareer: next }, rng: current, changes };
}

/**
 * Décision du congrès (B-36), programmée au début du trimestre du congrès :
 * signer une motion (militant, cadre), la nuit des synthèses (candidat, face au
 * rival au parti s'il mobilise contre vous), la direction en jeu (chef).
 */
export function congressEvents(
	player: PlayerState,
	world: Pick<WorldState, 'rivals'>,
	characters: Readonly<Record<string, Character>>,
	turn: Turn,
	content: Content
): ScheduledEvent[] {
	const career = player.partyCareer;
	if (!career || player.partyId === null || career.nextCongressTurn !== turn) return [];
	const congress = content.balance.partyCareer.congress;
	const scheduled = (eventId: string, actors: Record<string, string> = {}): ScheduledEvent[] =>
		content.events[eventId]
			? [{ eventId, dueTurn: turn, sourceInstanceId: `congress:${turn}`, actors }]
			: [];
	if (career.rank === 'leader') return scheduled(congress.leaderEvent);
	if (career.rank === 'cadre' && career.bid) {
		const rival = congressRivalPoints(world, characters, player, turn, content);
		return rival && rival.points < 0
			? scheduled(congress.candidateRivalEvent, { [RIVAL_ROLE]: rival.characterId })
			: scheduled(congress.candidateEvent);
	}
	return scheduled(congress.memberEvent);
}

/**
 * Trimestres sans tirage ordinaire (B-36) : la campagne des motions avant le
 * congrès (`quietBefore`), le congrès lui-même, la trêve qui suit (`quietAfter`).
 */
export function congressQuiet(player: PlayerState, turn: Turn, content: Content): boolean {
	const career = player.partyCareer;
	if (!career || player.partyId === null) return false;
	const { congressCycleTurns: cycle, congress } = content.balance.partyCareer;
	const untilNext = career.nextCongressTurn - turn;
	const sinceLast = turn - (career.nextCongressTurn - cycle);
	return (
		(untilNext >= 0 && untilNext <= congress.quietBefore) ||
		(sinceLast > 0 && sinceLast <= congress.quietAfter)
	);
}
