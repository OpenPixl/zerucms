/**
 * Catalogue des services proposés dans les devis et factures : table Grist
 * `Services`. Deux sortes de lignes :
 *  - **service du site** (`Fiche` = adresse de la fiche, `src/content/activites/`) :
 *    la fiche fait référence, le site recopie ici nom, résumé, tarif, prix et
 *    unité ; fiche retirée du site = `Active` décochée, jamais supprimée ;
 *  - **réservé aux devis** (`Fiche` vide) : ligne tenue dans Grist, jamais
 *    touchée par le site.
 *
 * Synchronisation (`synchroniserServices`) au premier appel après le
 * démarrage du serveur, donc après chaque publication
 * (`src/plugins/demarrage.ts`), et à l'ouverture du module « Facturation ».
 * Seules les différences sont écrites. Page « Services » désactivée : rien
 * n'est changé.
 *
 * Code serveur uniquement.
 */
import { getAllActivities, type Activity } from '../../../lib/activites';
import { SERVICES } from '../../../lib/offre';
import { getSitePagesState } from '../../../lib/site-pages-content';
import { estTarif } from '../../../lib/tarif';
import { COLS, grist, TABLES, TARIFS_GRIST, type GristRecord } from './grist';
import type { ServiceCatalogue } from './types';

const texte = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export interface Synchronisation {
	crees: number;
	modifies: number;
	retires: number;
}

const s = COLS.service;

/** Colonnes d'une ligne `Services`, d'après la fiche du site. */
function champsDeLaFiche(a: Activity): Record<string, string | number | boolean> {
	const { tarif } = a.entry.data;
	return {
		[s.fiche]: a.slug,
		[s.libelle]: a.title.trim(),
		[s.description]: a.excerpt.trim(),
		[s.tarif]: estTarif(tarif) ? TARIFS_GRIST[tarif] : '',
		[s.prixUnitaire]: tarif === 'devis' ? 0 : (a.prix ?? 0),
		[s.unite]: a.unite.trim(),
		[s.active]: true,
	};
}

/** Colonnes dont la valeur diffère dans Grist (vide, `null` et 0 confondus selon le type). */
function differences(ligne: GristRecord, voulu: Record<string, string | number | boolean>) {
	return Object.fromEntries(
		Object.entries(voulu).filter(([col, v]) => {
			const actuel = ligne.fields[col];
			if (typeof v === 'boolean') return (actuel === true) !== v;
			return typeof v === 'number' ? nombre(actuel) !== v : texte(actuel) !== v;
		}),
	);
}

async function synchroniser(): Promise<Synchronisation> {
	const bilan: Synchronisation = { crees: 0, modifies: 0, retires: 0 };
	if (!SERVICES || !grist.configure()) return bilan;
	if (!(await getSitePagesState()).some((p) => p.id === 'activites' && p.active)) return bilan;

	const [fiches, lignes] = await Promise.all([getAllActivities(), grist.lister(TABLES.services)]);
	const aCreer: Record<string, unknown>[] = [];
	// Un envoi par ensemble de colonnes : Grist refuse un lot aux colonnes différentes.
	const aModifier = new Map<string, { id: number; fields: Record<string, unknown> }[]>();
	const modifier = (id: number, fields: Record<string, unknown>) => {
		const cle = Object.keys(fields).join();
		aModifier.set(cle, [...(aModifier.get(cle) ?? []), { id, fields }]);
	};

	const gardees = new Set<number>();
	for (const fiche of fiches) {
		const voulu = champsDeLaFiche(fiche);
		const ligne = lignes.find((l) => texte(l.fields[s.fiche]) === fiche.slug);
		if (!ligne) {
			aCreer.push(voulu);
			continue;
		}
		gardees.add(ligne.id);
		const ecarts = differences(ligne, voulu);
		if (Object.keys(ecarts).length) {
			modifier(ligne.id, ecarts);
			bilan.modifies++;
		}
	}
	// Fiche supprimée ou retirée du site, ou ligne en double.
	for (const l of lignes) {
		if (!texte(l.fields[s.fiche]) || gardees.has(l.id) || l.fields[s.active] === false) continue;
		modifier(l.id, { [s.active]: false });
		bilan.retires++;
	}

	for (const lot of aModifier.values()) await grist.modifier(TABLES.services, lot);
	bilan.crees = (await grist.creer(TABLES.services, aCreer)).length;
	if (bilan.crees || bilan.modifies || bilan.retires) {
		console.log(`[facturation] services recopiés dans Grist : ${bilan.crees} ajouté(s), ${bilan.modifies} modifié(s), ${bilan.retires} retiré(s).`);
	}
	return bilan;
}

/** Synchronisation en cours : les appels simultanés la partagent (jamais deux lignes pour une fiche). */
let enCours: Promise<Synchronisation> | null = null;
export function synchroniserServices(): Promise<Synchronisation> {
	enCours ??= synchroniser().finally(() => (enCours = null));
	return enCours;
}

/** Lignes actives : services du site dans l'ordre du site, puis lignes réservées aux devis. */
export async function listerServices(): Promise<ServiceCatalogue[]> {
	const [lignes, fiches] = await Promise.all([grist.lister(TABLES.services), getAllActivities()]);
	const rang = (x: ServiceCatalogue) => {
		const i = fiches.findIndex((f) => f.slug === x.fiche);
		return x.fiche ? (i < 0 ? fiches.length : i) : fiches.length + 1;
	};
	return lignes
		.filter((l) => l.fields[s.active] !== false)
		.map((l) => ({
			id: l.id,
			fiche: texte(l.fields[s.fiche]),
			libelle: texte(l.fields[s.libelle]),
			description: texte(l.fields[s.description]),
			surDevis: texte(l.fields[s.tarif]) === TARIFS_GRIST.devis,
			prixUnitaire: nombre(l.fields[s.prixUnitaire]),
			unite: texte(l.fields[s.unite]),
		}))
		.filter((x) => x.libelle)
		.sort((a, b) => rang(a) - rang(b) || a.libelle.localeCompare(b.libelle, 'fr'));
}

/**
 * Catalogue à jour pour le module « Facturation ». Un problème sur la table
 * `Services` n'empêche pas de gérer devis et factures : il est signalé.
 */
export async function catalogueAJour(): Promise<{ services: ServiceCatalogue[]; avertissement: string }> {
	let avertissement = '';
	try {
		await synchroniserServices();
	} catch (err) {
		console.error('[facturation] services non recopiés dans Grist :', err);
		avertissement =
			'Les services du site n’ont pas pu être recopiés dans Grist : vérifiez que la table « Services » a toutes ses colonnes et que la clé d’API peut écrire. Les prix ci-dessous peuvent être anciens.';
	}
	try {
		return { services: await listerServices(), avertissement };
	} catch (err) {
		console.error('[facturation] table Services illisible :', err);
		return { services: [], avertissement: 'La table « Services » du document Grist est introuvable ou illisible : saisissez les lignes à la main.' };
	}
}
