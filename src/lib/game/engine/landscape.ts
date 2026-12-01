/**
 * Le joueur, acteur du paysage politique (B-23, idée 7 du créateur).
 *
 * - Joueur locomotive : sa popularité tire son parti vers le haut (ou le bas), à
 *   proportion de son poids public (influence, mandat principal, rang au parti) ;
 *   un petit parti peut décoller avec lui.
 * - Thèmes imposés : ses promesses en cours profitent aux partis qui « possèdent »
 *   leur thème, adversaires compris.
 *
 * Le résultat est un bonus de cible par parti, appliqué par `resolveWorld` :
 * aucun tirage, et l'effet cesse quand le joueur quitte le parti ou la scène.
 */
import type { Content } from '../content/types.ts';
import { mainMandate } from './career.ts';
import type { MandateInstance, PlayerState, PromiseRecord } from './state.ts';
import type { PartyPull } from './world.ts';

/** Poids public du joueur : sa stature gouvernementale sans la popularité (de 0 à 90 environ). */
export function publicWeight(
	player: PlayerState,
	influence: number,
	mandates: readonly MandateInstance[],
	content: Content
): number {
	const main = mainMandate(mandates, content);
	const rank = main ? (content.mandates[main.mandateId]?.rank ?? 0) : 0;
	const party = player.partyCareer?.rank;
	return Math.round(
		Math.min(25, influence / 4) + rank / 2 + (party === 'leader' ? 15 : party === 'cadre' ? 5 : 0)
	);
}

/** Bonus de locomotive du joueur pour son parti, borné ; 0 sans étiquette. */
export function locomotiveBonus(player: PlayerState, weight: number, content: Content): number {
	if (player.partyId === null) return 0;
	const { locomotiveDivisor, locomotiveMax } = content.balance.world;
	const raw = Math.round(((player.popularity - 50) * weight) / locomotiveDivisor);
	return Math.max(-locomotiveMax, Math.min(locomotiveMax, raw));
}

/** Promesses qui occupent le débat : annoncées en campagne ou en cours de réalisation. */
function livePromises(promises: readonly PromiseRecord[]): PromiseRecord[] {
	return promises.filter(
		(promise) =>
			promise.status === 'in_progress' ||
			(promise.status === 'announced' && promise.closedTurn === null)
	);
}

/** Influence du joueur sur chaque parti, à appliquer à la frontière. */
export function partyPull(
	player: PlayerState,
	influence: number,
	mandates: readonly MandateInstance[],
	promises: readonly PromiseRecord[],
	content: Content
): PartyPull {
	const weight = publicWeight(player, influence, mandates, content);
	const pull: Record<string, number> = {};
	const locomotive = locomotiveBonus(player, weight, content);
	if (player.partyId !== null && locomotive !== 0) pull[player.partyId] = locomotive;

	const { themeMinWeight, themeMaxBonus } = content.balance.world;
	if (weight >= themeMinWeight && themeMaxBonus > 0) {
		const themes: Record<string, number> = {};
		for (const promise of livePromises(promises)) {
			const theme = content.promises[promise.promiseId]?.theme;
			if (!theme) continue;
			for (const partyId of content.world.themeOwners[theme] ?? []) {
				themes[partyId] = Math.min(themeMaxBonus, (themes[partyId] ?? 0) + 1);
			}
		}
		for (const [partyId, bonus] of Object.entries(themes)) {
			pull[partyId] = (pull[partyId] ?? 0) + bonus;
		}
	}
	return pull;
}
