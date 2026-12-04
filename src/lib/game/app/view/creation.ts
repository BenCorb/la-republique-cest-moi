/**
 * Projection de la création de partie, du territoire et des premiers pas (fiche creation-et-profil).
 *
 * Partie de la projection publique (`PlayerView`, ARCHITECTURE.md §9) : fonctions pures,
 * sans PRNG ni information cachée. Point d’entrée : `../view-model.ts`.
 */
import type { Condition, Content, Effect, ForecastQuantity } from '../../content/types.ts';
import { formatMoney } from '../format.ts';
import type { GameState, PlayerIdentity } from '../../engine/index.ts';
import { effectRange, jobSalaryCents, jobTime, placeOf } from '../../engine/index.ts';
import { describeEffect, joinFrench } from './shared.ts';

/** Territoire d'origine (P3-16), affiché dans l'en-tête et au bilan. */
export interface TerritoryView {
	readonly town: string;
	/** « Petite ville ouvrière et rurale ». */
	readonly description: string;
	readonly department: string;
	/** Numéro du département (« 41 »), pour l'en-tête (playtest 0.3.0). */
	readonly departmentCode: string;
	readonly region: string;
}

/** Territoire d'origine : commune, taille et traits, département et région (P3-16). */
export function buildTerritory(state: GameState, content: Content): TerritoryView {
	const { territory } = state.player;
	const size = content.territory.sizes.find((entry) => entry.id === territory.homeTown.sizeId);
	const traits = territory.homeTown.traitIds.map(
		(id) => content.territory.traits.find((trait) => trait.id === id)?.label ?? id
	);
	const sizeLabel = size?.label ?? territory.homeTown.sizeId;
	return {
		town: territory.homeTown.name,
		description: traits.length > 0 ? `${sizeLabel} ${joinFrench(traits)}` : sizeLabel,
		department: placeOf('national', territory, content),
		departmentCode: territory.departmentCode,
		region: placeOf('regional', territory, content)
	};
}

/** Option de création : libellé, description et effets de départ lisibles. */
export interface ProfileOptionView {
	readonly id: string;
	readonly label: string;
	readonly description: string;
	readonly effects: readonly string[];
	/** Actions propres ouvertes par ce choix (terrain d'engagement, P3-17). */
	readonly actions: readonly string[];
	/** Effets durables d'une origine (B-13), en clair et sans jugement de difficulté. */
	readonly lasting: readonly string[];
}

const READING_NAMES: Readonly<Record<ForecastQuantity, string>> = {
	influence: 'l’influence',
	money: 'l’argent',
	support: 'les soutiens',
	'player.stress': 'le stress',
	'player.health': 'la santé',
	'player.exposure': 'l’exposition',
	'player.defense': 'la défense'
};

/** Bonus de l'origine sur un thème de l'agenda (B-13), en clair, ou `null`. */
export function originBonusText(originId: string, content: Content): string | null {
	const bonus = content.origins[originId]?.lasting.actionBonus;
	if (!bonus) return null;
	const theme =
		content.agendaThemes.find((entry) => entry.id === bonus.theme)?.label ?? bonus.theme;
	const origin = content.origins[originId]?.label ?? originId;
	return `${origin} : gains « ${theme} » + ${bonus.percent} % (déjà comptés)`;
}

/** Effets durables d'une origine (B-13, D-10), dans l'ordre de la fiche. */
export function originLasting(originId: string, content: Content): string[] {
	const origin = content.origins[originId];
	if (!origin) return [];
	const { lasting } = origin;
	const lines: string[] = [];
	lines.push(
		lasting.familyIncomeCents > 0
			? `Revenu de famille : ${formatMoney(lasting.familyIncomeCents)} par trimestre, tant que vos parents vivent`
			: 'Pas de revenu de famille'
	);
	if (lasting.startingAssets.length > 0) {
		const assets = lasting.startingAssets.map(
			(id) => content.upgrades[id]?.ownedLabel ?? content.upgrades[id]?.label ?? id
		);
		lines.push(`Biens de départ : ${joinFrench(assets)}`);
	}
	const lifestyle = content.lifestyles[lasting.naturalLifestyle];
	if (lifestyle) {
		lines.push(
			lasting.downgrade
				? `${lifestyle.label} par habitude ; vivre plus sobrement vous pèsera`
				: `${lifestyle.label} par habitude ; vivre au-dessus vous éloignera des ${groupLabel(content.wealth.aboveOrigin.group, content)}`
		);
	}
	if (lasting.actionBonus) {
		const theme =
			content.agendaThemes.find((entry) => entry.id === lasting.actionBonus!.theme)?.label ??
			lasting.actionBonus.theme;
		lines.push(`Gains des actions « ${theme} » + ${lasting.actionBonus.percent} %`);
	}
	if (lasting.reading) {
		lines.push(
			`Vous jaugez ${READING_NAMES[lasting.reading.quantity]} d’instinct, sans collaborateur`
		);
	}
	for (const cap of lasting.supportCaps) {
		const group = content.supportGroups[cap.group]?.label ?? cap.group;
		lines.push(`Soutien plafonné : ${group.toLocaleLowerCase('fr')} (${cap.max} au plus)`);
	}
	return lines;
}

/** Choix de l'écran de création (B-22), transmis tels quels au lancement. */
export interface CareerChoices {
	readonly origin: string;
	readonly engagement: string;
	readonly region: string;
	/** Objectif de carrière ; `null` pour une carrière libre. */
	readonly ambition: string | null;
	readonly identity: PlayerIdentity;
	/** Situation professionnelle de départ ; `null` sans emploi. */
	readonly startingJob: 'half' | 'full' | null;
	/** Graine saisie ; `null` pour une graine tirée au hasard. */
	readonly seed: string | null;
}

/** Régime d'un poste de départ (B-22) : temps réservé et salaire net par trimestre. */
export interface StartingScheduleView {
	readonly schedule: 'half' | 'full';
	readonly label: string;
	readonly time: number;
	readonly salary: string;
}

/**
 * Poste tiré à la création (B-22), connu avant de valider : le joueur choisit
 * de le prendre à mi-temps, à plein temps, ou de rester sans emploi.
 */
export interface StartingJobView {
	readonly id: string;
	readonly label: string;
	readonly description: string;
	readonly offeredTo: string;
	readonly schedules: readonly StartingScheduleView[];
}

export function startingJobView(jobId: string, content: Content): StartingJobView | null {
	const job = content.jobs[jobId];
	if (!job) return null;
	return {
		id: jobId,
		label: job.label,
		description: job.description,
		offeredTo: job.offeredTo,
		schedules: (['half', 'full'] as const).map((schedule) => ({
			schedule,
			label: schedule === 'half' ? 'Mi-temps' : 'Plein temps',
			time: jobTime({ jobId, schedule }, content),
			salary: formatMoney(jobSalaryCents({ jobId, schedule }, content))
		}))
	};
}

/** Région proposée à la création (P3-16) : nom et départements, la commune étant tirée. */
export interface RegionOptionView {
	readonly id: string;
	readonly name: string;
	readonly departments: string;
}

/** Terrain d'engagement exigé par une condition, au premier niveau ou dans un « tous » (P3-24). */
export function engagementOf(condition: Condition | undefined): string | null {
	if (!condition) return null;
	if (condition.op === 'engagement') return condition.engagement;
	if (condition.op === 'all') {
		for (const inner of condition.conditions) {
			const found = engagementOf(inner);
			if (found) return found;
		}
	}
	return null;
}

/** Étape des premiers pas (P3-40). */
export interface FirstStepView {
	readonly id: string;
	readonly label: string;
	readonly hint: string;
	/** Onglet où agir. */
	readonly tab: 'quarter' | 'commune' | 'france';
	readonly done: boolean;
}

/** Premiers pas guidés (P3-40) : objectifs successifs lus dans l'état, sans effet de jeu. */
export interface FirstStepsView {
	readonly steps: readonly FirstStepView[];
	/** Étape en cours, `null` une fois tout accompli. */
	readonly current: FirstStepView | null;
	readonly doneCount: number;
}

export function buildFirstSteps(state: GameState, content: Content): FirstStepsView {
	const quarters = state.history.filter((entry) => entry.type === 'turn.resolved').length;
	const municipal = state.campaigns.some(
		(campaign) => content.elections[campaign.electionId]?.scope === 'local'
	);
	const steps: FirstStepView[] = [
		{
			id: 'plan',
			label: 'Composer un premier trimestre',
			hint: 'Choisissez deux ou trois activités dans l’agenda, puis validez « Trimestre suivant ».',
			tab: 'quarter',
			done: quarters >= 1
		},
		{
			id: 'party',
			label: 'Adhérer à un parti ou rester indépendant',
			hint: 'Dans « La France », comparez les partis : une carte ouvre l’investiture et l’appareil, l’indépendance garde les mains libres.',
			tab: 'france',
			done: state.player.affiliations.length > 0 || quarters >= 6
		},
		{
			id: 'activists',
			label: 'Réunir un noyau militant',
			hint: 'Tracts, réunion de section et marché du dimanche font venir des militants ; un local les retient.',
			tab: 'quarter',
			done: state.player.activists >= 25
		},
		{
			id: 'municipal',
			label: 'Préparer les municipales',
			hint: 'Dans l’onglet Ma commune, conduisez votre liste ou demandez une place sur celle d’un parti avant la clôture des candidatures.',
			tab: 'commune',
			done: municipal
		},
		{
			id: 'pledge',
			label: 'Prendre un engagement de campagne',
			hint: 'Une promesse par scrutin au moins : elle vous suivra une fois élu, et même après.',
			tab: 'commune',
			done: state.promises.length > 0
		},
		{
			id: 'ballot',
			label: 'Passer l’épreuve du scrutin',
			hint: 'Préparez la campagne (porte-à-porte, meetings), puis découvrez le procès-verbal au soir du vote.',
			tab: 'quarter',
			done: state.campaigns.some((campaign) => campaign.resultTurn !== null)
		}
	];
	const current = steps.find((step) => !step.done) ?? null;
	return { steps, current, doneCount: steps.filter((step) => step.done).length };
}

export function creationOptions(content: Content): {
	readonly origins: readonly ProfileOptionView[];
	readonly engagements: readonly ProfileOptionView[];
	readonly regions: readonly RegionOptionView[];
	readonly ambitions: readonly {
		readonly id: string;
		readonly label: string;
		readonly description: string;
	}[];
	readonly defaults: Content['defaultProfile'];
} {
	const option = (entry: {
		id: string;
		label: string;
		description: string;
		effects: readonly Effect[];
	}): ProfileOptionView => ({
		id: entry.id,
		label: entry.label,
		description: entry.description,
		effects: entry.effects.map((effect) => describeEffect(effectRange(effect), content)),
		actions: content.actionIds
			.map((id) => content.actions[id]!)
			.filter((action) => engagementOf(action.requires) === entry.id)
			.map((action) => action.label),
		lasting: originLasting(entry.id, content)
	});
	return {
		origins: content.originIds.map((id) => option(content.origins[id]!)),
		engagements: content.engagementIds.map((id) => option(content.engagements[id]!)),
		ambitions: content.ambitionIds.map((id) => {
			const ambition = content.ambitions[id]!;
			return { id, label: ambition.label, description: ambition.description };
		}),
		regions: content.regionIds.map((id) => {
			const region = content.regions[id]!;
			return {
				id,
				name: region.name,
				departments: region.departments.map((department) => department.name).join(', ')
			};
		}),
		defaults: content.defaultProfile
	};
}

/** Libellé d'un groupe de soutien en minuscules (« classes populaires »). */
function groupLabel(groupId: string, content: Content): string {
	return (content.supportGroups[groupId]?.label ?? groupId).toLocaleLowerCase('fr');
}
