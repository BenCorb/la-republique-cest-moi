<script lang="ts">
	/**
	 * Démarches sans cible d'un thème du catalogue (B-05, D-02) — motions, dons,
	 * démission de Matignon —, signées depuis leur fiche plutôt que depuis l'agenda.
	 * Les démarches hors de portée restent masquées, comme dans l'agenda.
	 */
	import EffectChip from './EffectChip.svelte';
	import ProcedureButton from './ProcedureButton.svelte';
	import type { GameSession } from '#lib/game/app/session.svelte.ts';

	interface Props {
		session: GameSession;
		/** Thème du catalogue (`category` des actions). */
		groupId: string;
		title?: string | undefined;
	}

	let { session, groupId, title }: Props = $props();
	const items = $derived(
		session.snapshot.view?.procedureGroups.find((group) => group.id === groupId)?.actions ?? []
	);
</script>

{#if items.length > 0}
	<div class="flex flex-col gap-2" data-testid="procedures-{groupId}">
		{#if title}<h3 class="text-xs font-semibold text-muted uppercase">{title}</h3>{/if}
		<ul class="flex flex-col gap-2">
			{#each items as item (item.id)}
				<li class="rounded border border-line p-3" data-testid="procedure-{item.id}">
					<p class="text-sm font-medium">{item.label}</p>
					<p class="text-xs text-muted">{item.description}</p>
					{#if item.familyNote}<p class="text-xs text-muted">{item.familyNote}</p>{/if}
					{#if item.formats}
						<div class="mt-2 flex flex-col gap-2">
							{#each item.formats as format (format.id)}
								{@const step = { kind: 'action', id: format.id } as const}
								<div class="flex flex-wrap items-center justify-between gap-2">
									<span class="flex flex-wrap items-center gap-1 text-xs">
										<span class="font-semibold">{format.format}</span>
										{#each [...format.costChips, ...format.effectChips] as chip, index (index)}
											<EffectChip {chip} />
										{/each}
									</span>
									<ProcedureButton
										label={format.label}
										signed={format.planned > 0}
										addable={format.addable}
										reason={format.planned > 0 ? null : format.reason}
										onsign={() => session.controller.addStep(step)}
										oncancel={() => session.controller.cancelStep(step)}
									/>
								</div>
							{/each}
						</div>
					{:else}
						{@const step = { kind: 'action', id: item.id } as const}
						<div class="mt-2 flex flex-wrap items-center justify-between gap-2">
							<span class="flex flex-wrap items-center gap-1 text-xs">
								{#each [...item.costChips, ...item.effectChips] as chip, index (index)}
									<EffectChip {chip} />
								{/each}
							</span>
							<ProcedureButton
								label="Signer"
								ariaLabel="Signer : {item.label}"
								subject={item.label}
								signed={item.planned > 0}
								addable={item.addable}
								reason={item.planned > 0 ? null : item.reason}
								onsign={() => session.controller.addStep(step)}
								oncancel={() => session.controller.cancelStep(step)}
							/>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		<p class="text-xs text-muted">Démarches sans temps, appliquées à la résolution du trimestre.</p>
	</div>
{/if}
