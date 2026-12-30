/**
 * Serveur Grist du site et documents que le site y crée ou vérifie (module
 * « Site », onglet Grist, bureau ; route `/api/admin/grist`) :
 *  - **serveur** : adresse et clé d'API, vérifiées avant d'être gardées dans
 *    `<DATA_DIR>/installation/secrets.env` (une variable du `.env` l'emporte
 *    et ne se change pas ici) ;
 *  - **créer** un document (`src/plugins/documents-grist.ts`) dans un espace
 *    de travail, ou **rattacher** un document existant ;
 *  - **vérifier** : tables et colonnes manquantes, types différents ;
 *    **compléter** : ajoute ce qui manque. Rien n'est jamais modifié ni
 *    supprimé dans un document existant.
 *
 * Créer = document vide, aussitôt rattaché, puis complété : une coupure en
 * route se rattrape par « Compléter ».
 *
 * Code serveur uniquement.
 */
import { site } from '../config/site';
import { pluginActif } from '../plugins';
import { DOCUMENTS_GRIST, type DocumentGrist } from '../plugins/documents-grist';
import { ecrireSecrets, lireSecrets } from '../../scripts/installation.mjs';
import { dataDir } from './data-dir';
import { secretGrist, serveurGrist } from './grist-acces';
import type { ColonneGrist, TableGrist } from './grist-modele';

/** Problème à montrer tel quel à la personne connectée. */
export class ErreurGrist extends Error {}

// ---------------------------------------------------------------------------
// API

async function appel<T>(chemin: string, { url = serveurGrist(), cle, method = 'GET', corps }: { url?: string; cle?: string; method?: string; corps?: unknown } = {}): Promise<T> {
	if (!url) throw new ErreurGrist('Indiquez d’abord l’adresse du serveur Grist.');
	if (!cle) throw new ErreurGrist('Indiquez d’abord la clé d’API Grist.');
	let res: Response;
	try {
		res = await fetch(`${url}/api${chemin}`, {
			method,
			headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
			...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
			signal: AbortSignal.timeout(30_000),
		});
	} catch (err) {
		console.error('[grist]', method, chemin, err);
		throw new ErreurGrist('Serveur Grist injoignable : vérifiez son adresse.');
	}
	const brut = await res.text();
	if (!res.ok) {
		console.error('[grist]', method, chemin, res.status, brut.slice(0, 300));
		if (res.status === 401) throw new ErreurGrist('Clé d’API refusée par Grist.');
		if (res.status === 403) throw new ErreurGrist('Grist refuse l’accès : le compte de la clé d’API n’a pas les droits nécessaires.');
		if (res.status === 404) throw new ErreurGrist('Introuvable dans Grist : document supprimé, ou adresse inexacte.');
		throw new ErreurGrist(`Grist a répondu par une erreur (${res.status}) : le détail est dans les journaux du serveur.`);
	}
	try {
		return JSON.parse(brut) as T;
	} catch {
		throw new ErreurGrist('Cette adresse ne répond pas comme un serveur Grist.');
	}
}

// ---------------------------------------------------------------------------
// Serveur et état

const documentsDuSite = () => DOCUMENTS_GRIST.filter((d) => d.structures.includes(site.structure));

/** Défini par le `.env` ou l'environnement (et non saisi depuis le site) : non modifiable ici. */
const fixe = (nom: string) => Boolean(secretGrist(nom)) && lireSecrets(dataDir())[nom] !== secretGrist(nom);

/** Garde des variables non fixées par le `.env` (vide = retirée), effectives aussitôt. */
function garder(valeurs: Record<string, string>) {
	ecrireSecrets(dataDir(), valeurs);
	for (const [nom, valeur] of Object.entries(valeurs)) {
		if (valeur) process.env[nom] = valeur;
		else delete process.env[nom];
	}
}

export interface EtatGrist {
	url: string;
	urlFixe: boolean;
	cle: boolean;
	cleFixe: boolean;
	documents: { id: string; label: string; description: string; suite: string; rattache: boolean; fixe: boolean; lien: string; actif: boolean }[];
}

export function etatGrist(): EtatGrist {
	const url = serveurGrist() ?? '';
	return {
		url,
		urlFixe: fixe('GRIST_BASE_URL'),
		cle: Boolean(secretGrist('GRIST_API_KEY', ...documentsDuSite().flatMap((d) => d.cles))),
		cleFixe: fixe('GRIST_API_KEY'),
		documents: documentsDuSite().map((d) => {
			const doc = secretGrist(d.variable) ?? '';
			return {
				id: d.id,
				label: d.label,
				description: d.description,
				suite: d.suite,
				rattache: Boolean(doc),
				fixe: fixe(d.variable),
				lien: url && doc ? `${url}/doc/${doc}` : '',
				actif: d.plugins.some((p) => pluginActif(p)),
			};
		}),
	};
}

/** Adresse collée depuis le navigateur (`…/o/docs/…`) → adresse du serveur. */
export function lireServeur(saisie: string): string {
	let url: URL;
	try {
		url = new URL(/^[a-z]+:\/\//i.test(saisie) ? saisie : `https://${saisie}`);
	} catch {
		throw new ErreurGrist('Adresse du serveur invalide (ex. https://grist.exemple.fr).');
	}
	if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new ErreurGrist('Adresse du serveur invalide (ex. https://grist.exemple.fr).');
	return url.origin + url.pathname.replace(/\/(o|doc|ws|p|api)(\/.*)?$/, '').replace(/\/+$/, '');
}

/** Vérifie l'adresse et la clé auprès de Grist, puis les garde (`cle` vide = clé actuelle). */
export async function enregistrerServeur(saisie: { url: string; cle: string }): Promise<void> {
	const url = fixe('GRIST_BASE_URL') ? serveurGrist()! : lireServeur(saisie.url);
	const nouvelle = fixe('GRIST_API_KEY') ? '' : saisie.cle;
	// Clé gardée d'un autre serveur : jamais envoyée à une nouvelle adresse sans être ressaisie.
	if (!nouvelle && url !== serveurGrist() && secretGrist('GRIST_API_KEY')) throw new ErreurGrist('Nouvelle adresse : saisissez aussi la clé d’API de ce serveur.');
	const cle = nouvelle || secretGrist('GRIST_API_KEY');
	const orgs = await appel('/orgs', { url, cle }).catch((err: Error) => {
		throw /^Introuvable/.test(err.message) ? new ErreurGrist('Cette adresse ne répond pas comme un serveur Grist.') : err;
	});
	if (!Array.isArray(orgs)) throw new ErreurGrist('Cette adresse ne répond pas comme un serveur Grist.');
	garder({ ...(fixe('GRIST_BASE_URL') ? {} : { GRIST_BASE_URL: url }), ...(nouvelle ? { GRIST_API_KEY: nouvelle } : {}) });
}

function documentDuSite(id: unknown): DocumentGrist {
	const d = documentsDuSite().find((x) => x.id === id);
	if (!d) throw new ErreurGrist('Document inconnu.');
	return d;
}

export interface EspaceGrist {
	id: number;
	label: string;
}

/** Espaces de travail où la clé peut créer un document. */
export async function listerEspaces(id: unknown): Promise<EspaceGrist[]> {
	const cle = secretGrist(...documentDuSite(id).cles);
	const orgs = await appel<{ id: number | string; name: string }[]>('/orgs', { cle });
	const espaces: EspaceGrist[] = [];
	for (const org of orgs) {
		const liste = await appel<{ id: number; name: string; access: string }[]>(`/orgs/${org.id}/workspaces`, { cle });
		for (const w of liste) if (['owners', 'editors'].includes(w.access)) espaces.push({ id: w.id, label: orgs.length > 1 ? `${org.name} — ${w.name}` : w.name });
	}
	return espaces;
}

// ---------------------------------------------------------------------------
// Vérifier

interface ColonneLue {
	id: string;
	fields: { colRef: number; type: string };
}

export interface Verification {
	/** Tables absentes. */
	tables: string[];
	/** Colonnes absentes de tables présentes (`Table.Colonne`). */
	colonnes: string[];
	/** Colonnes d'un autre type que prévu : signalées, jamais changées. */
	types: { colonne: string; attendu: string; trouve: string }[];
}

const PROCHES = [['Numeric', 'Int'], ['Date', 'DateTime'], ['Text', 'Choice']];
function typeCompatible(attendu: string, trouve: string): boolean {
	if (attendu === trouve || attendu === 'Any' || trouve === 'Any') return true;
	if (/^Ref/.test(attendu) || /^Ref/.test(trouve)) return false;
	const [a, b] = [attendu, trouve].map((t) => t.split(':')[0]);
	return a === b || PROCHES.some((g) => g.includes(a) && g.includes(b));
}

function acces(d: DocumentGrist) {
	const doc = secretGrist(d.variable);
	if (!doc) throw new ErreurGrist('Aucun document rattaché.');
	const cle = secretGrist(...d.cles);
	return {
		doc,
		cle,
		api: <T>(chemin: string, method?: string, corps?: unknown) => appel<T>(`/docs/${encodeURIComponent(doc)}${chemin}`, { cle, method, corps }),
	};
}
type Api = ReturnType<typeof acces>['api'];

const colonnesDe = async (api: Api, table: string) => (await api<{ columns: ColonneLue[] }>(`/tables/${table}/columns?hidden=true`)).columns;

/** Compare le document au schéma ; rend aussi les colonnes à créer. */
async function comparer(d: DocumentGrist, api: Api) {
	const schema = await d.schema();
	const presentes = new Set((await api<{ tables: { id: string }[] }>('/tables')).tables.map((t) => t.id));
	const verification: Verification = { tables: [], colonnes: [], types: [] };
	const tables: TableGrist[] = [];
	const colonnes: { table: string; colonnes: ColonneGrist[] }[] = [];
	for (const t of schema) {
		if (!presentes.has(t.id)) {
			tables.push(t);
			verification.tables.push(t.id);
			continue;
		}
		const lues = new Map((await colonnesDe(api, t.id)).map((c) => [c.id, c]));
		const absentes = t.colonnes.filter((c) => !c.facultative && !lues.has(c.id));
		if (absentes.length) colonnes.push({ table: t.id, colonnes: absentes });
		verification.colonnes.push(...absentes.map((c) => `${t.id}.${c.id}`));
		for (const c of t.colonnes) {
			const trouve = lues.get(c.id)?.fields.type;
			if (trouve && !c.facultative && !typeCompatible(c.type, trouve)) verification.types.push({ colonne: `${t.id}.${c.id}`, attendu: c.type, trouve });
		}
	}
	return { verification, tables, colonnes };
}

export async function verifierDocument(id: unknown): Promise<Verification> {
	const d = documentDuSite(id);
	return (await comparer(d, acces(d).api)).verification;
}

// ---------------------------------------------------------------------------
// Compléter

const definition = (c: ColonneGrist) => ({
	id: c.id,
	fields: {
		label: c.label ?? c.id,
		type: c.type,
		isFormula: Boolean(c.formule),
		formula: c.formule ?? c.initiale ?? '',
		...options(c),
	},
});
function options(c: ColonneGrist) {
	const o = {
		...(c.choix ? { choices: c.choix } : {}),
		...(c.type === 'Date' ? { dateFormat: 'DD/MM/YYYY' } : {}),
		...(c.euros ? { numMode: 'currency', decimals: 2 } : {}),
	};
	return Object.keys(o).length ? { widgetOptions: JSON.stringify(o) } : {};
}

async function ajouter(d: DocumentGrist, api: Api): Promise<Verification> {
	const { verification, tables, colonnes } = await comparer(d, api);
	// Tables d'abord, en une fois : elles se citent les unes les autres.
	if (tables.length) {
		await api('/tables', 'POST', { tables: tables.map((t) => ({ id: t.id, columns: t.colonnes.filter((c) => !c.inverse).map(definition) })) });
	}
	for (const { table, colonnes: absentes } of colonnes) {
		const simples = absentes.filter((c) => !c.inverse);
		if (simples.length) await api(`/tables/${table}/columns`, 'POST', { columns: simples.map(definition) });
	}
	const nouvelles = [...tables.map((t) => ({ table: t.id, colonnes: t.colonnes })), ...colonnes];
	for (const { table, colonnes: liste } of nouvelles) for (const c of liste) if (c.inverse) await ajouterInverse(api, table, c);
	await presenter(api, nouvelles);
	for (const t of tables) {
		const lignes = t.lignes?.() ?? [];
		if (lignes.length) await api(`/tables/${t.id}/records`, 'POST', { records: lignes.map((fields) => ({ fields })) });
	}
	return verification;
}

/** Liste liée dans les deux sens ; sur un Grist trop ancien, la même liste calculée. */
async function ajouterInverse(api: Api, table: string, c: ColonneGrist) {
	const { table: source, colonne } = c.inverse!;
	try {
		const { retValues } = await api<{ retValues: { colId: string }[] }>('/apply', 'POST', [['AddReverseColumn', source, colonne]]);
		await api(`/tables/${table}/columns`, 'PATCH', { columns: [{ id: retValues[0].colId, fields: { colId: c.id, label: c.label ?? c.id } }] });
	} catch (err) {
		console.warn(`[grist] ${table}.${c.id} : liste liée impossible, colonne calculée à la place.`, (err as Error).message);
		await api(`/tables/${table}/columns`, 'POST', { columns: [definition({ ...c, formule: `${source}.lookupRecords(${colonne}=$id)` })] });
	}
}

/** Références lisibles (nom plutôt que numéro de ligne) et recalcul des valeurs initiales. Confort : un échec est seulement noté. */
async function presenter(api: Api, nouvelles: { table: string; colonnes: readonly ColonneGrist[] }[]) {
	const refs = new Map<string, Map<string, number>>();
	const colRef = async (table: string, colonne: string) => {
		if (!refs.has(table)) refs.set(table, new Map((await colonnesDe(api, table)).map((c) => [c.id, c.fields.colRef])));
		return refs.get(table)!.get(colonne);
	};
	try {
		const actions: unknown[] = [];
		for (const { table, colonnes } of nouvelles) {
			for (const c of colonnes) {
				const moi = await colRef(table, c.id);
				if (!moi) continue;
				if (c.affiche) {
					const vue = await colRef(c.type.split(':')[1], c.affiche);
					if (vue) actions.push(['UpdateRecord', '_grist_Tables_column', moi, { visibleCol: vue }], ['SetDisplayFormula', table, null, moi, `$${c.id}.${c.affiche}`]);
				}
				if (c.recalcul) {
					const deps = (await Promise.all(c.recalcul.map((x) => colRef(table, x)))).filter(Boolean);
					actions.push(['UpdateRecord', '_grist_Tables_column', moi, { recalcDeps: ['L', ...deps] }]);
				}
			}
		}
		if (actions.length) await api('/apply', 'POST', actions);
	} catch (err) {
		console.warn('[grist] présentation des colonnes incomplète :', (err as Error).message);
	}
}

/** Une seule écriture à la fois (double clic, deux personnes). */
let enCours = false;
async function seul<T>(tache: () => Promise<T>): Promise<T> {
	if (enCours) throw new ErreurGrist('Une opération est déjà en cours sur Grist : réessayez dans un instant.');
	enCours = true;
	try {
		return await tache();
	} finally {
		enCours = false;
	}
}

export async function completerDocument(id: unknown): Promise<Verification> {
	const d = documentDuSite(id);
	return seul(() => ajouter(d, acces(d).api));
}

// ---------------------------------------------------------------------------
// Créer, rattacher, détacher

function libre(d: DocumentGrist) {
	if (secretGrist(d.variable)) throw new ErreurGrist('Un document est déjà rattaché : détachez-le d’abord.');
}

export async function creerDocument(id: unknown, espace: unknown, nom: string): Promise<void> {
	const d = documentDuSite(id);
	if (typeof espace !== 'number' || !Number.isInteger(espace)) throw new ErreurGrist('Choisissez un espace de travail.');
	if (!nom) throw new ErreurGrist('Donnez un nom au document.');
	await seul(async () => {
		libre(d);
		const doc = await appel<string>(`/workspaces/${espace}/docs`, { cle: secretGrist(...d.cles), method: 'POST', corps: { name: nom } });
		garder({ [d.variable]: doc });
		const { api } = acces(d);
		await api('/apply', 'POST', [
			['UpdateRecord', '_grist_DocInfo', 1, { timezone: 'Europe/Paris', documentSettings: JSON.stringify({ locale: 'fr-FR', currency: 'EUR' }) }],
		]).catch((err) => console.warn('[grist] réglages régionaux non appliqués :', (err as Error).message));
		await ajouter(d, api);
		// Table vide que Grist met dans tout document neuf (celui-ci vient d'être créé ici).
		await api('/apply', 'POST', [['RemoveTable', 'Table1']]).catch(() => {});
	});
	await d.apres?.().catch((err) => console.error('[grist] après la création :', err));
}

/** Rattache un document existant, d'après son adresse dans Grist ou son identifiant. */
export async function rattacherDocument(id: unknown, saisie: string): Promise<void> {
	const d = documentDuSite(id);
	libre(d);
	const url = saisie.match(/^https?:\/\//i) ? saisie : '';
	if (url && !url.startsWith(`${serveurGrist()}/`)) throw new ErreurGrist('Ce document n’est pas sur le serveur Grist indiqué plus haut.');
	const doc = url ? new URL(url).pathname.match(/\/(?:doc\/)?([A-Za-z0-9]{12,})(?=\/|$)/)?.[1] : saisie.match(/^[A-Za-z0-9]{12,}$/)?.[0];
	if (!doc) throw new ErreurGrist('Adresse du document non reconnue : ouvrez-le dans Grist et copiez l’adresse de la page.');
	const lu = await appel<{ id: string; access: string }>(`/docs/${doc}`, { cle: secretGrist(...d.cles) });
	if (!['owners', 'editors'].includes(lu.access)) throw new ErreurGrist('Le compte de la clé d’API peut seulement lire ce document : donnez-lui le droit de le modifier.');
	garder({ [d.variable]: lu.id });
}

/** Le site oublie le document ; rien n'est supprimé dans Grist. */
export function detacherDocument(id: unknown): void {
	const d = documentDuSite(id);
	if (fixe(d.variable)) throw new ErreurGrist(`Document fixé par le fichier .env du serveur (${d.variable}).`);
	garder({ [d.variable]: '' });
}

export const libelleDocument = (id: unknown) => documentDuSite(id).label;
