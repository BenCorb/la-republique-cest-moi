/**
 * Segments de la barre de temps du plan (P3-26, partagés par P3-13) : un par
 * thème de l'agenda, dans l'ordre d'apparition, puis le temps réservé par les
 * mandats et par l'emploi (B-10). Présentation seulement : les durées viennent de `PlanView`.
 */
import type { PlanStepView, PlanView } from '#lib/game/app/view-model.ts';
import { themeIdentity } from '#lib/components/common/identity.ts';

export interface PlanSegment {
	readonly key: string;
	readonly label: string;
	readonly color: string;
	readonly points: number;
	/** Largeur en % du temps total (disponible + réservé). */
	readonly width: number;
	readonly reserved: boolean;
	/** Temps laissé vide, compté en repos (playtest 0.3.0). */
	readonly rest?: boolean;
}

export function planSegments(plan: PlanView): PlanSegment[] {
	const total = plan.timeAvailable + plan.timeReserved || 1;
	const byTheme: { key: string; label: string; color: string; points: number }[] = [];
	for (const step of plan.steps) {
		if (step.timeCost <= 0) continue;
		const key = step.theme ?? 'other';
		const existing = byTheme.find((segment) => segment.key === key);
		if (existing) existing.points += step.timeCost;
		else {
			const identity = themeIdentity(key);
			byTheme.push({ key, label: identity.label, color: identity.color, points: step.timeCost });
		}
	}
	const segments: PlanSegment[] = byTheme.map((segment) => ({
		...segment,
		width: (segment.points / total) * 100,
		reserved: false
	}));
	if (plan.rest.points > 0)
		segments.push({
			key: 'rest',
			label: plan.rest.stress > 0 ? `Repos (− ${plan.rest.stress} de stress)` : 'Repos',
			color: 'transparent',
			points: plan.rest.points,
			width: (plan.rest.points / total) * 100,
			reserved: false,
			rest: true
		});
	const mandates = plan.timeReserved - plan.timeEmployed;
	if (mandates > 0)
		segments.push({
			key: 'reserved',
			label: 'Mandats (réservé)',
			color: 'var(--color-muted)',
			points: mandates,
			width: (mandates / total) * 100,
			reserved: true
		});
	if (plan.timeEmployed > 0)
		segments.push({
			key: 'employed',
			label: 'Emploi (réservé)',
			color: 'var(--color-muted)',
			points: plan.timeEmployed,
			width: (plan.timeEmployed / total) * 100,
			reserved: true
		});
	return segments;
}

/** Phrase du temps réservé : mandats, emploi (B-10), ou les deux. */
export function reservedText(plan: Pick<PlanView, 'timeReserved' | 'timeEmployed'>): string {
	const mandates = plan.timeReserved - plan.timeEmployed;
	const owners =
		mandates > 0 && plan.timeEmployed > 0
			? 'vos mandats et votre emploi'
			: plan.timeEmployed > 0
				? 'votre emploi'
				: 'vos mandats';
	return `${plan.timeReserved} points réservés par ${owners}.`;
}

/**
 * Libellés de l'épingle d'une étape (B-11, D-02) : répétée chaque trimestre pour
 * une carte « toujours là », tant que dure le contexte pour une carte de contexte ;
 * ni la rotation ni les opportunités ne s'épinglent.
 */
export function pinLabel(step: PlanStepView): { aria: string; title: string } {
	if (!step.pinnable)
		return {
			aria: `« ${step.label} » ne s’épingle pas : à l’agenda ce trimestre seulement`,
			title: 'Rotation ou opportunité : elle ne s’épingle pas'
		};
	if (step.contextual)
		return step.pinned
			? {
					aria: `« ${step.label} » épinglée tant que son contexte dure`,
					title: 'Épinglée tant que le contexte dure'
				}
			: {
					aria: `Épingler « ${step.label} » tant que son contexte dure`,
					title: 'Épingler tant que le contexte dure'
				};
	return step.pinned
		? {
				aria: `« ${step.label} » épinglée : répétée chaque trimestre`,
				title: 'Épinglée : répétée chaque trimestre'
			}
		: {
				aria: `Épingler « ${step.label} » : répéter chaque trimestre`,
				title: 'Épingler : répéter chaque trimestre'
			};
}
