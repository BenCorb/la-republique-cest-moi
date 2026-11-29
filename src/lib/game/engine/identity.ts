/**
 * Identité du joueur et accord grammatical (B-07, D-09).
 *
 * - Prénom, nom et accord (féminin ou masculin, sans option neutre) choisis à
 *   la création ; ce qui n'est pas saisi est tiré sur un PRNG dérivé de la seed
 *   (`seed#identite#N`), sans décaler aucun autre tirage de la partie.
 * - Les personnalités réelles exclues du catalogue ne sont jamais tirées.
 * - Les textes accordés notent les deux formes entre accolades, masculin puis
 *   féminin (`{élu|élue}`) ; la projection les résout d'après l'accord choisi.
 */
import {
	AGREEMENT_PATTERN,
	GENDERS,
	type Content,
	type Gender,
	type NameCatalog
} from '../content/types.ts';
import { createRng, nextInt, type RngState } from './random.ts';

export interface PlayerIdentity {
	readonly firstName: string;
	readonly lastName: string;
	readonly gender: Gender;
}

/** Longueur maximale d'un prénom ou d'un nom saisi. */
export const NAME_MAX_LENGTH = 40;

/**
 * Nom saisi nettoyé : sans les signes réservés aux textes (accolades, barre,
 * chevrons), espaces resserrés, longueur bornée ; chaîne vide si rien d'utile.
 */
export function normalizeName(text: string): string {
	return text
		.normalize('NFC')
		.replace(/[{}|<>]/gu, '')
		.replace(/\s+/gu, ' ')
		.trim()
		.slice(0, NAME_MAX_LENGTH)
		.trim();
}

export function fullName(identity: Pick<PlayerIdentity, 'firstName' | 'lastName'>): string {
	return `${identity.firstName} ${identity.lastName}`;
}

/** Clé de comparaison des noms : casse et forme Unicode ignorées. */
export function nameKey(text: string): string {
	return text.normalize('NFC').replace(/\s+/gu, ' ').trim().toLocaleLowerCase('fr');
}

/** Vrai si la combinaison désigne une personnalité réelle exclue du tirage. */
export function isExcludedName(firstName: string, lastName: string, names: NameCatalog): boolean {
	const last = nameKey(lastName);
	if (names.excluded.lastNames.some((entry) => nameKey(entry) === last)) return true;
	const full = nameKey(`${firstName} ${lastName}`);
	return names.excluded.fullNames.some((entry) => nameKey(entry) === full);
}

/** Tous les prénoms du catalogue, pour les personnages générés (féminins puis masculins). */
export function allFirstNames(names: NameCatalog): readonly string[] {
	return [...names.female, ...names.male];
}

/**
 * Tire un prénom et un nom ; une combinaison exclue (ou refusée par `accept`)
 * cède la place à la suivante, dans un ordre fixe. `null` si aucune ne convient.
 */
export function drawName(
	rng: RngState,
	firstNames: readonly string[],
	names: NameCatalog,
	accept: (candidate: string) => boolean = () => true
): { name: { firstName: string; lastName: string } | null; rng: RngState } {
	const firstDraw = nextInt(rng, 0, firstNames.length - 1);
	const lastDraw = nextInt(firstDraw.rng, 0, names.last.length - 1);
	const total = firstNames.length * names.last.length;
	for (let offset = 0; offset < total; offset += 1) {
		const index = (firstDraw.value * names.last.length + lastDraw.value + offset) % total;
		const firstName = firstNames[Math.floor(index / names.last.length)]!;
		const lastName = names.last[index % names.last.length]!;
		if (isExcludedName(firstName, lastName, names)) continue;
		if (accept(`${firstName} ${lastName}`))
			return { name: { firstName, lastName }, rng: lastDraw.rng };
	}
	return { name: null, rng: lastDraw.rng };
}

/**
 * Identité proposée à la création : tirage `attempt` (0 pour la première
 * proposition, puis 1, 2… à chaque nouveau tirage demandé). Sans accord
 * imposé, l'accord est tiré lui aussi.
 */
export function suggestIdentity(
	seed: string,
	attempt: number,
	gender: Gender | null,
	content: Content
): PlayerIdentity {
	let rng = createRng(`${seed}#identite#${attempt}`);
	let chosen = gender;
	if (chosen === null) {
		const draw = nextInt(rng, 0, GENDERS.length - 1);
		chosen = GENDERS[draw.value]!;
		rng = draw.rng;
	}
	const { names } = content.world;
	const drawn = drawName(rng, names[chosen], names).name;
	if (!drawn) throw new Error('Aucun nom disponible pour le joueur.');
	return { ...drawn, gender: chosen };
}

/** Identité demandée à la création ; les parties manquantes ou vides sont tirées. */
export interface IdentityRequest {
	readonly firstName?: string;
	readonly lastName?: string;
	readonly gender?: Gender;
}

/** Identité de départ : la saisie du joueur, complétée par la première proposition. */
export function resolveIdentity(
	seed: string,
	request: IdentityRequest | undefined,
	content: Content
): PlayerIdentity {
	const suggestion = suggestIdentity(seed, 0, request?.gender ?? null, content);
	return {
		firstName: normalizeName(request?.firstName ?? '') || suggestion.firstName,
		lastName: normalizeName(request?.lastName ?? '') || suggestion.lastName,
		gender: suggestion.gender
	};
}

/** Résout les accords `{masculin|féminin}` d'un texte. */
export function agree(text: string, gender: Gender): string {
	if (!text.includes('|')) return text;
	return text.replace(
		new RegExp(AGREEMENT_PATTERN, 'gu'),
		(_match, masculine: string, feminine: string) => (gender === 'female' ? feminine : masculine)
	);
}

/**
 * Résout les accords de toutes les chaînes d'une projection (objets simples et
 * tableaux) ; les autres valeurs sont gardées telles quelles.
 */
export function agreeDeep<T>(value: T, gender: Gender): T {
	if (typeof value === 'string') return agree(value, gender) as T;
	if (Array.isArray(value)) return value.map((item: unknown) => agreeDeep(item, gender)) as T;
	if (
		value !== null &&
		typeof value === 'object' &&
		Object.getPrototypeOf(value) === Object.prototype
	) {
		const result: Record<string, unknown> = {};
		for (const [key, item] of Object.entries(value)) result[key] = agreeDeep(item, gender);
		return result as T;
	}
	return value;
}
