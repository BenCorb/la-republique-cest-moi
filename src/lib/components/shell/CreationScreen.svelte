<script lang="ts">
	import {
		Armchair,
		Briefcase,
		ChevronLeft,
		Clock,
		Coins,
		Compass,
		Castle,
		Crown,
		Dices,
		Gem,
		Factory,
		GraduationCap,
		Hammer,
		Hand,
		HandHeart,
		House,
		Landmark,
		Megaphone,
		MapPin,
		Newspaper,
		Play,
		School,
		Sprout,
		Target,
		UserRound
	} from '@lucide/svelte';
	import { initialsOf } from '#lib/components/common/avatar-ring.ts';
	import {
		agree,
		validateSeed,
		type CareerChoices,
		type Gender,
		type PlayerIdentity,
		type ProfileOptionView,
		type RegionOptionView,
		type StartingJobView
	} from '#lib/game/app/view-model.ts';
	import type { Challenge } from '#lib/game/leaderboard/index.ts';
	import GameShell from './GameShell.svelte';

	/**
	 * Création du personnage (P2-08, P3-17) : origine sociale et terrain
	 * d'engagement (ce qui a mené à la politique), chacun avec ses arbitrages de
	 * départ, puis région d'origine (P3-16) : le département et la
	 * commune, fictive, sont tirés au lancement. Départ à 30 ans (B-22). Aucun
	 * profil n'est présenté comme meilleur qu'un autre. Prénom, nom et accord
	 * (B-07) : proposés par un tirage seedé, modifiables, tirables à nouveau.
	 * Situation professionnelle (poste tiré, connu avant de valider), objectif de
	 * carrière et graine facultative (B-22).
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
		/** Poste de départ tiré pour ces choix (B-22), sur la graine saisie ou celle de la création. */
		offerJob: (choices: {
			seed?: string;
			origin: string;
			engagement: string;
			region: string;
		}) => StartingJobView | null;
		onStart: (choices: CareerChoices) => void;
		onCancel: () => void;
		/**
		 * Défi relevé (B-27) : graine, profil, situation et objectif imposés et
		 * verrouillés ; seuls le nom et l'accord restent au choix.
		 */
		challenge?: Challenge | null;
	}

	let {
		origins,
		engagements,
		regions,
		ambitions,
		defaults,
		suggest,
		offerJob,
		onStart,
		onCancel,
		challenge = null
	}: Props = $props();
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
	const initial = (() =>
		challenge
			? { origin: challenge.origin, engagement: challenge.engagement, region: challenge.region }
			: { ...defaults })();
	/** Profil imposé par un défi (B-27). */
	const locked = (() => challenge !== null)();
	/** Cartes non retenues d'un profil verrouillé : estompées. */
	const lockedClass = locked ? '[&_label:not(:has(:checked))]:opacity-45' : '';
	let origin = $state(initial.origin);
	let engagement = $state(initial.engagement);
	let region = $state(initial.region);
	/** Objectif de carrière (P3-38, B-22) : chaîne vide pour une carrière libre. */
	let ambition = $state((() => challenge?.ambition ?? '')());
	/** Situation professionnelle de départ (B-22). */
	let schedule = $state<'none' | 'half' | 'full'>((() => challenge?.startingJob ?? 'none')());
	/** Graine facultative (B-22) : vide, la partie en tire une au hasard. */
	let seedText = $state((() => challenge?.seed ?? '')());
	const seed = $derived(seedText.trim());
	const seedError = $derived(
		seed === '' ? null : (validateSeed(seed)?.replace('La seed', 'La graine') ?? null)
	);
	const job = $derived(
		offerJob({
			...(seed !== '' && seedError === null ? { seed } : {}),
			origin,
			engagement,
			region
		})
	);
	const jobSchedule = $derived(job?.schedules.find((entry) => entry.schedule === schedule) ?? null);
	const ambitionDetail = $derived(ambitions.find((entry) => entry.id === ambition));
	/** Icône d'un objectif de carrière, dans l'ordre du catalogue. */
	const GOAL_ICONS: Readonly<Record<string, typeof House>> = {
		'ambition.mayor_for_life': Landmark,
		'ambition.deputy': Hand,
		'ambition.minister': Briefcase,
		'ambition.matignon': Crown,
		'ambition.fortune': Coins,
		'ambition.clean_hands': Sprout
	};
	const FREE_CAREER = {
		id: '',
		label: 'Carrière libre',
		description: 'Pas de cap fixé : on verra bien où mène la route.'
	};
	const NO_JOB = {
		id: 'none',
		label: 'Sans emploi',
		description: 'Tout votre temps pour la politique, mais aucun salaire.'
	};
	const regionDetail = $derived(regions.find((entry) => entry.id === region));
	const originDetail = $derived(origins.find((entry) => entry.id === origin));
	const engagementDetail = $derived(engagements.find((entry) => entry.id === engagement));
	/** Une icône par origine et par terrain (audit visuel global) : les cartes se distinguent d'un coup d'œil. */
	const ORIGIN_ICONS: Readonly<Record<string, typeof House>> = {
		'origin.working_class': Hammer,
		'origin.middle_class': House,
		'origin.upper_class': Gem,
		'origin.political_dynasty': Castle
	};
	/** Couleur de famille de cartes la plus proche des premières cartes du terrain. */
	const TERRAIN: Readonly<Record<string, { theme: string; icon: typeof House }>> = {
		'engagement.union': { theme: 'field', icon: Megaphone },
		'engagement.association': { theme: 'personal', icon: HandHeart },
		'engagement.student': { theme: 'party', icon: GraduationCap },
		'engagement.public_service': { theme: 'institution', icon: School },
		'engagement.business': { theme: 'money', icon: Factory },
		'engagement.press': { theme: 'media', icon: Newspaper }
	};
	const fullName = $derived(`${firstName} ${lastName}`.trim() || 'Votre nom');
</script>

{#snippet choice(
	name: string,
	option: Pick<ProfileOptionView, 'id' | 'label' | 'description'>,
	kicker: string,
	theme: string,
	Icon: typeof House,
	checked: boolean,
	select: () => void
)}
	<label
		class="rc-card relative !h-auto min-h-[var(--size-card-h)] {checked
			? '!border-ink shadow-[0_0_0_2px_var(--color-ink)]'
			: ''} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
		style:--theme={theme}
	>
		<input
			type="radio"
			{name}
			value={option.id}
			{checked}
			onchange={select}
			class="absolute top-2 right-2 z-10 size-6 cursor-default appearance-none rounded-full border-2 border-surface bg-transparent checked:bg-ink checked:shadow-[0_0_0_2px_var(--color-surface)] focus:outline-none"
		/>
		<span class="rc-card__band">
			<span class="rc-ico"><Icon class="size-11" strokeWidth={1.6} aria-hidden="true" /></span>
		</span>
		<span class="rc-card__body gap-2">
			<span class="flex min-w-0 flex-col gap-0.5">
				<span class="rc-card__kicker">{kicker}</span>
				<span class="rc-card__title" lang="fr">{option.label}</span>
			</span>
			<span class="text-xs text-muted">{option.description}</span>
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
					Vous avez 30 ans au premier trimestre 2000, et quelques années d’économies. Aucun parcours
					n’est meilleur qu’un autre : ils mènent ailleurs.
				</p>
			</header>

			{#if challenge}
				<p class="rc-record !mt-0" data-testid="challenge-banner">
					<span class="flex min-w-0 flex-col gap-1">
						<b class="font-display text-lg">Défi : la même partie qu’un ami</b>
						<span class="text-[13px] text-muted">
							Graine, région, origine, terrain, situation et objectif sont ceux du défi. Choisissez
							seulement votre nom ; au bilan, comparez vos trimestres.
						</span>
					</span>
					<span class="font-mono text-xs text-muted">{challenge.seed}</span>
				</p>
			{/if}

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
									class="relative flex items-center px-4 text-sm font-semibold has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-primary"
								>
									<input
										type="radio"
										name="gender"
										{value}
										class="absolute inset-0 cursor-default appearance-none rounded-[inherit] focus:outline-none"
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

			<fieldset class="flex flex-col gap-2" disabled={locked}>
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

			<fieldset class="flex flex-col gap-3 {lockedClass}" disabled={locked}>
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
							ORIGIN_ICONS[option.id] ?? House,
							origin === option.id,
							() => (origin = option.id)
						)}
					{/each}
				</div>
			</fieldset>

			<fieldset class="flex flex-col gap-3 {lockedClass}" disabled={locked}>
				<legend class="contents">
					<span class="rc-section !mb-0">
						<span class="rc-section__title">Terrain d’engagement</span>
						<span class="rc-section__meta">Votre première cause donne vos premières cartes</span>
					</span>
				</legend>
				<div class="rc-hand">
					{#each engagements as option (option.id)}
						{@render choice(
							'engagement',
							option,
							'Terrain',
							`var(--color-cat-${TERRAIN[option.id]?.theme ?? 'other'})`,
							TERRAIN[option.id]?.icon ?? Compass,
							engagement === option.id,
							() => (engagement = option.id)
						)}
					{/each}
				</div>
			</fieldset>

			<fieldset
				class="flex flex-col gap-3 {lockedClass}"
				data-testid="starting-job"
				disabled={locked}
			>
				<legend class="contents">
					<span class="rc-section !mb-0">
						<span class="rc-section__title">Situation professionnelle</span>
						<span class="rc-section__meta">
							{#if job}
								Poste proposé : <b class="text-ink">{agree(job.label, gender)}</b>
							{:else}
								Aucun poste proposé à ce parcours
							{/if}
						</span>
					</span>
				</legend>
				<div class="rc-hand">
					{@render choice(
						'starting-job',
						NO_JOB,
						'Emploi',
						'var(--color-cat-personal)',
						Armchair,
						schedule === 'none',
						() => (schedule = 'none')
					)}
					{#if job}
						{#each job.schedules as entry (entry.schedule)}
							{@render choice(
								'starting-job',
								{
									id: entry.schedule,
									label: entry.label,
									description: `${entry.salary} nets par trimestre, ${entry.time} points de temps réservés chaque trimestre.`
								},
								`${entry.time} pts · ${entry.salary}`,
								'var(--color-cat-money)',
								entry.schedule === 'half' ? Clock : Briefcase,
								schedule === entry.schedule,
								() => (schedule = entry.schedule)
							)}
						{/each}
					{/if}
				</div>
				{#if job}
					<p class="max-w-[70ch] text-xs text-muted" data-testid="starting-job-offer">
						{agree(job.description, gender)} Poste tiré parmi les offres faites à votre parcours, sans
						préavis : il commence au premier trimestre. Vous pourrez démissionner ou changer d’emploi
						en cours de partie.
					</p>
				{/if}
			</fieldset>

			<fieldset class="flex flex-col gap-3 {lockedClass}" data-testid="ambitions" disabled={locked}>
				<legend class="contents">
					<span class="rc-section !mb-0">
						<span class="rc-section__title">Objectif de carrière</span>
						<span class="rc-section__meta">
							Sans avantage : le bilan dira en combien de trimestres vous l’atteignez, et la
							carrière peut continuer
						</span>
					</span>
				</legend>
				<div class="rc-hand">
					{@render choice(
						'ambition',
						FREE_CAREER,
						'Objectif',
						'var(--color-cat-other)',
						Compass,
						ambition === '',
						() => (ambition = '')
					)}
					{#each ambitions as option (option.id)}
						{@render choice(
							'ambition',
							{ ...option, label: agree(option.label, gender) },
							'Objectif',
							'var(--color-cat-institution)',
							GOAL_ICONS[option.id] ?? Target,
							ambition === option.id,
							() => (ambition = option.id)
						)}
					{/each}
				</div>
			</fieldset>

			<fieldset class="flex flex-col gap-2" disabled={locked}>
				<legend class="contents">
					<span class="rc-section !mb-0">
						<span class="rc-section__title">Graine</span>
						<span class="rc-section__meta">
							Facultative : la même graine et les mêmes choix redonnent la même partie
						</span>
					</span>
				</legend>
				<label class="flex flex-wrap items-center gap-3 text-[13px]">
					<span class="font-semibold">Graine</span>
					<input
						class="h-10 w-64 rounded-lg border border-line-strong bg-surface px-3 font-mono text-sm"
						data-testid="seed-input"
						maxlength={64}
						autocomplete="off"
						spellcheck="false"
						placeholder="Tirée au hasard"
						bind:value={seedText}
					/>
					{#if seedError}
						<span class="text-xs font-semibold text-danger" role="alert">{seedError}</span>
					{/if}
				</label>
			</fieldset>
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
						<MapPin class="size-3.5" aria-hidden="true" />30 ans · {regionDetail?.name ?? ''}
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
			<section class="flex flex-col gap-1.5" data-testid="departure-summary">
				<h3 class="rc-rubric !mt-0">Emploi et objectif</h3>
				<p class="text-[13px] leading-[18px]">
					{#if job && jobSchedule}
						{agree(job.label, gender)}, {jobSchedule.label.toLocaleLowerCase('fr')} :
						{jobSchedule.salary} par trimestre.
					{:else}
						Sans emploi.
					{/if}
				</p>
				<p class="text-[13px] leading-[18px]">
					{#if ambitionDetail}
						<b>Objectif : {agree(ambitionDetail.label, gender)}.</b>
						{ambitionDetail.description}
					{:else}
						Carrière libre, sans objectif fixé.
					{/if}
				</p>
			</section>
		</aside>
	</div>
	{#snippet status()}
		<button type="button" class="rc-btn rc-btn--ghost rc-btn--sm" onclick={onCancel}>
			<ChevronLeft class="size-4" aria-hidden="true" /> Accueil
		</button>
		<span class="flex-1"></span>
		<p class="hidden sm:block">
			{locked
				? 'Profil du défi · départ à 30 ans'
				: 'Tout est modifiable jusqu’ici · départ à 30 ans'}
		</p>
		<button
			type="button"
			class="rc-btn rc-btn--primary rc-btn--lg"
			disabled={seedError !== null}
			onclick={() =>
				onStart({
					origin,
					engagement,
					region,
					ambition: ambition === '' ? null : ambition,
					identity: { firstName, lastName, gender },
					startingJob: schedule === 'none' || !job ? null : schedule,
					seed: seed === '' ? null : seed
				})}
		>
			<Play class="size-4" aria-hidden="true" /> Commencer la carrière
		</button>
	{/snippet}
</GameShell>
