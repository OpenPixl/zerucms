/**
 * Écriture des fiches d'activité dans les sources (`src/content/activites/
 * <slug>/index.md` + `cover.jpg`) depuis le module « Activités » de l'espace
 * bénévoles. La publication (reconstruction du site) est faite par
 * `site-build.ts`, via `admin-publish.ts`.
 *
 * Tout est vérifié AVANT d'écrire, avec les règles du schéma de la collection
 * `activites` (`src/content.config.ts`, catégories `src/lib/categories.ts`,
 * gérées par `category-writer.ts`) :
 * une fiche qui ferait échouer le build est refusée avec un message clair.
 * Le texte suit les règles des actualités (`checkBody`) ; son HTML est
 * nettoyé à l'affichage (`renderActivity()` → `sanitizeNewsHtml()`).
 *
 * Le frontmatter est modifié en place (`yaml` Document) : les commentaires
 * d'un fichier écrit à la main sont conservés. L'adresse (nom du dossier) est
 * fixée à la création ; l'URL publique `/activites/<catégorie>/<slug>` change
 * donc seulement si la catégorie change. Ordre dans une catégorie : `order`
 * (1, 2, 3…), une nouvelle fiche ou une fiche qui change de catégorie se
 * place en dernier ; les flèches ↑/↓ du module renumérotent
 * (`activityOrderChanges` + `writeActivityOrder`, via `saveCatalogOrder`).
 *
 * Chaque modification se fait dans une transaction sur tout
 * `src/content/activites/` (`content-transaction.ts`).
 *
 * Entreprise : les fiches sont des **services** (`src/lib/offre.ts`), adresse
 * `/services/<slug>`, catégorie facultative, tarif (`src/lib/tarif.ts`). Les
 * champs de l'autre type de structure sont gardés tels quels.
 *
 * Code serveur uniquement.
 */

import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Document, parseDocument } from 'yaml';
import { TYPES_ACTIVITE_INSCRIPTION } from './grist-asso/choices';
import { categories } from './categories';
import type { Bloc } from './blocs';
import { BLOC_PHOTO_ERREUR, BlocPhotoError, ecrireBlocPhotos, marqueursSansBloc, preparerBlocs } from './bloc-writer';
import { contentTransaction, type Applied } from './content-transaction';
import { ficheHref, OFFRE, OFFRE_DOSSIER, SERVICES } from './offre';
import { lirePrix, problemesTarif } from './tarif';
import { checkBody, COVER_ERROR, siteRoot, slugify, writeCover, type CoverChange } from './news-writer';

export type { Applied, CoverChange };

/** Nom de dossier (= dernier segment de l'URL). `ordre` et `categories` sont pris par des routes du module. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_MAX = 60;
const RESERVED_SLUGS = new Set(['ordre', 'categories']);
const BODY_MAX = 200 * 1024;
/** `cover:` acceptable : un fichier du dossier (`./cover.jpg`). */
const COVER_FIELD = /^\.\/[\w.-]+$/;

export interface ActivityInput {
	/** Création seulement (déduit du titre s'il est vide) ; ignoré en modification. */
	slug: string;
	title: string;
	excerpt: string;
	category: string;
	isPublish: boolean;
	level: string;
	/** Bouton « S'inscrire » affiché (`inscription: false` sinon). */
	inscription: boolean;
	/** Noms `Activite.Nom` dans Grist, un par entrée ; `*` final = préfixe. */
	activiteGrist: string[];
	/** `Activite.Type` dans Grist (cf. `TYPES_ACTIVITE_INSCRIPTION`), vide = aucun. */
	typeGrist: string;
	/** Services (`src/lib/tarif.ts`) ; tarif vide = aucun affiché, `prix` `null` = aucun. */
	tarif: string;
	prix: number | null;
	unite: string;
	duree: string;
	/** Bouton « Demander un devis » affiché (`devis: false` sinon). */
	devis: boolean;
	imageCredit: string;
	body: string;
	/** Blocs placés dans le texte (`[[bloc:<id>]]`), cf. `src/lib/bloc-writer.ts`. */
	blocs: Record<string, unknown>;
	/** Photos des blocs fournies avec la fiche, sous la valeur du champ qui les cite. */
	photos?: Record<string, unknown>;
}

export interface ActivitySource extends ActivityInput {
	slug: string;
	order: number;
	/** `cover:` actuel (`./cover.jpg`) ou `null`. */
	cover: string | null;
}

/** `src/content/activites/`, ou `src/content/services/` pour une entreprise. */
export function activitesSourceDir(): string {
	return join(siteRoot(), 'src', 'content', OFFRE_DOSSIER);
}

// --- Lecture ---------------------------------------------------------------

function splitFile(text: string): { yaml: string; body: string } {
	const clean = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
	const match = clean.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
	return { yaml: match ? match[1] : '', body: (match ? clean.slice(match[0].length) : clean).trim() };
}

function toSource(slug: string, data: Record<string, unknown>, body: string): ActivitySource {
	const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
	const grist = data.activiteGrist;
	return {
		slug,
		title: str(data.title),
		excerpt: str(data.excerpt),
		category: str(data.category),
		isPublish: data.isPublish !== false,
		level: str(data.level),
		inscription: data.inscription !== false,
		activiteGrist: (Array.isArray(grist) ? grist : grist ? [grist] : []).map(String),
		typeGrist: str(data.typeGrist),
		tarif: str(data.tarif),
		prix: typeof data.prix === 'number' ? data.prix : null,
		unite: str(data.unite),
		duree: str(data.duree),
		devis: data.devis !== false,
		imageCredit: str(data.imageCredit),
		body,
		blocs: data.blocs && typeof data.blocs === 'object' && !Array.isArray(data.blocs) ? (data.blocs as Record<string, unknown>) : {},
		order: typeof data.order === 'number' ? data.order : 999,
		cover: typeof data.cover === 'string' && COVER_FIELD.test(data.cover) ? data.cover : null,
	};
}

async function readSourceFile(slug: string): Promise<{ doc: Document; body: string } | null> {
	if (!SLUG.test(slug)) return null;
	let text: string;
	try {
		text = await readFile(join(activitesSourceDir(), slug, 'index.md'), 'utf8');
	} catch {
		return null;
	}
	const { yaml, body } = splitFile(text);
	return { doc: parseDocument(yaml), body };
}

function docData(doc: Document): Record<string, unknown> {
	try {
		const data = doc.toJS();
		return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
	} catch {
		// En-tête illisible : champs vides, la personne les corrige.
		return {};
	}
}

/** Fiche telle qu'elle est dans les sources (formulaire d'édition). Lecture tolérante. */
export async function readActivitySource(slug: string): Promise<ActivitySource | null> {
	const file = await readSourceFile(slug);
	return file ? toSource(slug, docData(file.doc), file.body) : null;
}

/** Toutes les fiches des sources, brouillons compris. */
export async function listActivitySources(): Promise<ActivitySource[]> {
	let names: string[];
	try {
		names = await readdir(activitesSourceDir());
	} catch {
		return [];
	}
	const sources = await Promise.all(names.filter((n) => SLUG.test(n)).map((n) => readActivitySource(n)));
	return sources
		.filter((s): s is ActivitySource => Boolean(s))
		.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

// --- Validation ------------------------------------------------------------

/** Contrôles du schéma ; renvoie les problèmes trouvés (vide = valide). */
function validate(input: ActivityInput): string[] {
	const errors: string[] = [];
	if (!input.title.trim()) errors.push('Le titre est obligatoire.');
	if (!input.excerpt.trim()) errors.push('Le résumé est obligatoire (affiché sur les cartes).');
	if (!(SERVICES && !input.category) && !categories.some((c) => c.slug === input.category)) errors.push('Choisissez une catégorie.');
	if (SERVICES) errors.push(...problemesTarif(input));
	if (input.typeGrist && !(TYPES_ACTIVITE_INSCRIPTION as readonly string[]).includes(input.typeGrist)) {
		errors.push(`Type Grist inconnu (attendu : ${TYPES_ACTIVITE_INSCRIPTION.join(', ')}).`);
	}
	if (!input.body.trim()) errors.push('Le texte de la fiche est obligatoire.');
	else if (Buffer.byteLength(input.body) > BODY_MAX) errors.push('Le texte est trop long (200 Ko max).');
	else errors.push(...checkBody(input.body));
	return errors;
}

/** Champs du formulaire posés sur le frontmatter ; un champ facultatif vide est retiré. */
function applyFields(doc: Document, input: ActivityInput, extra: { order: number; cover: string | undefined; blocs: Record<string, Bloc> }): void {
	const setOrDelete = (key: string, value: unknown) => {
		const vide = value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0;
		if (value === undefined || value === '' || vide || (Array.isArray(value) && value.length === 0)) doc.delete(key);
		else doc.set(key, value);
	};
	doc.set('title', input.title.trim());
	doc.set('isPublish', input.isPublish);
	doc.set('excerpt', input.excerpt.trim());
	setOrDelete('category', input.category);
	setOrDelete('level', input.level.trim());
	doc.set('order', extra.order);
	setOrDelete('inscription', input.inscription ? undefined : false);
	const grist = input.activiteGrist.map((n) => n.trim()).filter(Boolean);
	setOrDelete('activiteGrist', grist.length === 1 ? grist[0] : grist);
	setOrDelete('typeGrist', input.typeGrist);
	setOrDelete('tarif', input.tarif);
	// Prix et unité seulement avec un tarif affiché.
	setOrDelete('prix', !input.tarif || input.tarif === 'devis' ? undefined : (input.prix ?? undefined));
	setOrDelete('unite', input.tarif ? input.unite.trim() : '');
	setOrDelete('duree', input.duree.trim());
	setOrDelete('devis', input.devis ? undefined : false);
	setOrDelete('cover', extra.cover);
	setOrDelete('imageCredit', input.imageCredit.trim());
	setOrDelete('blocs', extra.blocs);
}

function newDocument(): Document {
	return new Document({});
}

function serialize(doc: Document, body: string): string {
	const yaml = doc.toString({ defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN', lineWidth: 0 });
	return `---\n${yaml}---\n\n${body.trim()}\n`;
}

/** Ordre « en dernier » dans une catégorie. */
async function nextOrder(category: string, except?: string): Promise<number> {
	const orders = (await listActivitySources()).filter((s) => s.category === category && s.slug !== except).map((s) => s.order);
	return orders.length ? Math.max(...orders.filter((o) => o < 999), 0) + 1 : 1;
}

class CoverError extends Error {}

async function applyCover(dir: string, current: string | null, change: CoverChange): Promise<string | undefined> {
	let cover = current ?? undefined;
	if (change.action !== 'keep' && cover) await rm(join(dir, cover), { force: true });
	if (change.action === 'remove') cover = undefined;
	if (change.action === 'replace') {
		await writeCover(dir, change.data).catch(() => {
			throw new CoverError();
		});
		cover = './cover.jpg';
	}
	return cover;
}

/** Transaction sur tout le dossier des fiches (fiches et `_categories.yaml`). */
export function activitiesTransaction(mutate: (root: string) => Promise<void>): Promise<Applied> {
	return contentTransaction(activitesSourceDir(), OFFRE_DOSSIER, mutate);
}

// --- Écriture --------------------------------------------------------------

export type ActivityResult = { slug?: string; title?: string; href?: string; applied?: Applied; errors: string[] };

/** Crée (`currentSlug` null) ou modifie une fiche. */
export async function saveActivity(input: ActivityInput, currentSlug: string | null, coverChange: CoverChange): Promise<ActivityResult> {
	const errors = validate(input);
	const current = currentSlug ? await readSourceFile(currentSlug) : null;
	if (currentSlug && !current) return { errors: [`${OFFRE.introuvable} dans les sources.`] };

	let slug = currentSlug ?? '';
	if (!currentSlug) {
		slug = (input.slug.trim() || slugify(input.title)).slice(0, SLUG_MAX).replace(/-+$/, '');
		if (!SLUG.test(slug)) errors.push('Adresse invalide : minuscules, chiffres et tirets seulement (ex. atelier-photo).');
		else if (RESERVED_SLUGS.has(slug)) errors.push(`L'adresse « ${slug} » est réservée : choisissez-en une autre.`);
		else if (await readSourceFile(slug)) errors.push(`${SERVICES ? 'Un service' : 'Une activité'} utilise déjà l'adresse « ${slug} ».`);
	}
	const prepares = await preparerBlocs(input.blocs ?? {}, input.photos ?? {}, currentSlug ? join(activitesSourceDir(), currentSlug) : null);
	errors.push(...prepares.errors);
	const manquants = marqueursSansBloc(input.body, input.blocs ?? {});
	if (manquants) errors.push(manquants);
	if (errors.length) return { errors };

	const before = current ? toSource(slug, docData(current.doc), current.body) : null;
	// Nouvelle fiche ou changement de catégorie : en dernière position.
	const order = before && before.category === input.category ? before.order : await nextOrder(input.category, slug);

	let applied: Applied;
	try {
		applied = await activitiesTransaction(async (root) => {
			const dir = join(root, slug);
			await mkdir(dir, { recursive: true });
			const cover = await applyCover(dir, before?.cover ?? null, coverChange);
			await ecrireBlocPhotos(dir, prepares.photos, prepares.blocs);
			const doc = current?.doc ?? newDocument();
			applyFields(doc, input, { order, cover, blocs: prepares.blocs });
			await writeFile(join(dir, 'index.md'), serialize(doc, input.body), 'utf8');
		});
	} catch (err) {
		if (err instanceof CoverError) return { errors: [COVER_ERROR] };
		if (err instanceof BlocPhotoError) return { errors: [BLOC_PHOTO_ERREUR] };
		throw err;
	}
	return { slug, title: input.title.trim(), href: ficheHref(input.category, slug), applied, errors: [] };
}

/** Supprime une fiche (dossier entier, photo comprise). */
export async function deleteActivity(slug: string): Promise<ActivityResult> {
	const current = await readActivitySource(slug);
	if (!current) return { errors: [`${OFFRE.introuvable} dans les sources (${SERVICES ? 'déjà supprimé' : 'déjà supprimée'} ?).`] };
	const applied = await activitiesTransaction((root) => rm(join(root, slug), { recursive: true, force: true }));
	return { slug, title: current.title || slug, applied, errors: [] };
}

export type OrderChange = { slug: string; order: number };

/**
 * Nouvel ordre des fiches d'une ou plusieurs catégories : `{ <catégorie>:
 * [slugs…] }`, chaque liste devant contenir exactement les fiches de la
 * catégorie. Rend les fiches à renuméroter (1, 2, 3…), seulement celles dont
 * le rang change ; l'écriture se fait par `writeActivityOrder()` dans une
 * transaction (`saveCatalogOrder()`, `category-writer.ts`).
 */
export async function activityOrderChanges(levels: Record<string, string[]>): Promise<{ changes: OrderChange[]; errors: string[] }> {
	const sources = await listActivitySources();
	const changes: OrderChange[] = [];
	for (const [category, slugs] of Object.entries(levels)) {
		const expected = sources.filter((s) => s.category === category).map((s) => s.slug);
		if (!(SERVICES && category === '') && !categories.some((c) => c.slug === category)) return { changes: [], errors: [`Catégorie inconnue : ${category}.`] };
		if (slugs.length !== expected.length || new Set(slugs).size !== slugs.length || slugs.some((s) => !expected.includes(s))) {
			return { changes: [], errors: ['La liste a changé entre-temps : rechargez le module puis recommencez.'] };
		}
		slugs.forEach((slug, i) => {
			if (sources.find((s) => s.slug === slug)!.order !== i + 1) changes.push({ slug, order: i + 1 });
		});
	}
	return { changes, errors: [] };
}

/** Écrit les nouveaux rangs (`order:`) dans `root` (dossier de la transaction). */
export async function writeActivityOrder(root: string, changes: OrderChange[]): Promise<void> {
	for (const { slug, order } of changes) {
		const file = await readSourceFile(slug);
		if (!file) continue;
		file.doc.set('order', order);
		await writeFile(join(root, slug, 'index.md'), serialize(file.doc, file.body), 'utf8');
	}
}

/** Corps JSON du formulaire → `ActivityInput` (types forcés, rien n'est validé ici). */
export function readActivityInput(raw: unknown): ActivityInput {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const text = (k: string) => (typeof r[k] === 'string' ? (r[k] as string) : '');
	return {
		slug: text('slug'),
		title: text('title'),
		excerpt: text('excerpt'),
		category: text('category'),
		isPublish: r.isPublish !== false,
		level: text('level'),
		inscription: r.inscription !== false,
		activiteGrist: Array.isArray(r.activiteGrist) ? r.activiteGrist.map(String) : [],
		typeGrist: text('typeGrist'),
		tarif: text('tarif'),
		prix: lirePrix(r.prix),
		unite: text('unite'),
		duree: text('duree'),
		devis: r.devis !== false,
		imageCredit: text('imageCredit'),
		body: text('body').replace(/\r\n?/g, '\n'),
		blocs: r.blocs && typeof r.blocs === 'object' && !Array.isArray(r.blocs) ? (r.blocs as Record<string, unknown>) : {},
		photos: r.photos && typeof r.photos === 'object' && !Array.isArray(r.photos) ? (r.photos as Record<string, unknown>) : {},
	};
}
