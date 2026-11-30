<script lang="ts">
	import Tip from '#lib/components/common/Tip.svelte';
	import { tip } from '#lib/components/common/tip.ts';
	import { ChevronLeft, Dices, Footprints, House, MapPin, Play, UserRound } from '@lucide/svelte';
	import { initialsOf } from '#lib/components/common/avatar-ring.ts';
	import type {
		Gender,
		PlayerIdentity,
		ProfileOptionView,
		RegionOptionView
	} from '#lib/game/app/view-model.ts';
	import GameShell from './GameShell.svelte';

	/**
	 * Création du personnage (P2-08, P3-17) : origine sociale et terrain
	 * d'engagement (ce qui a mené à la politique), chacun avec ses arbitrages de
	 * départ, puis région d'origine (P3-16) : le département et la
	 * commune, fictive, sont tirés au lancement. L'âge reste fixé à 25 ans. Aucun
	 * profil n'est présenté comme meilleur qu'un autre. Prénom, nom et accord
	 * (B-07) : proposés par un tirage seedé, modifiables, tirables à nouveau.
	 * Gabarit B-21 : choix en cartes, « Votre point de départ » en colonne droite.
	 */
	interface Props {
		origins: readonly ProfileOptionView[];
		engagements: readonly ProfileOptionView[];
		regions: readonly RegionOptionView[];
		defaults: { readonly origin: string; readonly engagement: string; readonly region: string };
		ambitions: readonly {
			readonly id: string;
			readonly label: string;
			readonly description: string;
		}[];
		/** Nom proposé : tirage `attempt`, à l'accord donné (tiré lui aussi si `null`). */
		suggest: (attempt: number, gender: Gender | null) => PlayerIdentity;
		onStart: (
			origin: string,
			engagement: string,
			region: string,
			ambition: string | null,
			identity: PlayerIdentity
		) => void;
		onCancel: () => void;
	}

	let { origins, engagements, regions, ambitions, defaults, suggest, onStart, onCancel }: Props =
		$props();
	/** Longueur maximale d'un prénom ou d'un nom (moteur : `NAME_MAX_LENGTH`). */
	const NAME_MAX = 40;
	// Première proposition tirée à l'ouverture de l'écran.
	const proposed = (() => suggest(0, null))();
	let attempt = 0;
	let drawn = proposed;
	let firstName = $state(proposed.firstName);
	let lastName = $state(proposed.lastName);
	let gender = $state<Gender>(proposed.gender);

	/** Nouveau tirage complet, à l'accord choisi. */
	function redraw(): void {
		attempt += 1;
		drawn = suggest(attempt, gender);
		firstName = drawn.firstName;
		lastName = drawn.lastName;
	}

	/** Changement d'accord : un prénom tiré et non modifié suit l'accord. */
	function changeGender(next: Gender): void {
		gender = next;
		if (firstName !== drawn.firstName) return;
		attempt += 1;
		drawn = { ...suggest(attempt, next), lastName: drawn.lastName };
		firstName = drawn.firstName;
	}
	// Valeurs de départ figées à l'ouverture de l'écran ; le joueur les modifie ensuite.
	const initial = (() => ({ ...defaults }))();
	let origin = $state(initial.origin);
	let engagement = $state(initial.engagement);
	let region = $state(initial.region);
	/** Ambition de départ (P3-38), facultative : chaîne vide pour « aucune ». */
	let ambition = $state('');
	const regionDetail = $derived(regions.find((entry) => entry.id === region));
	const originDetail = $derived(origins.find((entry) => entry.id === origin));
	const engagementDetail = $derived(engagements.find((entry) => entry.id === engagement));
	/** Couleurs des terrains, dans l'ordre du catalogue (identité seule, sans hiérarchie). */
	const TERRAIN = ['field', 'party', 'media', 'money', 'justice', 'personal', 'institution'];
	const fullName = $derived(`${firstName} ${lastName}`.trim() || 'Votre nom');
</script>

{#snippet choice(
	name: string,
	option: ProfileOptionView,
	kicker: string,
	theme: string,
	Icon: typeof House,
	checked: boolean,
	select: () => void
)}
	<label
		class="rc-card relative cursor-pointer {checked
			? '!border-ink shadow-[0_0_0_2px_var(--color-ink)]'
			: ''} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
		style:--theme={theme}
		use:tip={option.description}
	>
		<input
			type="radio"
			{name}
			value={option.id}
			{checked}
			onchange={select}
			class="absolute top-2 right-2 z-10 size-6 cursor-pointer appearance-none rounded-full border-2 border-surface bg-transparent checked:bg-ink checked:shadow-[0_0_0_2px_var(--color-surface)] focus:outline-none"
		/>
		<span class="rc-card__band">
			<span class="rc-ico"><Icon class="size-11" strokeWidth={1.6} aria-hidden="true" /></span>
		</span>
		<span class="rc-card__body">
			<span class="flex min-w-0 flex-col gap-0.5">
				<span class="rc-card__kicker">{kicker}</span>
				<span class="rc-card__title" lang="fr">{option.label}</span>
			</span>
			<span class="line-clamp-3 text-xs text-muted">{option.description}</span>
		</span>
	</label>
{/snippet}

<GameShell subtitle="Nouvelle carrière">
	<div class="grid min-h-full lg:grid-cols-[minmax(0,1fr)_300px]">
		<div class="flex min-w-0 flex-col gap-6 px-6 py-6 xl:px-8">
			<header class="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-3">
				<h2 id="creation-titre" class="rc-screenhead__title flex items-center gap-2">
					<UserRound class="size-6" aria-hidden="true" /> Qui êtes-vous ?
				</h2>
				<p class="max-w-[60ch] text-[13px] text-muted">
					Vous avez 25 ans au premier trimestre 2000. Aucun parcours n’est meilleur qu’un autre :
					ils mènent ailleurs.
				</p>
			</header>

			<fieldset class="flex flex-col gap-3" data-testid="identity">
				<legend class="sr-only">Nom</legend>
				<div class="flex flex-wrap items-end gap-3">
					<label class="flex flex-col gap-1 text-[13px]">
						<span class="font-semibold">Prénom</span>
						<input
							class="h-10 w-48 rounded-lg border border-line-strong bg-surface px-3 text-sm"
							data-testid="first-name"
							maxlength={NAME_MAX}
							autocomplete="off"
							bind:value={firstName}
						/>
					</label>
					<label class="flex flex-col gap-1 text-[13px]">
						<span class="font-semibold">Nom</span>
						<input
							class="h-10 w-48 rounded-lg border border-line-strong bg-surface px-3 text-sm"
							data-testid="last-name"
							maxlength={NAME_MAX}
							autocomplete="off"
							bind:value={lastName}
						/>
					</label>
					<button
						type="button"
						class="rc-btn rc-btn--secondary h-10"
						data-testid="redraw-name"
						onclick={redraw}
					>
						<Dices class="size-4" aria-hidden="true" /> Tirer un autre nom
					</button>
					<div class="flex flex-col gap-1 text-[13px]">
						<span class="font-semibold" id="accord-titre">Accord</span>
						<div
							class="flex h-10 overflow-hidden rounded-lg border border-line-strong bg-surface"
							role="radiogroup"
							aria-labelledby="accord-titre"
						>
							{#each [['female', 'Féminin'], ['male', 'Masculin']] as const as [value, label] (value)}
								<label
									class="relative flex cursor-pointer items-center px-4 text-sm font-semibold has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-primary"
								>
									<input
										type="radio"
										name="gender"
										{value}
										class="absolute inset-0 cursor-pointer appearance-none rounded-[inherit] focus:outline-none"
										checked={gender === value}
										onchange={() => changeGender(value)}
									/>
									{label}
								</label>
							{/each}
						</div>
					</div>
				</div>
				<p class="text-xs text-muted">
					Les textes du jeu s’accordent au féminin ou au masculin. Un champ laissé vide est tiré au
					hasard.
				</p>
			</fieldset>

			<fieldset class="flex flex-col gap-2">
				<legend class="contents">
					<span class="rc-section !mb-0">
						<span class="rc-section__title">Région d’origine</span>
						<span class="rc-section__meta">
							Département, commune et caractère tirés au lancement
						</span>
					</span>
				</legend>
				<label class="flex flex-wrap items-center gap-3 text-[13px]">
					<span class="font-semibold">Région</span>
					<select
						class="h-10 rounded-full border border-line-strong bg-surface px-4 text-sm font-semibold"
						bind:value={region}
					>
						{#each regions as option (option.id)}
							<option value={option.id}>{option.name}</option>
						{/each}
					</select>
					{#if regionDetail}
						<span class="text-xs text-muted" data-testid="region-departments">
							Départements : {regionDetail.departments}
						</span>
					{/if}
				</label>
			</fieldset>

			<fieldset class="flex flex-col gap-3">
				<legend class="contents">
					<span class="rc-section !mb-0">
						<span class="rc-section__title">Origine</span>
						<span class="rc-section__meta">Ce que vous apportez, et ce qui vous manque</span>
					</span>
				</legend>
				<div class="rc-hand">
					{#each origins as option (option.id)}
						{@render choice(
							'origin',
							option,
							'Origine',
							'var(--color-cat-personal)',
							House,
							origin === option.id,
							() => (origin = option.id)
						)}
					{/each}
				</div>
			</fieldset>

			<fieldset class="flex flex-col gap-3">
				<legend class="contents">
					<span class="rc-section !mb-0">
						<span class="rc-section__title">Terrain d’engagement</span>
						<span class="rc-section__meta">Votre première cause donne vos premières cartes</span>
					</span>
				</legend>
				<div class="rc-hand">
					{#each engagements as option, index (option.id)}
						{@render choice(
							'engagement',
							option,
							'Terrain',
							`var(--color-cat-${TERRAIN[index % TERRAIN.length]})`,
							Footprints,
							engagement === option.id,
							() => (engagement = option.id)
						)}
					{/each}
				</div>
			</fieldset>

			{#if ambitions.length > 0}
				<fieldset class="flex flex-col gap-3" data-testid="ambitions">
					<legend class="contents">
						<span class="rc-section !mb-0">
							<span class="rc-section__title">Ambition</span>
							<span class="rc-section__meta">
								Facultative : un cap sans aucun avantage, rappelé au dossier et jugé au bilan
							</span>
						</span>
					</legend>
					<div class="flex flex-wrap gap-2">
						<label
							class="rc-pickchip relative cursor-pointer has-[:checked]:border-2 has-[:checked]:border-primary"
						>
							<input
								type="radio"
								name="ambition"
								value=""
								class="absolute inset-0 cursor-pointer appearance-none rounded-[inherit] focus:outline-none"
								bind:group={ambition}
							/>
							Aucune, on verra bien
						</label>
						{#each ambitions as option (option.id)}
							<label
								class="rc-pickchip relative cursor-pointer has-[:checked]:border-2 has-[:checked]:border-primary"
							>
								<input
									type="radio"
									name="ambition"
									value={option.id}
									class="absolute inset-0 cursor-pointer appearance-none rounded-[inherit] focus:outline-none"
									bind:group={ambition}
								/>
								{option.label}
								<Tip text={option.description} mark="icon" class="relative z-10">
									<span class="sr-only">En savoir plus</span>
								</Tip>
							</label>
						{/each}
					</div>
				</fieldset>
			{/if}
		</div>

		<!-- Point de départ : ce que les choix donnent, en clair. -->
		<aside
			class="flex flex-col gap-4 border-l border-line bg-sidebar p-4 lg:sticky lg:top-0 lg:max-h-full lg:overflow-y-auto"
			aria-labelledby="depart-titre"
		>
			<h2 id="depart-titre" class="rc-section__title">Votre point de départ</h2>
			<div class="flex items-center gap-3">
				<span class="rc-medal rc-medal--lg" style:--theme="var(--color-ink)" aria-hidden="true">
					{initialsOf(fullName)}
				</span>
				<span class="min-w-0">
					<b class="block truncate font-display text-lg">{fullName}</b>
					<span class="flex items-center gap-1 text-[13px] text-muted">
						<MapPin class="size-3.5" aria-hidden="true" />25 ans · {regionDetail?.name ?? ''}
					</span>
				</span>
			</div>
			{#if originDetail}
				<section class="flex flex-col gap-1.5">
					<h3 class="rc-rubric !mt-0">{originDetail.label}</h3>
					<p class="text-[13px] leading-[18px]">{originDetail.description}</p>
					{#if originDetail.effects.length > 0}
						<p class="text-xs font-semibold">{originDetail.effects.join(' · ')}</p>
					{/if}
					{#if originDetail.lasting.length > 0}
						<p class="text-xs text-muted" data-testid="origin-lasting">
							Dans la durée : {originDetail.lasting.join(' · ')}
						</p>
					{/if}
				</section>
			{/if}
			{#if engagementDetail}
				<section class="flex flex-col gap-1.5">
					<h3 class="rc-rubric !mt-0">{engagementDetail.label}</h3>
					<p class="text-[13px] leading-[18px]">{engagementDetail.description}</p>
					{#if engagementDetail.effects.length > 0}
						<p class="text-xs font-semibold">{engagementDetail.effects.join(' · ')}</p>
					{/if}
					{#if engagementDetail.actions.length > 0}
						<div class="flex flex-col gap-1" data-testid="engagement-actions">
							<span class="text-xs text-muted">Premières cartes :</span>
							<ul class="flex flex-wrap gap-1.5">
								{#each engagementDetail.actions as action (action)}
									<li
										class="rounded-md border border-line bg-surface px-2 py-1 font-display text-xs font-bold"
									>
										{action}
									</li>
								{/each}
							</ul>
						</div>
					{/if}
				</section>
			{/if}
		</aside>
	</div>
	{#snippet status()}
		<button type="button" class="rc-btn rc-btn--ghost rc-btn--sm" onclick={onCancel}>
			<ChevronLeft class="size-4" aria-hidden="true" /> Accueil
		</button>
		<span class="flex-1"></span>
		<p class="hidden sm:block">
			Tout est modifiable jusqu’ici · l’âge de départ reste fixé à 25 ans
		</p>
		<button
			type="button"
			class="rc-btn rc-btn--primary rc-btn--lg"
			onclick={() =>
				onStart(origin, engagement, region, ambition === '' ? null : ambition, {
					firstName,
					lastName,
					gender
				})}
		>
			<Play class="size-4" aria-hidden="true" /> Commencer la carrière
		</button>
	{/snippet}
</GameShell>
