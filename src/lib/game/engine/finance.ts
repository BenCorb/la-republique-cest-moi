/**
 * Financement politique (B-09, décisions D-04 et D-11 du playtest B-02, plan
 * validé par le créateur le 29 novembre 2026).
 *
 * - Dotation trimestrielle du parti selon sa taille (intentions de vote) et la
 *   place du joueur, multipliée pendant une candidature investie ; reversement
 *   d'une part des indemnités au parti. Étape 3 bis, avant les salaires.
 * - Rallonge (démarche) : une dotation de plus, si l'appareil soutient le
 *   joueur, une fois par période de `cooldownTurns`.
 * - Prêts (démarches) : de campagne, soldé d'abord par le remboursement public
 *   (étape 5, après le scrutin), puis en échéances ; personnel, en échéances.
 *   Échéances prélevées sur l'argent personnel à l'étape 3 quater ; un défaut
 *   coûte une pénalité, du stress, du soutien, et finit par une saisie.
 * - Payer de sa poche (D-04) : le budget politique manquant d'une étape est
 *   payé sur l'argent personnel, au centime près, et inscrit un fait de
 *   financement occulte dont la gravité croît avec le montant, la campagne et
 *   la répétition ; trésorerie et affaires juridiques atténuent sans annuler.
 *
 * Fonctions pures, sans aléa : la prévision et la résolution les partagent.
 */
import type { Content, ResourceAmount, Resources } from '../content/types.ts';
import type { Turn } from './calendar.ts';
import {
	activeMandates,
	campaignPoll,
	campaignRefundFor,
	partyPollShare,
	type CareerParts
} from './career.ts';
import { factInstanceId } from './justice.ts';
import { activeJob } from './employment.ts';
import type { EntourageParts } from './staff.ts';
import { clampGauge } from './effects.ts';
import type {
	Ballot,
	Campaign,
	Character,
	Fact,
	FinanceRecord,
	FinanceState,
	Loan,
	MandateInstance,
	OwnedUpgrade,
	PlayerState,
	PoliticalChange,
	StaffMember,
	WorldState
} from './state.ts';
import { assetProceeds, netWorth } from './wealth.ts';
import { applyPoliticalEffect } from './world.ts';

/** Arrondi à l'euro (montants affichés sans centimes). */
function euros(cents: number): number {
	return Math.round(cents / 100) * 100;
}

export function loanInstanceId(rank: number): string {
	return `loan.${rank}`;
}

/** Taille du parti : 0 petit, 1 moyen, 2 grand. */
export function partySize(partyId: string, world: WorldState, content: Content): 0 | 1 | 2 {
	const share = partyPollShare(partyId, world, content);
	const { medium, large } = content.balance.finance.partySizePercent;
	return share >= large ? 2 : share >= medium ? 1 : 0;
}

export const PARTY_SIZE_LABELS = ['petit parti', 'parti moyen', 'grand parti'] as const;

/** Candidature en cours investie par le parti du joueur. */
export function investedCampaign(
	player: Pick<PlayerState, 'partyId'>,
	campaigns: readonly Campaign[]
): boolean {
	return campaigns.some(
		(campaign) =>
			campaign.status === 'running' &&
			campaign.invested &&
			campaign.partyId !== null &&
			campaign.partyId === player.partyId
	);
}

/** Dotation trimestrielle du parti au budget politique (0 sans parti). */
export function partyGrantCents(
	player: Pick<PlayerState, 'partyId' | 'partyCareer'>,
	campaigns: readonly Campaign[],
	world: WorldState,
	content: Content
): number {
	if (player.partyId === null || player.partyCareer === null) return 0;
	const rules = content.balance.finance;
	const base = rules.grantCents[player.partyCareer.rank][partySize(player.partyId, world, content)];
	return investedCampaign(player, campaigns) ? base * rules.campaignMultiplier : base;
}

/** Part des indemnités personnelles reversée au parti, arrondie à l'euro inférieur. */
export function rebateCents(personalIncomeCents: number, partyId: string | null, content: Content) {
	if (partyId === null || personalIncomeCents <= 0) return 0;
	const percent = content.parties[partyId]?.rebatePercent ?? 0;
	return Math.floor((personalIncomeCents * percent) / 100 / 100) * 100;
}

/**
 * Étape 3 bis (après les indemnités, avant les salaires) : dotation au budget
 * politique, reversement prélevé sur l'argent personnel (dans sa limite).
 */
export function resolvePartyFunding(
	resources: Resources,
	player: PlayerState,
	campaigns: readonly Campaign[],
	world: WorldState,
	personalIncomeCents: number,
	content: Content
): { resources: Resources; grantCents: number; rebateCents: number } {
	const grant = partyGrantCents(player, campaigns, world, content);
	const rebate = Math.min(
		resources.personalCashCents,
		rebateCents(personalIncomeCents, player.partyId, content)
	);
	return {
		resources: {
			...resources,
			politicalBudgetCents: resources.politicalBudgetCents + grant,
			personalCashCents: resources.personalCashCents - rebate
		},
		grantCents: grant,
		rebateCents: rebate
	};
}

// ---------------------------------------------------------------------------
// Rallonge (démarche)
// ---------------------------------------------------------------------------

export function topUpCents(
	player: Pick<PlayerState, 'partyId' | 'partyCareer'>,
	campaigns: readonly Campaign[],
	world: WorldState,
	content: Content
): number {
	return Math.max(
		content.balance.finance.topUp.minCents,
		partyGrantCents(player, campaigns, world, content)
	);
}

/** Raison pour laquelle le parti refuse une rallonge, ou `null`. */
export function topUpIssue(
	player: PlayerState,
	finance: FinanceState,
	turn: Turn,
	content: Content
): string | null {
	if (player.partyId === null || player.partyCareer === null) {
		return 'il faut appartenir à un parti';
	}
	const rules = content.balance.finance.topUp;
	if (finance.lastTopUpTurn !== null && turn - finance.lastTopUpTurn < rules.cooldownTurns) {
		return `une rallonge au plus tous les ${rules.cooldownTurns} trimestres`;
	}
	const apparatus = player.supports[content.balance.campaigns.apparatusGroup] ?? 0;
	if (apparatus < rules.minApparatus) {
		return 'l’appareil du parti ne vous soutient pas assez pour vous l’accorder';
	}
	return null;
}

// ---------------------------------------------------------------------------
// Prêts (démarches)
// ---------------------------------------------------------------------------

/** Échéance constante d'un prêt de `balance` sur `count` trimestres, arrondie à l'euro supérieur. */
export function installmentCents(balance: number, rateBasisPoints: number, count: number): number {
	if (balance <= 0) return 0;
	if (rateBasisPoints === 0) return Math.ceil(balance / count / 100) * 100;
	const rate = rateBasisPoints / 10000;
	const exact = (balance * rate) / (1 - (1 + rate) ** -count);
	return Math.ceil(exact / 100) * 100;
}

export function activeLoans(finance: FinanceState): Loan[] {
	return finance.loans.filter((loan) => loan.status !== 'repaid');
}

/** Montant d'un prêt de campagne : le remboursement public attendu de l'élection. */
export function campaignLoanCents(campaign: Campaign, content: Content): number {
	if (campaign.role !== 'head') return 0;
	return content.elections[campaign.electionId]?.campaignRefundCents ?? 0;
}

/** Parties de l'état lues par l'accord d'un prêt. */
export interface LoanContext {
	readonly player: PlayerState;
	readonly world: WorldState;
	readonly resources: Resources;
	readonly upgrades: readonly OwnedUpgrade[];
	readonly mandates: readonly MandateInstance[];
	readonly campaigns: readonly Campaign[];
	readonly characters: Readonly<Record<string, Character>>;
	readonly finance: FinanceState;
	readonly turn: Turn;
}

/** Raison pour laquelle la banque refuse ce prêt de campagne, ou `null`. */
export function campaignLoanIssue(
	campaignIdValue: string,
	context: LoanContext,
	content: Content
): string | null {
	const campaign = context.campaigns.find(
		(entry) => entry.campaignId === campaignIdValue && entry.status === 'running'
	);
	if (!campaign) return 'choisissez une candidature en cours';
	const amount = campaignLoanCents(campaign, content);
	if (amount <= 0) {
		return campaign.role === 'colistier'
			? 'la liste de votre parti porte les frais de la campagne'
			: 'cette élection n’ouvre droit à aucun remboursement public';
	}
	if (context.finance.loans.some((loan) => loan.campaignId === campaignIdValue)) {
		return 'un seul prêt par campagne';
	}
	const poll = campaignPoll(
		campaign,
		context.player,
		context.world,
		context.mandates,
		content,
		context.characters,
		context.campaigns
	);
	const promising =
		(poll.min + poll.max) / 2 >= content.balance.finance.campaignLoan.minPollPercent;
	const covered = netWorth(context.resources, context.upgrades) >= amount;
	if (!promising && !covered) {
		return 'la banque doute que vous atteigniez 5 % et votre patrimoine ne couvre pas le prêt';
	}
	return null;
}

/** Raison pour laquelle la banque refuse ce prêt personnel, ou `null`. */
export function personalLoanIssue(
	amountCents: number,
	context: LoanContext,
	content: Content
): string | null {
	if (activeLoans(context.finance).some((loan) => loan.kind === 'personal')) {
		return 'un prêt personnel est déjà en cours';
	}
	const paid = activeMandates(context.mandates).some(
		(mandate) =>
			mandate.startTurn <= context.turn &&
			(content.mandates[mandate.mandateId]?.income ?? []).some(
				(amount) => amount.resource === 'personalCashCents' && amount.amount > 0
			)
	);
	// Un salaire (B-10) vaut une indemnité aux yeux de la banque.
	const salaried = activeJob(context.player, context.turn) !== null;
	const collateral =
		netWorth(context.resources, context.upgrades) >=
		amountCents * content.balance.finance.personalLoan.collateralMultiplier;
	if (!paid && !salaried && !collateral) {
		return 'sans indemnité ni salaire, la banque exige un patrimoine au moins double du montant';
	}
	return null;
}

/** Nouveau prêt, versé à la démarche ; première échéance au trimestre suivant. */
export function newLoan(
	finance: FinanceState,
	kind: Loan['kind'],
	actionId: string,
	campaignIdValue: string | null,
	principalCents: number,
	turn: Turn,
	content: Content
): FinanceState {
	const rules = content.balance.finance;
	const loanId = loanInstanceId(finance.nextLoanNumber);
	const loan: Loan =
		kind === 'campaign'
			? {
					loanId,
					kind,
					actionId,
					campaignId: campaignIdValue,
					takenTurn: turn,
					principalCents,
					balanceCents: euros(principalCents * (1 + rules.campaignLoan.feePercent / 100)),
					installmentCents: 0,
					rateBasisPoints: rules.campaignLoan.rateBasisPoints,
					status: 'awaiting_refund',
					defaults: 0,
					closedTurn: null
				}
			: {
					loanId,
					kind,
					actionId,
					campaignId: null,
					takenTurn: turn,
					principalCents,
					balanceCents: principalCents,
					installmentCents: installmentCents(
						principalCents,
						rules.personalLoan.rateBasisPoints,
						rules.personalLoan.installments
					),
					rateBasisPoints: rules.personalLoan.rateBasisPoints,
					status: 'repaying',
					defaults: 0,
					closedTurn: null
				};
	return {
		...finance,
		loans: [...finance.loans, loan],
		nextLoanNumber: finance.nextLoanNumber + 1
	};
}

/** Échéance due au trimestre `turn` : intérêts du trimestre puis paiement (sans défaut). */
export function dueInstallment(loan: Loan, turn: Turn): { interest: number; due: number } {
	if (loan.status === 'repaid' || loan.takenTurn >= turn) return { interest: 0, due: 0 };
	const interest = euros((loan.balanceCents * loan.rateBasisPoints) / 10000);
	if (loan.status === 'awaiting_refund') return { interest, due: 0 };
	return { interest, due: Math.min(loan.installmentCents, loan.balanceCents + interest) };
}

export interface LoanParts {
	readonly resources: Resources;
	readonly player: PlayerState;
	readonly world: WorldState;
	readonly upgrades: readonly OwnedUpgrade[];
	readonly finance: FinanceState;
}

/**
 * Étape 3 quater : intérêts et échéances, prêt par prêt dans l'ordre de
 * souscription, sur l'argent personnel. Une échéance non couverte n'est pas
 * prélevée : pénalité ajoutée au reste dû, stress, soutien en baisse ; au
 * `seizeAfter`-ième défaut, le bien le moins cher est saisi et vendu.
 */
export function resolveLoans(
	parts: LoanParts,
	turn: Turn,
	content: Content
): LoanParts & {
	record: Pick<FinanceRecord, 'loans' | 'seized'>;
	politics: PoliticalChange[];
} {
	const rules = content.balance.finance.default;
	const resources = { ...parts.resources };
	let { player, world } = parts;
	let upgrades = [...parts.upgrades];
	const politics: PoliticalChange[] = [];
	const loansRecord: FinanceRecord['loans'][number][] = [];
	const seized: FinanceRecord['seized'][number][] = [];
	const loans = parts.finance.loans.map((loan): Loan => {
		if (loan.status === 'repaid' || loan.takenTurn >= turn) return loan;
		const { interest, due } = dueInstallment(loan, turn);
		let balance = loan.balanceCents + interest;
		if (loan.status === 'awaiting_refund') {
			loansRecord.push({
				loanId: loan.loanId,
				interestCents: interest,
				paidCents: 0,
				defaulted: false,
				penaltyCents: 0
			});
			return { ...loan, balanceCents: balance };
		}
		if (resources.personalCashCents >= due) {
			resources.personalCashCents -= due;
			balance -= due;
			loansRecord.push({
				loanId: loan.loanId,
				interestCents: interest,
				paidCents: due,
				defaulted: false,
				penaltyCents: 0
			});
			return balance <= 0
				? { ...loan, balanceCents: 0, status: 'repaid', closedTurn: turn }
				: { ...loan, balanceCents: balance };
		}
		// Défaut de paiement.
		const penalty = euros((loan.installmentCents * rules.penaltyPercent) / 100);
		balance += penalty;
		let defaults = loan.defaults + 1;
		player = { ...player, stress: clampGauge(player.stress + rules.stress) };
		const support = applyPoliticalEffect(
			{ op: 'addSupport', group: rules.supportGroup, value: rules.support },
			player,
			world,
			turn,
			null,
			content
		);
		player = support.player;
		world = support.world;
		politics.push(...support.changes);
		loansRecord.push({
			loanId: loan.loanId,
			interestCents: interest,
			paidCents: 0,
			defaulted: true,
			penaltyCents: penalty
		});
		if (defaults >= rules.seizeAfter) {
			const assets = upgrades.filter(
				(owned) =>
					content.upgrades[owned.upgradeId]?.asset !== undefined &&
					owned.valueCents !== null &&
					owned.valueCents > 0
			);
			const cheapest = assets.reduce<OwnedUpgrade | null>(
				(best, owned) =>
					best === null || (owned.valueCents ?? 0) < (best.valueCents ?? 0) ? owned : best,
				null
			);
			if (cheapest) {
				const proceeds = assetProceeds(cheapest, content);
				upgrades = upgrades.filter((owned) => owned.instanceId !== cheapest.instanceId);
				const repaid = Math.min(proceeds, balance);
				balance -= repaid;
				resources.personalCashCents += proceeds - repaid;
				seized.push({
					loanId: loan.loanId,
					instanceId: cheapest.instanceId,
					upgradeId: cheapest.upgradeId,
					proceedsCents: proceeds
				});
				defaults = 0;
			}
		}
		return balance <= 0
			? { ...loan, balanceCents: 0, defaults, status: 'repaid', closedTurn: turn }
			: { ...loan, balanceCents: balance, defaults };
	});
	return {
		resources,
		player,
		world,
		upgrades,
		finance: { ...parts.finance, loans },
		record: { loans: loansRecord, seized },
		politics
	};
}

/**
 * Étape 5, après les scrutins : le remboursement public d'une candidature
 * jugée solde d'abord son prêt (sur le budget politique, où il vient d'être
 * versé) ; le reste dû devient une dette personnelle en échéances.
 */
export function settleCampaignLoans(
	finance: FinanceState,
	resources: Resources,
	campaigns: readonly Campaign[],
	ballots: readonly Ballot[],
	turn: Turn,
	content: Content
): { finance: FinanceState; resources: Resources; refunds: FinanceRecord['refunds'] } {
	const rules = content.balance.finance.campaignLoan;
	const next = { ...resources };
	const refunds: { loanId: string; cents: number }[] = [];
	const loans = finance.loans.map((loan): Loan => {
		if (loan.status !== 'awaiting_refund' || loan.campaignId === null) return loan;
		const campaign = campaigns.find((entry) => entry.campaignId === loan.campaignId);
		if (!campaign || campaign.status === 'running') return loan;
		const refund = campaignRefundFor(campaign, campaign.status, ballots, content);
		const applied = Math.min(refund, loan.balanceCents, next.politicalBudgetCents);
		next.politicalBudgetCents -= applied;
		if (applied > 0) refunds.push({ loanId: loan.loanId, cents: applied });
		const balance = loan.balanceCents - applied;
		return balance <= 0
			? { ...loan, balanceCents: 0, status: 'repaid', closedTurn: turn }
			: {
					...loan,
					balanceCents: balance,
					status: 'repaying',
					installmentCents: installmentCents(balance, loan.rateBasisPoints, rules.installments)
				};
	});
	return { finance: { ...finance, loans }, resources: next, refunds };
}

// ---------------------------------------------------------------------------
// Payer de sa poche (D-04)
// ---------------------------------------------------------------------------

function activePost(staff: readonly StaffMember[], postId: string): boolean {
	return staff.some((member) => member.status === 'active' && member.postId === postId);
}

/**
 * Gravité du fait de financement occulte né d'un complément de `cents` :
 * montant, période électorale, répétition récente ; un point de moins avec une
 * trésorerie (au moins 1). Défense ajoutée par les affaires juridiques.
 */
export function pocketFact(
	cents: number,
	facts: readonly Fact[],
	campaigns: readonly Campaign[],
	staff: readonly StaffMember[],
	turn: Turn,
	content: Content
): { severity: number; defense: number } {
	const rules = content.balance.finance.pocket;
	const [first, second] = rules.severityThresholdsCents;
	let severity = cents < first ? 1 : cents < second ? 2 : 3;
	if (campaigns.some((campaign) => campaign.status === 'running')) {
		severity += rules.campaignSeverity;
	}
	const recent = facts.filter(
		(fact) => fact.offenseId === rules.offense && turn - fact.turn < rules.repeatWindowTurns
	).length;
	if (recent >= rules.repeatCount) severity += rules.repeatSeverity;
	if (activePost(staff, rules.treasurerPost)) severity -= 1;
	return {
		severity: Math.min(3, Math.max(1, severity)),
		defense: activePost(staff, rules.legalPost) ? rules.legalDefense : 0
	};
}

/** Indemnités personnelles d'un relevé de revenus des mandats. */
export function personalIncome(income: readonly ResourceAmount[]): number {
	return income.find((amount) => amount.resource === 'personalCashCents')?.amount ?? 0;
}

/** Fait de financement occulte inscrit par un complément de `cents` à l'étape `actionId`. */
export function pocketFactOf(
	actionId: string,
	cents: number,
	facts: readonly Fact[],
	campaigns: Pick<CareerParts, 'campaigns'>,
	entourage: Pick<EntourageParts, 'staff'>,
	turn: Turn,
	content: Content
): { fact: Fact; defense: number } {
	const { severity, defense } = pocketFact(
		cents,
		facts,
		campaigns.campaigns,
		entourage.staff,
		turn,
		content
	);
	return {
		fact: {
			factId: factInstanceId(facts.length + 1),
			offenseId: content.balance.finance.pocket.offense,
			turn,
			severity,
			divertedCents: 0,
			authorId: null,
			accompliceIds: [],
			eventId: actionId
		},
		defense
	};
}

/** Avertissement qualitatif d'un complément sur l'argent personnel (jamais une probabilité). */
export function pocketWarning(staff: readonly StaffMember[], content: Content): string {
	const rules = content.balance.finance.pocket;
	const treasurer = activePost(staff, rules.treasurerPost);
	const legal = activePost(staff, rules.legalPost);
	if (treasurer && legal) {
		return 'Votre trésorerie maquille la ligne et votre juriste prépare la parade ; la trace reste.';
	}
	if (treasurer) return 'Votre trésorerie limite la trace dans les comptes, sans l’effacer.';
	if (legal)
		return 'Votre juriste prépare déjà votre défense : la justice pourrait s’y intéresser.';
	return 'Des fonds personnels hors des règles du financement politique : la justice pourrait s’y intéresser.';
}
