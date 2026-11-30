<script lang="ts">
	import EffectChip from '#lib/components/common/EffectChip.svelte';
	import ResourceIcon from '#lib/components/common/ResourceIcon.svelte';
	import { identityOf } from '#lib/components/common/identity.ts';
	import type { ChipView, FixedLineView } from '#lib/game/app/view-model.ts';

	/**
	 * « Fixe ce trimestre » (D-02), en livre de comptes (B-21, retour du créateur) :
	 * une ligne par poste, une colonne par ressource (icône en tête, montants alignés
	 * à droite en chiffres tabulaires, vert pour un gain, rouge pour une charge), une
	 * colonne « Autres » pour le reste, et le solde du trimestre en pied.
	 */
	interface Props {
		lines: readonly FixedLineView[];
		balance: readonly ChipView[];
	}

	let { lines, balance }: Props = $props();

	/** Colonnes : les ressources du solde, dans l'ordre de l'en-tête. */
	const columns = $derived(balance.map((chip) => chip.identity!));
	const others = $derived(
		lines.some((line) => line.chips.some((chip) => !columns.includes(chip.identity ?? '')))
	);

	/** Libellé principal et précision entre parenthèses finale (« Dotation du PS (…) »). */
	function split(label: string): { main: string; detail: string | null } {
		const match = /^(.*\S)\s*\(([^()]*)\)$/u.exec(label);
		return match ? { main: match[1]!, detail: match[2]! } : { main: label, detail: null };
	}

	const tone = {
		gain: 'text-positive',
		cost: 'text-danger',
		risk: 'text-warning',
		neutral: 'text-ink'
	};

	function cell(line: FixedLineView, column: string): ChipView | null {
		return line.chips.find((chip) => chip.identity === column) ?? null;
	}
</script>

<div class="flex flex-col gap-2" data-testid="fixed">
	{#if lines.length === 0}
		<p class="text-sm text-muted">Aucun revenu ni charge fixe ce trimestre.</p>
	{:else}
		<div class="rc-panel overflow-x-auto !p-0">
			<table class="w-full border-collapse text-sm leading-5">
				<caption class="sr-only">Revenus et charges fixes du trimestre</caption>
				<thead>
					<tr class="border-b-2 border-ink text-left">
						<th scope="col" class="rc-label px-4 py-2.5 text-muted">Poste</th>
						{#each columns as column (column)}
							{@const identity = identityOf(column)}
							<th scope="col" class="px-4 py-2.5 text-right whitespace-nowrap">
								<span class="rc-label inline-flex items-center gap-1.5 text-muted">
									<ResourceIcon identity={column} size="sm" />
									{identity?.label ?? column}
								</span>
							</th>
						{/each}
						{#if others}
							<th scope="col" class="rc-label px-4 py-2.5 text-right text-muted">Autres</th>
						{/if}
					</tr>
				</thead>
				<tbody>
					{#each lines as line (line.key)}
						{@const label = split(line.label)}
						<tr class="border-b border-line">
							<th scope="row" class="px-4 py-2 text-left font-normal">
								<span class="block text-ink">{label.main}</span>
								{#if label.detail}
									<span class="block text-xs text-muted">{label.detail}</span>
								{/if}
							</th>
							{#each columns as column (column)}
								{@const chip = cell(line, column)}
								<td
									class="px-4 py-2 text-right font-semibold whitespace-nowrap tabular-nums {chip
										? tone[chip.sense]
										: ''}"
								>
									{#if chip}
										<span aria-hidden="true">{chip.value}</span>
										<span class="sr-only">{chip.text}</span>
									{/if}
								</td>
							{/each}
							{#if others}
								<td class="px-4 py-2 text-right">
									<span class="inline-flex flex-wrap justify-end gap-1">
										{#each line.chips.filter((chip) => !columns.includes(chip.identity ?? '')) as chip, index (index)}
											<EffectChip {chip} />
										{/each}
									</span>
								</td>
							{/if}
						</tr>
					{/each}
				</tbody>
				<tfoot>
					<tr class="bg-sidebar" data-testid="fixed-balance">
						<th scope="row" class="px-4 py-2.5 text-left font-display font-bold text-ink">
							Solde du trimestre
						</th>
						{#each balance as chip (chip.identity)}
							<td
								class="px-4 py-2.5 text-right font-bold whitespace-nowrap tabular-nums {tone[
									chip.sense
								]}"
							>
								<span aria-hidden="true">{chip.value}</span>
								<span class="sr-only">{chip.text}</span>
							</td>
						{/each}
						{#if others}<td></td>{/if}
					</tr>
				</tfoot>
			</table>
		</div>
	{/if}
	<p class="text-xs text-muted">
		Revenus et charges certains du trimestre, hors actions du plan ; prélevés à la résolution.
	</p>
</div>
