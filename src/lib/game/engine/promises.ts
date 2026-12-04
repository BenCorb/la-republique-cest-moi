/**
 * Promesses et gouvernement (P3-04, GDD §7.5, ARCHITECTURE.md §8.4).
 *
 * - Pendant une campagne, le joueur prend des engagements (`makePromise`) sur
 *   des promesses types du catalogue, chacune propre à une élection (P3-22) :
 *   la cible nomme explicitement la campagne destinataire
 *   (`campaign.N/promise.x`) ; l'engagement est inscrit au registre et ses
 *   effets d'annonce s'appliquent aussitôt.
 * - Élu, la promesse passe « en cours » avec une échéance de réalisation, à
 *   condition d'avoir obtenu le mandat qui en donne le levier ; sans lui (élu
 *   conseiller sans la mairie), elle ne sera au mieux que partiellement tenue
 *   (P3-22). Un
 *   dilemme (événement bloquant de sujet `promise`) est programmé entre-temps :
 *   tenir, transiger (`amendPromise`) ou renoncer (`abandonPromise`). L'action
 *   « Préparer une réforme » (`advancePromise`) la fait avancer.
 * - À l'échéance, l'avancement décide de l'issue : tenue, partiellement tenue
 *   ou abandonnée, chacune avec ses effets sur les groupes concernés. Battu, le
 *   candidat garde une promesse annoncée mais sans lendemain.
 * - Pendant une campagne suivante, une promesse tenue ou abandonnée peut être
 *   rappelée par la presse ou l'adversaire (événement différé) : d'abord celles
 *   de même échelle que la nouvelle candidature, avec un événement plus mordant
 *   que pour une promesse d'une autre échelle (P3-22).
 *
 * Aucune simulation de politique publique : des soutiens, des ressources, du
 * stress et des événements. Valeurs provisoires de `promises.json`.
 */
import {
	PROMISE_PROGRESS_MAX,
	PROMISE_VARIABLE,
	RESOURCE_IDS,
	type Content,
	type Effect,
	type PromiseOutcome,
	type ResourceId,
	type Resources
} from '../content/types.ts';
import type { Turn } from './calendar.ts';
import { runningCampaigns, type CareerParts } from './career.ts';
import { applyGauge, gaugeKey } from './effects.ts';
import { eraAt } from './eras.ts';
import { hashSeed, nextFloat, nextInt, type RngState } from './random.ts';
import type {
	Campaign,
	GaugeChange,
	PlayerState,
	PoliticalChange,
	PromiseChange,
	PromiseRecord,
	PromisesRecord,
	ScheduledEvent,
	WorldState
} from './state.ts';
import { applyPoliticalEffect } from './world.ts';

export type PromiseEffect = Extract<
	Effect,
	{ op: 'makePromise' | 'advancePromise' | 'amendPromise' | 'abandonPromise' }
>;

export function isPromiseEffect(effect: Effect): effect is PromiseEffect {
	return (
		effect.op === 'makePromise' ||
		effect.op === 'advancePromise' ||
		effect.op === 'amendPromise' ||
		effect.op === 'abandonPromise'
	);
}

export function pledgeInstanceId(rank: number): string {
	return `pledge.${rank}`;
}

/** Promesse encore ouverte : annoncée pendant une campagne en cours, ou en cours de réalisation. */
export function isOpenPledge(pledge: PromiseRecord): boolean {
	return (
		pledge.status === 'in_progress' || (pledge.status === 'announced' && pledge.closedTurn === null)
	);
}

/**
 * Promesse visée : un exemplaire (`pledge.N`) ou, pour un événement de sujet
 * `promise`, la promesse ouverte de cette promesse type (au plus une à la fois).
 */
export function findPledge(
	promises: readonly PromiseRecord[],
	target: string | null
): PromiseRecord | undefined {
	if (target === null) return undefined;
	return (
		promises.find((pledge) => pledge.pledgeId === target) ??
		promises.find((pledge) => pledge.promiseId === target && isOpenPledge(pledge))
	);
}

/** Séparateur de la cible d'un engagement : `campaign.N/promise.x` (P3-22). */
const PLEDGE_TARGET_SEPARATOR = '/';

/** Cible d'un engagement : la campagne destinataire, choisie explicitement, et la promesse type. */
export function pledgeTarget(campaignId: string, promiseId: string): string {
	return `${campaignId}${PLEDGE_TARGET_SEPARATOR}${promiseId}`;
}

export function parsePledgeTarget(
	target: string
): { readonly campaignId: string; readonly promiseId: string } | null {
	const parts = target.split(PLEDGE_TARGET_SEPARATOR);
	if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
	return { campaignId: parts[0], promiseId: parts[1] };
}

/** Campagne destinataire d'un engagement : celle que nomme la cible, si elle est en cours. */
export function pledgeCampaign(target: string, career: CareerParts): Campaign | null {
	const parsed = parsePledgeTarget(target);
	if (!parsed) return null;
	return (
		runningCampaigns(career.campaigns).find(
			(campaign) => campaign.campaignId === parsed.campaignId
		) ?? null
	);
}

/** Échelle de l'élection d'une campagne (`local`, `regional`, `national`), ou `null`. */
function campaignScope(campaignId: string, career: CareerParts, content: Content): string | null {
	const campaign = career.campaigns.find((entry) => entry.campaignId === campaignId);
	return (campaign && content.elections[campaign.electionId]?.scope) ?? null;
}

/** Mandat en cours donnant le levier de cette promesse type (P3-22). */
export function holdsLever(promiseId: string, career: CareerParts, content: Content): boolean {
	const lever = content.promises[promiseId]?.lever ?? [];
	return career.mandates.some(
		(mandate) => mandate.status === 'active' && lever.includes(mandate.mandateId)
	);
}

/**
 * Combat d'opposition (playtest 0.3.0) : élu de l'opposition municipale sans le
 * levier d'une promesse municipale, on ne peut pas la réaliser, mais on peut se
 * battre pour elle : les cartes d'opposition la font avancer, et elle peut être
 * tenue, avec des effets réduits.
 */
export function fightsFromOpposition(
	promiseId: string,
	career: CareerParts,
	content: Content
): boolean {
	const lever = content.promises[promiseId]?.lever ?? [];
	if (!lever.includes(OPPOSITION_LEVER)) return false;
	return career.mandates.some(
		(mandate) =>
			mandate.status === 'active' &&
			mandate.mandateId === OPPOSITION_MANDATE &&
			mandate.side === 'opposition'
	);
}

const OPPOSITION_LEVER = 'mandate.mayor';
const OPPOSITION_MANDATE = 'mandate.municipal_councillor';

/** Effets d'une issue : réduits de moitié pour un combat d'opposition (au moins 1 point). */
export function pledgeOutcomeEffects(
	pledge: Pick<PromiseRecord, 'promiseId' | 'fight'>,
	outcome: PromiseOutcome,
	content: Content
): readonly Effect[] {
	const effects = promiseOutcomeEffects(pledge.promiseId, outcome, content);
	if (!pledge.fight) return effects;
	return effects.map((effect) => {
		if (!('value' in effect) || typeof effect.value !== 'number' || effect.value === 0) {
			return effect;
		}
		const half = Math.max(1, Math.round(Math.abs(effect.value) / 2));
		return { ...effect, value: Math.sign(effect.value) * half };
	});
}

// ---------------------------------------------------------------------------
// Tirage des engagements d'une campagne (B-14, D-06)
// ---------------------------------------------------------------------------

/**
 * Données fixes de la partie dont dépend le tirage : la graine et les traits de
 * la commune du joueur. Avec la campagne (parti et trimestre de déclaration),
 * elles suffisent : le tirage reste identique pendant toute la campagne sans
 * rien ajouter à l'état sauvegardé.
 */
export interface PromiseDrawContext {
	readonly seed: string;
	readonly townTraitIds: readonly string[];
}

export function promiseDrawContext(state: {
	readonly rng: { readonly seed: string };
	readonly player: PlayerState;
}): PromiseDrawContext {
	return { seed: state.rng.seed, townTraitIds: state.player.territory.homeTown.traitIds };
}

/** Origine d'un thème tiré : sujet du moment ou tiré au hasard. */
export type PromiseSlotOrigin = 'topical' | 'random';

/** Engagement proposé à une campagne : un thème, sa déclinaison et l'origine du thème. */
export interface PromiseSlot {
	readonly themeId: string;
	readonly promiseId: string;
	readonly origin: PromiseSlotOrigin;
	/** Déclinaison contraire à la couleur du parti de la campagne. */
	readonly offbeat: boolean;
}

/** Accord d'une déclinaison avec un parti : positif à sa couleur, négatif à contre-emploi. */
function leaningScore(promiseId: string, partyId: string, content: Content): number {
	const leaning = content.promises[promiseId]?.leaning;
	const party = content.parties[partyId];
	if (!leaning || !party) return 0;
	const position = party.positions[leaning.axis];
	return leaning.side === 'positive' ? position : -position;
}

/**
 * Engagements proposés à une campagne (D-06) : des thèmes déclinés pour son
 * élection, d'abord des sujets du moment (tirage pondéré par les traits de la
 * commune et l'époque de la déclaration), puis des thèmes au hasard ; pour
 * chacun, une déclinaison à la couleur du parti de la campagne, parfois à
 * contre-emploi (sans parti : au hasard). Tirage dérivé de la graine et de la
 * campagne, sans consommer le PRNG : fixe pour toute la campagne (décision
 * déléguée, provisoire).
 */
export function campaignPromiseDraw(
	campaign: Pick<Campaign, 'campaignId' | 'electionId' | 'declaredTurn' | 'partyId'>,
	context: PromiseDrawContext,
	content: Content
): PromiseSlot[] {
	const rules = content.promiseRules.draw;
	const roll = (part: string): number =>
		hashSeed(`${context.seed}:promesses:${campaign.campaignId}:${part}`);
	const variants = new Map<string, string[]>();
	for (const promiseId of content.promiseIds) {
		const definition = content.promises[promiseId];
		if (!definition || definition.election !== campaign.electionId) continue;
		variants.set(definition.theme, [...(variants.get(definition.theme) ?? []), promiseId]);
	}
	const eraId = eraAt(campaign.declaredTurn, content).id;
	const weightOf = (themeId: string): number =>
		rules.topicalBaseWeight +
		(content.promiseThemes[themeId]?.topical ?? [])
			.filter((entry) => entry.when === eraId || context.townTraitIds.includes(entry.when))
			.reduce((sum, entry) => sum + entry.weight, 0);
	const remaining = Object.keys(content.promiseThemes).filter((themeId) => variants.has(themeId));
	const picked: { themeId: string; origin: PromiseSlotOrigin }[] = [];
	for (let index = 0; index < rules.topicalThemes && remaining.length > 0; index += 1) {
		const total = remaining.reduce((sum, themeId) => sum + weightOf(themeId), 0);
		let left = roll(`topical:${index}`) % total;
		const position = remaining.findIndex((themeId) => {
			left -= weightOf(themeId);
			return left < 0;
		});
		picked.push({ themeId: remaining[position]!, origin: 'topical' });
		remaining.splice(position, 1);
	}
	for (let index = 0; index < rules.randomThemes && remaining.length > 0; index += 1) {
		const position = roll(`random:${index}`) % remaining.length;
		picked.push({ themeId: remaining[position]!, origin: 'random' });
		remaining.splice(position, 1);
	}
	const partyId =
		campaign.partyId !== null && content.parties[campaign.partyId] ? campaign.partyId : null;
	return picked.map(({ themeId, origin }): PromiseSlot => {
		const candidates = variants.get(themeId)!;
		const choose = (pool: readonly string[]): string =>
			pool[roll(`variant:${themeId}`) % pool.length]!;
		if (partyId === null) {
			return { themeId, promiseId: choose(candidates), origin, offbeat: false };
		}
		const score = (promiseId: string): number => leaningScore(promiseId, partyId, content);
		const inColour = candidates.filter((promiseId) => score(promiseId) >= 0);
		const against = candidates.filter((promiseId) => score(promiseId) < 0);
		const offbeat = roll(`offbeat:${themeId}`) % 100 < rules.offbeatPercent;
		const pool = (offbeat && against.length > 0) || inColour.length === 0 ? against : inColour;
		const promiseId = choose(pool);
		return { themeId, promiseId, origin, offbeat: score(promiseId) < 0 };
	});
}

/**
 * Raison pour laquelle le joueur ne peut pas prendre cet engagement, ou `null`.
 * `target` : `campaign.N/promise.x`, la campagne destinataire et la promesse type.
 */
export function promiseIssue(
	target: string,
	career: CareerParts,
	content: Content,
	context: PromiseDrawContext
): string | null {
	const parsed = parsePledgeTarget(target);
	const definition =
		parsed && Object.hasOwn(content.promises, parsed.promiseId)
			? content.promises[parsed.promiseId]
			: undefined;
	if (!parsed || !definition) return 'choisissez une promesse du catalogue';
	if (runningCampaigns(career.campaigns).length === 0) return 'il faut être {candidat|candidate}';
	const campaign = pledgeCampaign(target, career);
	if (!campaign) return 'choisissez une candidature en cours';
	if (definition.election !== campaign.electionId) {
		return 'cet engagement ne concerne pas l’élection que vous briguez';
	}
	if (
		!campaignPromiseDraw(campaign, context, content).some(
			(slot) => slot.promiseId === parsed.promiseId
		)
	) {
		return 'cet engagement n’a pas été tiré pour cette campagne';
	}
	if (
		career.promises.some((pledge) => pledge.promiseId === parsed.promiseId && isOpenPledge(pledge))
	) {
		return 'vous avez déjà pris cet engagement';
	}
	const count = career.promises.filter(
		(pledge) => pledge.campaignId === campaign.campaignId
	).length;
	if (count >= content.promiseRules.maxPerCampaign) {
		return `${content.promiseRules.maxPerCampaign} engagements au plus par campagne`;
	}
	return null;
}

/** Raison pour laquelle cette promesse ne peut pas avancer, ou `null`. */
export function pledgeIssue(target: string, promises: readonly PromiseRecord[]): string | null {
	const pledge = promises.find((entry) => entry.pledgeId === target);
	if (!pledge || pledge.status !== 'in_progress') return 'choisissez une promesse en cours';
	if (pledge.progress >= PROMISE_PROGRESS_MAX) return 'cette promesse est déjà réalisée';
	return null;
}

/**
 * Effets réellement appliqués : un engagement ajoute les effets d'annonce de sa
 * promesse type, un renoncement les effets de l'abandon (si la promesse est
 * encore en cours). Utilisé à l'identique par la prévision et l'exécution.
 */
export function expandPromiseEffects(
	effects: readonly Effect[],
	target: string | null,
	promises: readonly PromiseRecord[],
	content: Content
): Effect[] {
	const expanded: Effect[] = [];
	for (const effect of effects) {
		expanded.push(effect);
		if (target === null) continue;
		const promiseId =
			effect.op === 'makePromise' ? parsePledgeTarget(target)?.promiseId : undefined;
		if (promiseId !== undefined && Object.hasOwn(content.promises, promiseId)) {
			expanded.push(...(content.promises[promiseId]?.announce ?? []));
		} else if (effect.op === 'abandonPromise') {
			const pledge = findPledge(promises, target);
			if (pledge?.status === 'in_progress') {
				expanded.push(...pledgeOutcomeEffects(pledge, 'abandoned', content));
			}
		}
	}
	return expanded;
}

export function promiseOutcomeEffects(
	promiseId: string,
	outcome: PromiseOutcome,
	content: Content
): readonly Effect[] {
	return content.promises[promiseId]?.[outcome] ?? [];
}

/**
 * Issue constatée à l'échéance : tenue, partiellement tenue (amendée, ou sans
 * le levier institutionnel, P3-22) ou abandonnée.
 */
export function settlementOutcome(pledge: PromiseRecord, content: Content): PromiseOutcome {
	if (
		pledge.progress >= PROMISE_PROGRESS_MAX &&
		!pledge.amended &&
		(pledge.leverHeld || pledge.fight)
	) {
		return 'kept';
	}
	// Un compromis plafonne l'issue ; sans travail suffisant, la promesse est enterrée.
	return pledge.progress >= content.promiseRules.partialProgress ? 'partial' : 'abandoned';
}

/**
 * Applique un effet de promesse. `target` : campagne et promesse type
 * (`makePromise`), promesse type concernée (événement) ou exemplaire
 * (`advancePromise` ciblé). Un effet sans promesse ouverte correspondante n'a
 * aucun effet ; un engagement hors du tirage de sa campagne non plus (B-14).
 */
export function applyPromiseEffect(
	effect: PromiseEffect,
	career: CareerParts,
	turn: Turn,
	target: string | null,
	content: Content,
	context: PromiseDrawContext | null = null
): { parts: CareerParts; changes: PoliticalChange[] } {
	const unchanged = { parts: career, changes: [] };
	if (effect.op === 'makePromise') {
		// Un engagement se prend dans le plan, sur le tirage de la campagne (B-14).
		if (target === null || context === null || promiseIssue(target, career, content, context)) {
			return unchanged;
		}
		const campaign = pledgeCampaign(target, career)!;
		const promiseId = parsePledgeTarget(target)!.promiseId;
		const pledge: PromiseRecord = {
			pledgeId: pledgeInstanceId(career.promises.length + 1),
			promiseId,
			campaignId: campaign.campaignId,
			announcedTurn: turn,
			status: 'announced',
			progress: 0,
			amended: false,
			leverHeld: false,
			fight: false,
			dueTurn: null,
			closedTurn: null,
			recalls: 0,
			lastRecalledTurn: null
		};
		const preparation = content.promiseRules.announcePreparation;
		return {
			parts: {
				...career,
				promises: [...career.promises, pledge],
				campaigns: career.campaigns.map((entry) =>
					entry.campaignId === campaign.campaignId
						? { ...entry, preparation: entry.preparation + preparation }
						: entry
				)
			},
			changes: [
				{ kind: 'promise', pledgeId: pledge.pledgeId, promiseId, change: 'made' },
				...(preparation > 0 ? [{ kind: 'preparation' as const, delta: preparation }] : [])
			]
		};
	}
	// Cartes d'opposition (playtest 0.3.0) : sans cible, elles font avancer tous
	// les combats d'opposition en cours.
	if (effect.op === 'advancePromise' && target === null) {
		const changes: PoliticalChange[] = [];
		const promises = career.promises.map((entry) => {
			if (entry.status !== 'in_progress' || !entry.fight) return entry;
			const progress = Math.min(PROMISE_PROGRESS_MAX, entry.progress + effect.value);
			if (progress === entry.progress) return entry;
			changes.push({
				kind: 'promiseProgress',
				pledgeId: entry.pledgeId,
				promiseId: entry.promiseId,
				delta: progress - entry.progress
			});
			return { ...entry, progress };
		});
		return changes.length === 0 ? unchanged : { parts: { ...career, promises }, changes };
	}
	const pledge = findPledge(career.promises, target);
	if (!pledge || pledge.status !== 'in_progress') return unchanged;
	const update = (next: PromiseRecord): CareerParts => ({
		...career,
		promises: career.promises.map((entry) => (entry.pledgeId === pledge.pledgeId ? next : entry))
	});
	switch (effect.op) {
		case 'advancePromise': {
			const progress = Math.min(PROMISE_PROGRESS_MAX, pledge.progress + effect.value);
			if (progress === pledge.progress) return unchanged;
			return {
				parts: update({ ...pledge, progress }),
				changes: [
					{
						kind: 'promiseProgress',
						pledgeId: pledge.pledgeId,
						promiseId: pledge.promiseId,
						delta: progress - pledge.progress
					}
				]
			};
		}
		case 'amendPromise':
			if (pledge.amended) return unchanged;
			return {
				parts: update({ ...pledge, amended: true }),
				changes: [
					{
						kind: 'promise',
						pledgeId: pledge.pledgeId,
						promiseId: pledge.promiseId,
						change: 'amended'
					}
				]
			};
		case 'abandonPromise':
			return {
				parts: update({ ...pledge, status: 'abandoned', dueTurn: null, closedTurn: turn }),
				changes: [
					{
						kind: 'promise',
						pledgeId: pledge.pledgeId,
						promiseId: pledge.promiseId,
						change: 'abandoned'
					}
				]
			};
		default: {
			const unknown: never = effect;
			throw new Error(`Effet de promesse inconnu : ${JSON.stringify(unknown)}`);
		}
	}
}

// ---------------------------------------------------------------------------
// Frontière du trimestre (étape 5 quater)
// ---------------------------------------------------------------------------

export interface PromisesParts {
	readonly player: PlayerState;
	readonly resources: Resources;
	readonly world: WorldState;
	readonly career: CareerParts;
	readonly rng: RngState;
}

export interface PromisesResolution {
	readonly parts: PromisesParts;
	/** Dilemmes et rappels à présenter plus tard (événements de sujet `promise`). */
	readonly scheduled: readonly ScheduledEvent[];
	readonly record: PromisesRecord;
}

/**
 * Promesses à la fin du trimestre `turn`, après les scrutins, dans un ordre fixe :
 *   1. promesses des campagnes jugées : en cours après une victoire (échéance de
 *      réalisation et dilemme programmés, sauf dilemme au plafond de son
 *      événement ; levier vérifié parmi les mandats en cours, à défaut la
 *      promesse est limitée), sans lendemain sinon ;
 *   2. promesses en cours arrivées à échéance : issue selon l'avancement, et ses
 *      effets ;
 *   3. rappel éventuel d'une promesse passée pendant une campagne en cours
 *      (au plus un par trimestre, et plus du tout quand l'événement de rappel
 *      a atteint son plafond d'occurrences, P3-07) : d'abord une promesse de
 *      même échelle que cette campagne, rappelée par l'événement de son issue,
 *      sinon une promesse d'une autre échelle et son événement « ailleurs ».
 */
export function resolvePromises(
	parts: PromisesParts,
	turn: Turn,
	content: Content,
	occurrences: Readonly<Record<string, { readonly count: number }>> = {},
	queued: readonly ScheduledEvent[] = []
): PromisesResolution {
	const rules = content.promiseRules;
	let { player, world, rng } = parts;
	const resources: Record<ResourceId, number> = { ...parts.resources };
	let career = parts.career;
	const scheduled: ScheduledEvent[] = [];
	const politics: PoliticalChange[] = [];
	const resourceDeltas = new Map<ResourceId, number>();
	const gaugeDeltas = new Map<GaugeChange['gauge'], number>();
	if (career.promises.length === 0) {
		return { parts, scheduled, record: { changes: [], gauges: [], politics: [] } };
	}
	const promises = [...career.promises];
	const note = (pledge: PromiseRecord, change: PromiseChange): void => {
		politics.push({
			kind: 'promise',
			pledgeId: pledge.pledgeId,
			promiseId: pledge.promiseId,
			change
		});
	};
	const applyEffects = (effects: readonly Effect[]): void => {
		for (const effect of effects) {
			if (effect.op === 'addResource') {
				const next = Math.max(0, resources[effect.resource] + effect.value);
				const applied = next - resources[effect.resource];
				resources[effect.resource] = next;
				resourceDeltas.set(effect.resource, (resourceDeltas.get(effect.resource) ?? 0) + applied);
			} else if (effect.op === 'addStat') {
				const key = gaugeKey(effect.stat);
				const applied = applyGauge(player[key], effect.value);
				player = { ...player, [key]: applied.value };
				if (applied.applied !== 0) {
					gaugeDeltas.set(effect.stat, (gaugeDeltas.get(effect.stat) ?? 0) + applied.applied);
				}
			} else if (effect.op === 'addSupport') {
				const outcome = applyPoliticalEffect(effect, player, world, turn, null, content);
				player = outcome.player;
				world = outcome.world;
				politics.push(...outcome.changes);
			}
		}
	};

	// Répétition contrôlée (P3-07, P3-09) : un dilemme ou un rappel ne dépasse pas le
	// plafond déclaré de son événement, occurrences passées et suites déjà programmées comprises.
	const belowCap = (eventId: string): boolean => {
		const cap = content.events[eventId]?.maxOccurrences;
		if (cap === undefined) return true;
		const pendingCount = [...queued, ...scheduled].filter(
			(entry) => entry.eventId === eventId
		).length;
		return (occurrences[eventId]?.count ?? 0) + pendingCount < cap;
	};

	// 1. Campagnes jugées.
	promises.forEach((pledge, index) => {
		if (pledge.status !== 'announced' || pledge.closedTurn !== null) return;
		const campaign = career.campaigns.find((entry) => entry.campaignId === pledge.campaignId);
		if (!campaign || campaign.status === 'running') return;
		if (campaign.status !== 'won') {
			promises[index] = { ...pledge, closedTurn: turn };
			note(pledge, 'lapsed');
			return;
		}
		const delay = nextInt(rng, rules.dilemmaDelayTurns.min, rules.dilemmaDelayTurns.max);
		rng = delay.rng;
		// Levier vérifié (P3-22) : les mandats issus du scrutin sont déjà attribués.
		const leverHeld = holdsLever(pledge.promiseId, career, content);
		const fight = !leverHeld && fightsFromOpposition(pledge.promiseId, career, content);
		promises[index] = {
			...pledge,
			status: 'in_progress',
			leverHeld,
			fight,
			dueTurn: turn + rules.deliveryTurns
		};
		note(pledge, 'started');
		if (fight) note(pledge, 'fight');
		else if (!leverHeld) note(pledge, 'limited');
		const dilemma = content.promises[pledge.promiseId]?.dilemmaEvent;
		if (dilemma && belowCap(dilemma)) {
			scheduled.push({
				eventId: dilemma,
				dueTurn: turn + delay.value,
				sourceInstanceId: pledge.pledgeId,
				actors: { [PROMISE_VARIABLE]: pledge.promiseId }
			});
		}
	});

	// 2. Échéances de réalisation.
	promises.forEach((pledge, index) => {
		if (pledge.status !== 'in_progress' || pledge.dueTurn === null || pledge.dueTurn > turn) return;
		const outcome = settlementOutcome(pledge, content);
		promises[index] = { ...pledge, status: outcome, dueTurn: null, closedTurn: turn };
		note(pledge, outcome);
		applyEffects(pledgeOutcomeEffects(pledge, outcome, content));
	});

	// 3. Rappel d'une promesse passée pendant une campagne en cours.
	const ballotTurn = (campaign: Campaign): number =>
		career.ballots.find((ballot) => ballot.ballotId === campaign.ballotId)?.turn ?? Infinity;
	const campaign = runningCampaigns(career.campaigns)
		.filter((entry) => entry.declaredTurn < turn)
		.sort((left, right) => ballotTurn(left) - ballotTurn(right))[0];
	if (campaign && rules.recallPercent > 0 && rules.maxRecalls > 0) {
		const scope = content.elections[campaign.electionId]?.scope ?? null;
		const recallEvent = (pledge: PromiseRecord): string => {
			const here = campaignScope(pledge.campaignId, career, content) === scope;
			if (pledge.status === 'kept') {
				return here ? rules.recallEvents.kept : rules.recallEvents.keptElsewhere;
			}
			return here ? rules.recallEvents.abandoned : rules.recallEvents.abandonedElsewhere;
		};
		const recallable = (pledge: PromiseRecord): boolean =>
			(pledge.status === 'kept' || pledge.status === 'abandoned') &&
			pledge.campaignId !== campaign.campaignId &&
			pledge.recalls < rules.maxRecalls &&
			(pledge.lastRecalledTurn === null || pledge.lastRecalledTurn < campaign.declaredTurn) &&
			belowCap(recallEvent(pledge));
		// Une promesse de même échelle que la candidature passe d'abord (P3-22).
		const sameScope = promises.findIndex(
			(pledge) => recallable(pledge) && campaignScope(pledge.campaignId, career, content) === scope
		);
		const index = sameScope >= 0 ? sameScope : promises.findIndex(recallable);
		const pledge = index >= 0 ? promises[index] : undefined;
		if (pledge) {
			const roll = nextFloat(rng);
			rng = roll.rng;
			if (roll.value * 100 < rules.recallPercent) {
				promises[index] = { ...pledge, recalls: pledge.recalls + 1, lastRecalledTurn: turn };
				note(pledge, 'recalled');
				scheduled.push({
					eventId: recallEvent(pledge),
					dueTurn: turn + 1,
					sourceInstanceId: pledge.pledgeId,
					actors: {
						[PROMISE_VARIABLE]: pledge.promiseId,
						...(campaign.opponentId ? { rival: campaign.opponentId } : {})
					}
				});
			}
		}
	}

	career = { ...career, promises };
	return {
		parts: { player, resources, world, career, rng },
		scheduled,
		record: {
			changes: RESOURCE_IDS.flatMap((resource) => {
				const delta = resourceDeltas.get(resource) ?? 0;
				return delta === 0 ? [] : [{ resource, delta }];
			}),
			gauges: [...gaugeDeltas].map(([gauge, delta]) => ({ gauge, delta })),
			politics
		}
	};
}

/** Synthèse du registre pour les conditions et le bilan. */
export function promiseCounts(promises: readonly PromiseRecord[]): {
	readonly made: number;
	readonly inProgress: number;
	readonly kept: number;
	readonly partial: number;
	readonly abandoned: number;
} {
	const count = (status: PromiseRecord['status']): number =>
		promises.filter((pledge) => pledge.status === status).length;
	return {
		made: promises.length,
		inProgress: count('in_progress'),
		kept: count('kept'),
		partial: count('partial'),
		abandoned: count('abandoned')
	};
}
