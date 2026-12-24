/**
 * Écriture des membres et de leurs groupes dans les sources
 * (`src/content/membres/<slug>/index.md` + `cover.jpg`, `logo.webp` ;
 * `_groupes.yaml`) depuis le module « Membres ». La publication est faite par
 * `site-build.ts`, via `admin-publish.ts`.
 *
 * Mêmes principes que les activités (`src/lib/activity-writer.ts`) : tout est
 * vérifié avant d'écrire, avec les règles du build (`schema.ts`) ; en-tête
 * modifié en place (commentaires gardés) ; adresse fixée à la création ;
 * nouveau membre ou changement de groupe = dernière position ; transaction
 * sur tout `src/content/membres/`.
 *
 * Code serveur uniquement.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { Document, parseDocument } from 'yaml';
import { SOCIAL_NETWORKS } from '../../../lib/association';
import type { Bloc } from '../../../lib/blocs';
import { BLOC_PHOTO_ERREUR, BlocPhotoError, ecrireBlocPhotos, marqueursSansBloc, preparerBlocs } from '../../../lib/bloc-writer';
import { contentTransaction, type Applied } from '../../../lib/content-transaction';
import { checkBody, COVER_ERROR, siteRoot, slugify, type CoverChange } from '../../../lib/news-writer';
import { membreHref } from '../index';
import { GROUPE_LABEL_MAX, GROUPE_SLUG, parseGroupes, type Groupe } from './groupes';
import { membreFields } from './schema';
import { SANS_GROUPE, type InfoMembre, type MembreSaisie, type MembreSource } from './types';

export type { Applied, CoverChange };

const SLUG = GROUPE_SLUG;
const SLUG_MAX = 60;
/** Pris par des routes du module (`/api/admin/membres/ordre`…). */
const RESERVES = new Set(['ordre', 'groupes', 'adherents']);
const TEXTE_MAX = 200 * 1024;
const FICHIER_IMAGE = /^\.\/[\w.-]+$/;
const GROUPES = '_groupes.yaml';

/** Champ de l'en-tête → nom affiché dans les messages d'erreur. */
const LIBELLES: Record<string, string> = {
	nom: 'Nom',
	accroche: 'Accroche',
	contact: 'Personne à contacter',
	adresse: 'Adresse postale',
	email: 'E-mail',
	telephone: 'Téléphone',
	site: 'Site web',
	infos: 'Informations complémentaires',
	imageCredit: 'Crédit photo',
};

export function membresSourceDir(): string {
	return join(siteRoot(), 'src', 'content', 'membres');
}

async function transaction(mutate: (root: string) => Promise<void>): Promise<Applied> {
	await mkdir(membresSourceDir(), { recursive: true }); // premier membre du site
	return contentTransaction(membresSourceDir(), 'membres', mutate);
}

const serialiser = (doc: Document) => doc.toString({ defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN', lineWidth: 0 });

// --- Lecture ---------------------------------------------------------------

async function lireFichier(slug: string): Promise<{ doc: Document; body: string } | null> {
	if (!SLUG.test(slug)) return null;
	const texte = await readFile(join(membresSourceDir(), slug, 'index.md'), 'utf8').catch(() => null);
	if (texte === null) return null;
	const propre = texte.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
	const entete = propre.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
	return { doc: parseDocument(entete?.[1] ?? ''), body: (entete ? propre.slice(entete[0].length) : propre).trim() };
}

const objet = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const texte = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const lireInfos = (v: unknown): InfoMembre[] => (Array.isArray(v) ? v.map((i) => ({ label: texte(objet(i).label), valeur: texte(objet(i).valeur) })) : []);

/** Champs communs au formulaire (JSON) et au fichier (en-tête) ; types forcés, rien n'est validé. */
function champs(r: Record<string, unknown>) {
	return {
		nom: texte(r.nom),
		adherent: typeof r.adherent === 'number' ? r.adherent : null,
		accroche: texte(r.accroche),
		isPublish: r.isPublish !== false,
		groupe: texte(r.groupe),
		contact: texte(r.contact),
		adresse: texte(r.adresse),
		email: texte(r.email),
		telephone: texte(r.telephone),
		site: texte(r.site),
		reseaux: Object.fromEntries(Object.entries(objet(r.reseaux)).map(([k, v]) => [k, texte(v)])),
		infos: lireInfos(r.infos),
		imageCredit: texte(r.imageCredit),
		blocs: objet(r.blocs) as Record<string, Bloc>,
	};
}

function versSource(slug: string, doc: Document, body: string): MembreSource {
	let data: Record<string, unknown> = {};
	try {
		data = objet(doc.toJS());
	} catch {
		// En-tête illisible : champs vides, la personne les corrige.
	}
	const image = (v: unknown) => (typeof v === 'string' && FICHIER_IMAGE.test(v) ? v : null);
	return {
		...champs(data),
		slug,
		body,
		order: typeof data.order === 'number' ? data.order : 999,
		cover: image(data.cover),
		logo: image(data.logo),
	};
}

export async function readMembreSource(slug: string): Promise<MembreSource | null> {
	const fichier = await lireFichier(slug);
	return fichier ? versSource(slug, fichier.doc, fichier.body) : null;
}

/** Toutes les fiches des sources, brouillons compris. */
export async function listMembreSources(): Promise<MembreSource[]> {
	const noms = await readdir(membresSourceDir()).catch(() => [] as string[]);
	const sources = await Promise.all(noms.map(readMembreSource));
	return sources.filter((s): s is MembreSource => s !== null).sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

export async function readGroupesSource(): Promise<Groupe[]> {
	const t = await readFile(join(membresSourceDir(), GROUPES), 'utf8').catch((err: NodeJS.ErrnoException) => {
		if (err.code === 'ENOENT') return '';
		throw err;
	});
	return parseGroupes(t);
}

/** Corps JSON du formulaire → saisie. */
export function readMembreInput(raw: unknown): MembreSaisie {
	const r = objet(raw);
	return { ...champs(r), slug: texte(r.slug), body: texte(r.body).replace(/\r\n?/g, '\n'), photos: objet(r.photos) as MembreSaisie['photos'] };
}

// --- Membres ---------------------------------------------------------------

export type MembreResult = { slug?: string; nom?: string; href?: string; applied?: Applied; errors: string[] };

/** `www.exemple.fr` → `https://www.exemple.fr`. */
const adresseWeb = (v: string) => (v.trim() && !/^[a-z][a-z0-9+.-]*:/i.test(v.trim()) ? `https://${v.trim()}` : v.trim());

class ImageError extends Error {}

/** Applique le changement d'une image (photo ou logo) ; rend la valeur du champ. */
async function appliquerImage(dir: string, actuelle: string | null, change: CoverChange, nom: 'cover.jpg' | 'logo.webp'): Promise<string | undefined> {
	if (change.action === 'keep') return actuelle ?? undefined;
	if (actuelle) await rm(join(dir, actuelle), { force: true });
	if (change.action === 'remove') return undefined;
	// Redressée selon l'EXIF, sans métadonnées. Photo : fond blanc sous une image transparente (JPEG).
	const image = sharp(change.data, { failOn: 'error' }).rotate();
	const pret =
		nom === 'cover.jpg'
			? image.resize({ width: 1600, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 85, mozjpeg: true })
			: image.resize({ width: 600, height: 600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 });
	await pret.toFile(join(dir, nom)).catch(() => {
		throw new ImageError();
	});
	return `./${nom}`;
}

/** Crée (`slugActuel` null) ou modifie un membre. */
export async function saveMembre(saisie: MembreSaisie, slugActuel: string | null, images: { cover: CoverChange; logo: CoverChange }): Promise<MembreResult> {
	const errors: string[] = [];
	const actuel = slugActuel ? await lireFichier(slugActuel) : null;
	if (slugActuel && !actuel) return { errors: ['Membre introuvable dans les sources.'] };
	const avant = actuel && slugActuel ? versSource(slugActuel, actuel.doc, actuel.body) : null;

	const lu = membreFields.safeParse({
		...saisie,
		site: adresseWeb(saisie.site),
		reseaux: Object.fromEntries(Object.entries(saisie.reseaux).map(([k, v]) => [k, adresseWeb(v)])),
		// Ligne laissée vide dans le formulaire : ignorée.
		infos: saisie.infos.filter((i) => i.label.trim() || i.valeur.trim()),
	});
	if (!lu.success) {
		for (const { path, message } of lu.error.issues) {
			const champ = path[0] === 'reseaux' ? SOCIAL_NETWORKS.find((s) => s.key === path[1])?.label : LIBELLES[String(path[0])];
			const ligne = path[0] === 'infos' && typeof path[1] === 'number' ? `, ligne ${path[1] + 1}` : '';
			errors.push(`${champ ?? path.join('.')}${ligne} : ${message}.`);
		}
	}
	if (saisie.groupe && !(await readGroupesSource()).some((g) => g.slug === saisie.groupe)) errors.push('Groupe inconnu : choisissez-en un dans la liste.');
	if (Buffer.byteLength(saisie.body) > TEXTE_MAX) errors.push('Le texte est trop long (200 Ko max).');
	else errors.push(...checkBody(saisie.body));

	let slug = slugActuel ?? '';
	if (!slugActuel) {
		slug = (saisie.slug.trim() || slugify(saisie.nom)).slice(0, SLUG_MAX).replace(/-+$/, '');
		if (!SLUG.test(slug)) errors.push('Adresse invalide : minuscules, chiffres et tirets seulement (ex. cave-saint-jean).');
		else if (RESERVES.has(slug)) errors.push(`L'adresse « ${slug} » est réservée : choisissez-en une autre.`);
		else if (await lireFichier(slug)) errors.push(`Un membre utilise déjà l'adresse « ${slug} ».`);
	}
	const prepares = await preparerBlocs(saisie.blocs, saisie.photos ?? {}, slugActuel ? join(membresSourceDir(), slugActuel) : null);
	errors.push(...prepares.errors);
	const manquants = marqueursSansBloc(saisie.body, saisie.blocs);
	if (manquants) errors.push(manquants);
	if (errors.length || !lu.success) return { errors };

	const { isPublish, ...reste } = lu.data;
	// Nouveau membre ou changement de groupe : en dernière position.
	let order = avant?.order ?? 999;
	if (!avant || avant.groupe !== saisie.groupe) {
		const rangs = (await listMembreSources()).filter((m) => m.groupe === saisie.groupe && m.slug !== slug && m.order < 999).map((m) => m.order);
		order = Math.max(0, ...rangs) + 1;
	}

	try {
		const applied = await transaction(async (root) => {
			const dir = join(root, slug);
			await mkdir(dir, { recursive: true });
			const cover = await appliquerImage(dir, avant?.cover ?? null, images.cover, 'cover.jpg');
			const logo = await appliquerImage(dir, avant?.logo ?? null, images.logo, 'logo.webp');
			await ecrireBlocPhotos(dir, prepares.photos, prepares.blocs);
			const doc = actuel?.doc.contents ? actuel.doc : new Document({});
			// Champ facultatif vide : retiré de l'en-tête.
			for (const [cle, valeur] of Object.entries({ ...reste, isPublish, order, cover, logo, blocs: prepares.blocs })) {
				const vide = valeur === undefined || (typeof valeur === 'object' && Object.keys(valeur).length === 0);
				if (vide) doc.delete(cle);
				else doc.set(cle, valeur);
			}
			await writeFile(join(dir, 'index.md'), `---\n${serialiser(doc)}---\n\n${saisie.body.trim()}\n`, 'utf8');
		});
		return { slug, nom: lu.data.nom, href: membreHref(slug), applied, errors: [] };
	} catch (err) {
		if (err instanceof ImageError) return { errors: [COVER_ERROR] };
		if (err instanceof BlocPhotoError) return { errors: [BLOC_PHOTO_ERREUR] };
		throw err;
	}
}

/** Supprime un membre (dossier entier, images comprises). */
export async function deleteMembre(slug: string): Promise<MembreResult> {
	const actuel = await readMembreSource(slug);
	if (!actuel) return { errors: ['Membre introuvable dans les sources (déjà supprimé ?).'] };
	const applied = await transaction((root) => rm(join(root, slug), { recursive: true, force: true }));
	return { slug, nom: actuel.nom || slug, applied, errors: [] };
}

// --- Groupes et ordre ------------------------------------------------------

const EN_TETE = [
	" Groupes de membres, dans l'ordre du site.",
	" Gérés depuis l'Espace Admin (module « Membres »).",
	' slug : valeur de « groupe: » dans les fiches ; ne pas la changer à la main.',
].join('\n');

/** Écrit la liste entière, revalidée avec les règles du build. */
async function ecrireGroupes(root: string, liste: Groupe[]): Promise<void> {
	const doc = new Document(liste);
	doc.commentBefore = EN_TETE;
	const t = doc.toString({ lineWidth: 0 });
	parseGroupes(t);
	await writeFile(join(root, GROUPES), t, 'utf8');
}

export type GroupeResult = { label?: string; applied?: Applied; errors: string[] };

/** Crée (`slugActuel` null, en dernier) ou renomme un groupe. */
export async function saveGroupe(brut: unknown, slugActuel: string | null): Promise<GroupeResult> {
	const label = typeof brut === 'string' ? brut.trim() : '';
	if (!label) return { errors: ['Le nom du groupe est obligatoire.'] };
	if (label.length > GROUPE_LABEL_MAX) return { errors: [`Le nom est trop long (${GROUPE_LABEL_MAX} caractères max).`] };
	const liste = await readGroupesSource();
	if (slugActuel) {
		const groupe = liste.find((g) => g.slug === slugActuel);
		if (!groupe) return { errors: ['Groupe introuvable dans les sources.'] };
		groupe.label = label;
	} else {
		const slug = slugify(label);
		if (!slug || slug === SANS_GROUPE) return { errors: ['Choisissez un nom avec au moins une lettre ou un chiffre.'] };
		if (liste.some((g) => g.slug === slug)) return { errors: [`Un groupe « ${label} » existe déjà.`] };
		liste.push({ slug, label });
	}
	return { label, applied: await transaction((root) => ecrireGroupes(root, liste)), errors: [] };
}

/** Supprime un groupe vide (brouillons compris). */
export async function deleteGroupe(slug: string): Promise<GroupeResult> {
	const liste = await readGroupesSource();
	const groupe = liste.find((g) => g.slug === slug);
	if (!groupe) return { errors: ['Groupe introuvable dans les sources (déjà supprimé ?).'] };
	const n = (await listMembreSources()).filter((m) => m.groupe === slug).length;
	if (n) return { errors: [`« ${groupe.label} » contient encore ${n > 1 ? `${n} membres` : 'un membre'} (brouillons compris) : changez d'abord leur groupe.`] };
	return { label: groupe.label, applied: await transaction((root) => ecrireGroupes(root, liste.filter((g) => g !== groupe))), errors: [] };
}

/**
 * Nouvel ordre, en une publication : membres d'un ou plusieurs groupes
 * (`niveaux` : groupe ou `SANS_GROUPE` → toutes ses adresses) et/ou groupes.
 */
export async function saveOrdre(niveaux: Record<string, string[]>, ordreGroupes: string[] | null): Promise<{ applied?: Applied; errors: string[] }> {
	const perime = { errors: ['La liste a changé entre-temps : rechargez le module puis recommencez.'] };
	const memes = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && a.every((s) => b.includes(s));
	const liste = await readGroupesSource();
	const connus = new Set(liste.map((g) => g.slug));
	const sources = await listMembreSources();

	const changements: { slug: string; order: number }[] = [];
	for (const [niveau, slugs] of Object.entries(niveaux)) {
		if (niveau !== SANS_GROUPE && !connus.has(niveau)) return perime;
		const attendus = sources.filter((m) => (connus.has(m.groupe) ? m.groupe : SANS_GROUPE) === niveau);
		if (!memes(slugs, attendus.map((m) => m.slug))) return perime;
		slugs.forEach((slug, i) => {
			if (attendus.find((m) => m.slug === slug)!.order !== i + 1) changements.push({ slug, order: i + 1 });
		});
	}
	if (ordreGroupes && !memes(ordreGroupes, [...connus])) return perime;
	const groupesDeplaces = ordreGroupes?.some((s, i) => s !== liste[i].slug) ?? false;
	if (!changements.length && !groupesDeplaces) return { errors: ["L'ordre n'a pas changé."] };

	const applied = await transaction(async (root) => {
		for (const { slug, order } of changements) {
			const fichier = (await lireFichier(slug))!;
			fichier.doc.set('order', order);
			await writeFile(join(root, slug, 'index.md'), `---\n${serialiser(fichier.doc)}---\n\n${fichier.body}\n`, 'utf8');
		}
		if (groupesDeplaces) await ecrireGroupes(root, ordreGroupes!.map((s) => liste.find((g) => g.slug === s)!));
	});
	return { applied, errors: [] };
}
