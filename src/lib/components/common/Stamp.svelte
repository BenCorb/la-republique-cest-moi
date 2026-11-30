<script lang="ts">
	/**
	 * Tampon de catégorie (P3-26) : URGENT, CONFIDENTIEL, CAMPAGNE… posé sur une
	 * note de service. Le mot est écrit en toutes lettres ; légère rotation.
	 */
	interface Props {
		label: string;
		tone?: 'danger' | 'primary' | 'warning' | 'positive' | 'institution';
		/** Grand format (une de journal, lettre). */
		large?: boolean;
		/** Se pose avec un rebond à l'apparition (coupé sous prefers-reduced-motion). */
		land?: boolean;
	}

	let { label, tone = 'primary', large = false, land = false }: Props = $props();
	/** Classe de couleur `rc-stamp--*` (B-21) ; « primary » garde l'encre. */
	const TONE = {
		danger: 'rc-stamp--danger',
		primary: '',
		warning: 'rc-stamp--warning',
		positive: 'rc-stamp--positive',
		institution: 'rc-stamp--institution'
	} as const;
</script>

<span class="rc-stamp {TONE[tone]} {large ? 'rc-stamp--lg' : ''} {land ? 'rc-stamp--land' : ''}">
	{label}
</span>
