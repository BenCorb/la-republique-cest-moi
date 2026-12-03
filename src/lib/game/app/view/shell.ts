/**
 * Projection de la coque à six onglets (fiche interface-coque, D-02) : bloc
 * « Fixe ce trimestre » et ligne de résumé de chaque section, le détail restant
 * à la demande. Aucune donnée cachée : seulement ce que les écrans montrent déjà.
 */
import { RESOURCE_IDS, type Content, type ResourceAmount } from '../../content/types.ts';
import {
	activeJob,
	activeLoans,
	activeMandates,
	jobSalaryCents,
	jobTime,
	activistTier,
	aboveOriginSupportPenalty,
	downgradeStress,
	dueInstallment,
	familyIncomeCents,
	investedCampaign,
	mandateIncome,
	partyGrantCents,
	partySize,
	PARTY_SIZE_LABELS,
	payrollCents,
	rebateCents,
	resolveEconomy,
	staffCreditCents,
	type GameState
} from '../../engine/index.ts';
import { formatMoney } from '../format.ts';
import type { PlayerView } from '../view-model.ts';
import type { BallotView, MandateView } from './career.ts';
import type { PledgeView } from './promises.ts';
import {
	amountChips,
	upgradeLabel,
	type ArenaId,
	type ChipView,
	type ElectoralArena
} from './shared.ts';

/**
 * Solde du « Fixe ce trimestre » (B-21) : somme par ressource des montants certains,
 * dans l'ordre des ressources ; une ressource à solde nul reste affichée (0).
 */
export function fixedBalance(lines: readonly FixedLineView[]): ChipView[] {
	const totals = new Map<ResourceAmount['resource'], number>();
	for (const line of lines) {
		for (const chip of line.chips) {
			const resource = RESOURCE_IDS.find((id) => id === chip.identity);
			if (resource === undefined || chip.delta === undefined) continue;
			totals.set(resource, (totals.get(resource) ?? 0) + chip.delta);
		}
	}
	return RESOURCE_IDS.flatMap((resource) => {
		const total = totals.get(resource);
		if (total === undefined) return [];
		return total >= 0
			? amountChips([{ resource, amount: total }], 1)
			: amountChips([{ resource, amount: -total }], -1);
	});
}

/** Revenu ou charge certain du trimestre, hors actions du plan. */
export interface FixedLineView {
	readonly key: string;
	readonly label: string;
	readonly chips: readonly ChipView[];
}

/**
 * Revenus et charges certains du trimestre en préparation, dans l'ordre du tour :
 * train de vie, organisation (charges et production), indemnités, dotation et
 * reversement du parti (B-09), salaires de l'équipe, échéances des prêts, base
 * militante (cotisations et accueil). Les achats du plan n'y figurent pas (production à T+1).
 */
export function buildFixedLines(state: GameState, content: Content): FixedLineView[] {
	if (state.phase === 'ended') return [];
	const lines: FixedLineView[] = [];
	const economy = resolveEconomy(
		state.resources,
		state.upgrades,
		state.turn,
		content,
		state.player.lifestyle
	);

	if (economy.lifestyle.costCents > 0) {
		const label = content.lifestyles[state.player.lifestyle]?.label ?? state.player.lifestyle;
		lines.push({
			key: 'lifestyle',
			label,
			chips: amountChips(
				[{ resource: 'personalCashCents', amount: economy.lifestyle.costCents }],
				-1
			)
		});
	}

	const byUpgrade = new Map<
		string,
		{ count: number; net: Map<ResourceAmount['resource'], number> }
	>();
	for (const producer of economy.producers) {
		if (producer.status !== 'active') continue;
		const entry = byUpgrade.get(producer.upgradeId) ?? { count: 0, net: new Map() };
		entry.count += 1;
		for (const amount of producer.production) {
			entry.net.set(amount.resource, (entry.net.get(amount.resource) ?? 0) + amount.amount);
		}
		for (const amount of producer.upkeep) {
			entry.net.set(amount.resource, (entry.net.get(amount.resource) ?? 0) - amount.amount);
		}
		byUpgrade.set(producer.upgradeId, entry);
	}
	for (const [upgradeId, entry] of byUpgrade) {
		const gains = [...entry.net].flatMap(([resource, amount]) =>
			amount > 0 ? [{ resource, amount }] : []
		);
		const costs = [...entry.net].flatMap(([resource, amount]) =>
			amount < 0 ? [{ resource, amount: -amount }] : []
		);
		if (gains.length === 0 && costs.length === 0) continue;
		lines.push({
			key: `upgrade.${upgradeId}`,
			label: `${upgradeLabel(upgradeId, state, content, true)}${entry.count > 1 ? ` × ${entry.count}` : ''}`,
			chips: [...amountChips(gains, 1), ...amountChips(costs, -1)]
		});
	}

	for (const mandate of activeMandates(state.mandates)) {
		const income = mandateIncome([mandate], state.turn, content).income;
		if (income.length === 0) continue;
		const label = content.mandates[mandate.mandateId]?.label ?? mandate.mandateId;
		lines.push({
			key: `mandate.${mandate.instanceId}`,
			label: `Indemnité : ${label.toLocaleLowerCase('fr')}`,
			chips: amountChips(income, 1)
		});
	}

	// Salaire de l'emploi (B-10), après les indemnités, sans reversement.
	const job = activeJob(state.player, state.turn);
	if (job) {
		const label = content.jobs[job.jobId]?.label ?? job.jobId;
		lines.push({
			key: 'job',
			label: `Salaire : ${label.toLocaleLowerCase('fr')} (${jobTime(job, content)} pts réservés)`,
			chips: amountChips(
				[{ resource: 'personalCashCents', amount: jobSalaryCents(job, content) }],
				1
			)
		});
	}

	// Dotation du parti et reversement des indemnités (B-09), avant les salaires.
	const partyId = state.player.partyId;
	const party = partyId ? content.parties[partyId] : undefined;
	if (partyId && party && state.player.partyCareer) {
		const grant = partyGrantCents(state.player, state.campaigns, state.world, content);
		const rank = RANK_LABELS[state.player.partyCareer.rank];
		const size = PARTY_SIZE_LABELS[partySize(partyId, state.world, content)];
		lines.push({
			key: 'party-grant',
			label: `Dotation du ${party.acronym} (${size}, ${rank}${investedCampaign(state.player, state.campaigns) ? `, × ${content.balance.finance.campaignMultiplier} en campagne investie` : ''})`,
			// Dotation nulle (petit parti, simple adhérent) : « 0 € » plutôt qu'une case vide.
			chips: amountChips([{ resource: 'politicalBudgetCents', amount: grant }], 1)
		});
		const income = mandateIncome(state.mandates, state.turn, content).income;
		const personal = income.find((amount) => amount.resource === 'personalCashCents')?.amount ?? 0;
		const rebate = rebateCents(personal, partyId, content);
		if (rebate > 0) {
			lines.push({
				key: 'party-rebate',
				label: `Reversement au ${party.acronym} (${party.rebatePercent} % des indemnités)`,
				chips: amountChips([{ resource: 'personalCashCents', amount: rebate }], -1)
			});
		}
	}

	// Crédit collaborateurs (B-08) : il paie d'abord les salaires, le reste est perdu.
	const payroll = payrollCents(state.staff);
	const credit = staffCreditCents(state.mandates, state.turn, content);
	const covered = Math.min(credit, payroll);
	if (credit > 0) {
		lines.push({
			key: 'staff-credit',
			label: `Crédit collaborateurs : ${formatMoney(credit)}, réservé aux salaires (${formatMoney(covered)} utilisés)`,
			chips: []
		});
	}
	if (payroll > covered) {
		lines.push({
			key: 'payroll',
			label: covered > 0 ? 'Salaires de l’équipe, au-delà du crédit' : 'Salaires de l’équipe',
			chips: amountChips([{ resource: 'politicalBudgetCents', amount: payroll - covered }], -1)
		});
	}

	// Base militante : cotisations puis frais d'accueil du palier, au budget politique,
	// chacun sur sa ligne (une colonne n'affiche qu'un montant par ligne).
	const dues = state.player.activists * content.balance.activists.duesCents;
	const tier = activistTier(state.player.activists, content);
	if (dues > 0) {
		lines.push({
			key: 'activists.dues',
			label: `Base militante : cotisations (${state.player.activists.toLocaleString('fr-FR')} militants)`,
			chips: amountChips([{ resource: 'politicalBudgetCents', amount: dues }], 1)
		});
	}
	if (tier.upkeepCents > 0) {
		lines.push({
			key: 'activists.upkeep',
			label: `Base militante : frais d’accueil (palier « ${tier.label.toLocaleLowerCase('fr')} »)`,
			chips: amountChips([{ resource: 'politicalBudgetCents', amount: tier.upkeepCents }], -1)
		});
	}

	// Prêts (B-09) : échéance du trimestre, ou attente du remboursement public.
	for (const loan of activeLoans(state.finance)) {
		const { interest, due } = dueInstallment(loan, state.turn);
		const owed = formatMoney(loan.balanceCents + interest - due);
		if (loan.status === 'awaiting_refund') {
			lines.push({
				key: `loan.${loan.loanId}`,
				label: `Prêt de campagne : ${formatMoney(loan.balanceCents + interest)} dus, soldés d’abord par le remboursement public`,
				chips: []
			});
		} else {
			lines.push({
				key: `loan.${loan.loanId}`,
				label: `${loan.kind === 'campaign' ? 'Prêt de campagne' : 'Prêt personnel'} : échéance (reste dû ensuite : ${owed})`,
				chips: amountChips(due > 0 ? [{ resource: 'personalCashCents', amount: due }] : [], -1)
			});
		}
	}

	// Origine (B-13) : revenu de famille à la frontière, stress du déclassement.
	const familyIncome = familyIncomeCents(state.player, state.characters, state.turn + 1, content);
	if (familyIncome > 0) {
		lines.push({
			key: 'family-income',
			label: 'Revenu de famille',
			chips: amountChips([{ resource: 'personalCashCents', amount: familyIncome }], 1)
		});
	}
	const downgrade = downgradeStress(economy.lifestyle.livedId, state.player.origin, content);
	if (downgrade > 0) {
		lines.push({
			key: 'downgrade',
			label: `Déclassement : + ${downgrade} de stress, sous le train de vie de votre milieu`,
			chips: []
		});
	}
	// Train de vie au-dessus de son milieu (B-31) : contrepartie visible.
	const above = aboveOriginSupportPenalty(
		content.wealth.aboveOrigin.group,
		state.player.lifestyle,
		state.player.origin,
		content
	);
	if (above > 0) {
		const group = (
			content.supportGroups[content.wealth.aboveOrigin.group]?.label ?? ''
		).toLocaleLowerCase('fr');
		lines.push({
			key: 'above-origin',
			label: `Au-dessus de votre milieu : soutien des ${group} tiré vers le bas (− ${above}), la presse guette l’élu qui « ne se refuse rien »`,
			chips: []
		});
	}
	return lines;
}

const RANK_LABELS = { member: 'adhérent', cadre: 'cadre', leader: 'direction' } as const;

/** Sections repliables des onglets ; l'agenda et le journal n'en ont pas. */
export type SectionId =
	| 'fixed'
	| 'situation'
	| 'supports'
	| 'elections'
	| 'promises'
	| 'mandates'
	| 'party'
	| 'congress'
	| 'polls'
	| 'conjuncture'
	| 'media'
	| 'health'
	| 'justice'
	| 'wealth'
	| 'employment'
	| 'team'
	| 'organisation'
	| 'relations'
	| 'rivals'
	| 'context'
	| 'parties'
	| 'institutions'
	| 'press';

const plural = (count: number, word: string, plural = `${word}s`): string =>
	`${count} ${count > 1 ? plural : word}`;

function promisesSummary(
	pledges: readonly {
		readonly inProgress: boolean;
		readonly status: string;
		readonly due: string | null;
	}[]
): string {
	const running = pledges.filter((pledge) => pledge.inProgress);
	const announced = pledges.filter((pledge) => pledge.status === 'Annoncée').length;
	const parts: string[] = [];
	if (running.length > 0) {
		const next = running.map((pledge) => pledge.due).find((due) => due !== null);
		parts.push(
			`${plural(running.length, 'en cours', 'en cours')}${next ? `, prochaine échéance ${next}` : ''}`
		);
	}
	if (announced > 0) parts.push(`${plural(announced, 'annoncée')} en campagne`);
	return parts.length > 0 ? `${parts.join(' · ')}.` : 'Aucune promesse ouverte.';
}

function rivalsSummary(rivals: PlayerView['rivals']): string {
	const shown = rivals.slots.flatMap((slot) => (slot.rival ? [slot.rival] : []));
	if (shown.length === 0) return 'Aucun rival déclaré pour l’instant.';
	const allies = shown.filter((rival) => rival.ally).length;
	const opposed = shown.length - allies;
	return `${[opposed > 0 ? plural(opposed, 'rival', 'rivaux') : '', allies > 0 ? plural(allies, 'rallié') : ''].filter(Boolean).join(' · ')}.`;
}

/** Ligne de résumé de chaque section, lue à partir de la vue déjà projetée. */
export function buildSectionSummaries(
	view: Omit<PlayerView, 'sections' | 'tabBadges' | 'arenas'>
): Readonly<Record<SectionId, string>> {
	const { career, world, wealth, entourage, activists } = view;
	const resources = view.resources.map((resource) => `${resource.name} ${resource.value}`);
	const open = career.calendar.filter((ballot) => ballot.campaign !== null);
	const nextBallot = career.calendar[0];
	const staffed = entourage.posts.filter((post) => post.occupant !== null).length;
	const allies = view.people.filter(
		(person) => person.active && person.attitudeTone === 'good'
	).length;
	const openCases = view.justice.cases.filter((legalCase) => !legalCase.closed).length;
	const outlets = career.media.outlets.length;
	const latest = view.news[0];

	return {
		fixed:
			view.fixed.length === 0
				? 'Aucun revenu ni charge fixe ce trimestre.'
				: `${plural(view.fixed.length, 'ligne')} de revenus et de charges certains.`,
		situation: `${resources.join(' · ')}.`,
		supports: `Popularité ${view.supports.popularity.value} (${view.supports.popularity.label.toLocaleLowerCase('fr')}).`,
		elections:
			open.length > 0
				? `Campagne en cours : ${open.map((ballot) => `${ballot.label} (${ballot.dateLabel})`).join(', ')}.`
				: nextBallot
					? `Prochain scrutin : ${nextBallot.label}, ${nextBallot.dateLabel}.`
					: 'Aucun scrutin annoncé.',
		promises: promisesSummary(career.promises.pledges),
		mandates:
			career.mandates.length === 0
				? 'Aucun mandat en cours.'
				: `${career.mainFunction} · ${plural(career.mandates.length, 'mandat')} · ${career.reservedTime} pts réservés par trimestre.`,
		party: career.partyCareer
			? `${career.partyCareer.rank} du ${career.partyCareer.party}.`
			: `${world.affiliation.replace(/\.$/u, '')}.`,
		congress: career.partyCareer
			? `${career.partyCareer.congress} · ${career.partyCareer.currents.find((current) => current.majority)?.label ?? ''} à la direction.`
			: 'Sans parti, pas de congrès.',
		media: `${plural(outlets, 'média', 'médias')} · exposition nationale ${career.media.nationalExposure}.`,
		health: `Santé ${view.health.value} (${view.health.label.toLocaleLowerCase('fr')}) · stress ${view.stress.value} (${view.stress.label.toLocaleLowerCase('fr')}).`,
		justice:
			openCases > 0
				? `${plural(openCases, 'affaire en cours', 'affaires en cours')} · risque ${view.justice.risk.label.toLocaleLowerCase('fr')}.`
				: `Exposition ${view.justice.exposure.label.toLocaleLowerCase('fr')} · risque ${view.justice.risk.label.toLocaleLowerCase('fr')}.`,
		wealth: `Valeur nette ${wealth.netWorth} · ${wealth.lifestyle.label.toLocaleLowerCase('fr')}.`,
		employment: view.employment.current
			? `${view.employment.current.label} · ${view.employment.current.scheduleLabel.toLocaleLowerCase('fr')} · ${view.employment.current.salary} par trimestre${view.employment.current.upcoming ? ' (à venir)' : ''}.`
			: view.employment.inGovernment
				? 'Pas d’emploi au gouvernement.'
				: `Sans emploi · ${plural(view.employment.offers.length, 'offre')}.`,
		team: `${staffed} poste${staffed > 1 ? 's' : ''} pourvu${staffed > 1 ? 's' : ''} sur ${entourage.posts.length} · masse salariale ${entourage.payroll.total}.`,
		organisation: `${activists.countLabel} · ${plural(view.producers.length, 'amélioration')}.`,
		rivals: rivalsSummary(view.rivals),
		relations: `${plural(view.people.filter((person) => person.active).length, 'personne connue', 'personnes connues')} · ${plural(allies, 'favorable')}.`,
		context: `Gouvernement : ${world.governingParty}${world.executive.cohabitation ? ', cohabitation' : ''} · ${world.era.label}.`,
		parties: `${plural(world.parties.length, 'parti')} · vous : ${world.partyAcronym ?? 'sans étiquette'}.`,
		polls: `Depuis ${world.polls.points[0]?.year ?? 2000} · ${plural(world.polls.alternances, 'alternance')}.`,
		conjuncture: world.crisis.current
			? `${world.crisis.current.label} · ${world.crisis.current.actLabel.toLocaleLowerCase('fr')}.`
			: `Colère sociale ${world.crisis.anger.label.toLocaleLowerCase('fr')} · ${plural(world.crisis.past.length, 'grande crise', 'grandes crises')} depuis 2000.`,
		institutions:
			world.institutions.history.length === 0
				? 'Aucune réforme depuis 2000.'
				: `Dernière réforme : ${world.institutions.history[0]!.text}`,
		press: latest
			? `${latest.label} : ${plural(latest.items.length, 'article')}.`
			: 'Aucune nouvelle pour l’instant.'
	};
}

/** Onglets fixes qui portent une pastille d'alerte (B-19) ; les arènes ont la leur. */
export type BadgedTab = 'private' | 'network' | 'france';

/** Pastille d'onglet : un mot court et sa gravité, sans aucune donnée cachée. */
export interface TabBadgeView {
	readonly label: string;
	readonly level: 'danger' | 'warning';
}

type ViewBase = Omit<PlayerView, 'sections' | 'tabBadges' | 'arenas'>;

/**
 * Pastilles des onglets fixes (B-19, décision déléguée, provisoire) : Vie privée :
 * affaire en justice, inéligibilité, santé ou stress au rouge ; Mon réseau :
 * candidats à examiner ; La France : article critique vous concernant au dernier
 * trimestre. Une seule pastille par onglet, la plus grave. Les campagnes en cours
 * marquent l'onglet de leur arène (`ArenaView.badge`).
 */
export function buildTabBadges(view: ViewBase): Readonly<Record<BadgedTab, TabBadgeView | null>> {
	if (view.phase === 'ended') return { private: null, network: null, france: null };
	const openCase = view.justice.cases.some((legalCase) => !legalCase.closed);
	const candidates = view.entourage.posts.reduce(
		(total, post) => total + (post.occupant ? 0 : post.candidates.length),
		0
	);
	const critical = view.news[0]?.items.some((item) => item.aboutPlayer && item.critical) ?? false;
	const privateBadge: TabBadgeView | null = openCase
		? { label: 'Justice', level: 'danger' }
		: view.justice.ineligibleUntil
			? { label: 'Inéligible', level: 'danger' }
			: view.health.tone === 'danger'
				? { label: 'Santé', level: 'danger' }
				: view.stress.tone === 'danger'
					? { label: 'Stress', level: 'warning' }
					: null;
	return {
		private: privateBadge,
		network: candidates > 0 ? { label: `${candidates} CV`, level: 'warning' } : null,
		france: critical ? { label: 'Presse', level: 'warning' } : null
	};
}

/** Résumés des sections d'une arène électorale. */
export interface ArenaSummaries {
	readonly elections: string;
	readonly promises: string;
	readonly mandates: string;
}

/**
 * Onglet d'arène (chantier B-30, décision déléguée, provisoire) : la commune toujours,
 * le parti pour un adhérent, la région, le Parlement et le Gouvernement dès qu'on y
 * exerce un mandat, qu'on y mène campagne ou qu'on y a signé une candidature (ou une
 * demande de place ou d'investiture). Une arène qui se vide se referme.
 */
export interface ArenaView {
	readonly id: ArenaId;
	/** Pourquoi l'onglet est ouvert, en une phrase (moment d'ouverture). */
	readonly reason: string;
	/** Pastille d'onglet : campagne en cours dans l'arène. */
	readonly badge: TabBadgeView | null;
	readonly summaries: ArenaSummaries;
	/** Scrutins, mandats et promesses en cours de l'arène, déjà projetés. */
	readonly ballots: readonly BallotView[];
	readonly mandates: readonly MandateView[];
	readonly pledges: readonly PledgeView[];
}

const ARENA_ORDER: readonly ArenaId[] = ['commune', 'party', 'region', 'parliament', 'government'];

/** Résumé d'une arène sans mandat : ce qui reste à conquérir. */
const NO_MANDATE: Readonly<Record<ElectoralArena, string>> = {
	commune: 'Aucun siège au conseil municipal pour l’instant : il se gagne aux municipales.',
	region: 'Aucun siège au conseil régional pour l’instant.',
	parliament: 'Aucun siège au Parlement pour l’instant.',
	government: 'Aucune fonction au gouvernement.'
};

/** Résumés d'une arène électorale, sur le modèle des sections de l'ancien onglet Politique. */
function arenaSummaries(
	arena: ElectoralArena,
	ballots: readonly BallotView[],
	mandates: readonly MandateView[],
	pledges: readonly PledgeView[]
): ArenaSummaries {
	const open = ballots.filter((ballot) => ballot.campaign !== null);
	const next = ballots[0];
	return {
		elections:
			open.length > 0
				? `Campagne en cours : ${open.map((ballot) => `${ballot.label} (${ballot.dateLabel})`).join(', ')}.`
				: next
					? `Prochain scrutin : ${next.label}, ${next.dateLabel}.`
					: 'Aucun scrutin annoncé.',
		promises: promisesSummary(pledges),
		mandates:
			mandates.length === 0
				? NO_MANDATE[arena]
				: `${mandates.map((mandate) => mandate.label).join(' · ')} · ${mandates.reduce((total, mandate) => total + mandate.timePerTurn, 0)} pts réservés par trimestre.`
	};
}

/** Arènes ouvertes, dans l'ordre de la navigation (chantier B-30). */
export function buildArenas(view: ViewBase): readonly ArenaView[] {
	const { career } = view;
	const arenas: ArenaView[] = [];
	for (const id of ARENA_ORDER) {
		if (id === 'party') {
			const party = career.partyCareer;
			if (!party) continue;
			const ballots = career.calendar.filter((ballot) => ballot.investiture !== null);
			arenas.push({
				id,
				reason: `${party.rank.charAt(0).toUpperCase()}${party.rank.slice(1)} du ${party.party}.`,
				badge: null,
				summaries: {
					elections:
						ballots.length > 0
							? `${plural(ballots.length, 'scrutin')} où l’investiture du parti compte.`
							: 'Aucune investiture à demander pour l’instant.',
					promises: '',
					mandates: ''
				},
				ballots,
				mandates: [],
				pledges: []
			});
			continue;
		}
		const ballots = career.calendar.filter((ballot) => ballot.arena === id);
		const mandates = career.mandates.filter((mandate) => mandate.arena === id);
		const pledges = career.promises.pledges.filter(
			(pledge) => pledge.arena === id && pledge.inProgress
		);
		const campaign = ballots.find((ballot) => ballot.campaign !== null);
		const signed = ballots.find(
			(ballot) =>
				ballot.candidacyPlanned ||
				ballot.listPlace?.planned === true ||
				ballot.investiture?.planned === true ||
				(ballot.investiture?.status ?? null) !== null
		);
		const reason =
			id === 'commune'
				? `Votre commune : ${view.territory.town}.`
				: mandates[0]
					? `Mandat en cours : ${mandates[0].label}.`
					: campaign
						? `Campagne en cours : ${campaign.label}.`
						: signed
							? `Candidature signée : ${signed.label}.`
							: null;
		if (reason === null) continue;
		arenas.push({
			id,
			reason,
			badge: view.phase !== 'ended' && campaign ? { label: 'Campagne', level: 'danger' } : null,
			summaries: arenaSummaries(id, ballots, mandates, pledges),
			ballots,
			mandates,
			pledges
		});
	}
	return arenas;
}
