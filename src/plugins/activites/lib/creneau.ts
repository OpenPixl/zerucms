/**
 * Règles d'un créneau d'activité (ligne de la table Grist `Activite`) créé
 * depuis l'onglet « Créneaux » d'une fiche, et correspondance fiche ↔ créneaux.
 *
 * Module pur, partagé client + serveur : aucun accès à Grist ici.
 */
import { AGENDA_KIND_META } from '../../../lib/agenda';
import { DEFINITIONS_EXTENSIONS } from '../../../lib/extensions';
import { TYPES_ACTIVITE_INSCRIPTION } from '../../../lib/grist-asso/choices';
import { normalize } from '../../../lib/http';
import { lirePrix, PRIX_MAX } from '../../../lib/tarif';

// --- Fiche ↔ créneaux --------------------------------------------------------

/** `Nom` exact (hors accents/casse), ou préfixe si le motif finit par `*` (« Initiation* »). */
export function correspond(nom: string, motif: string): boolean {
	const n = normalize(nom);
	const m = normalize(motif);
	return m.endsWith('*') ? n.startsWith(m.slice(0, -1).trim()) : n === m;
}

export interface CibleFiche {
	title: string;
	activiteGrist: string[];
	typeGrist: string;
}

/** Noms visés par le bouton « S'inscrire » de la fiche (même règle que `inscriptionHref` de `src/lib/activites.ts`). */
export function motifsDeLaFiche({ title, activiteGrist, typeGrist }: CibleFiche): string[] {
	return activiteGrist.length || typeGrist ? activiteGrist : [title];
}

/** Le bouton « S'inscrire » de la fiche mène-t-il à ce créneau ? */
export function creneauDeLaFiche(fiche: CibleFiche, nom: string, type: string): boolean {
	const motifs = motifsDeLaFiche(fiche);
	return (!fiche.typeGrist || type === fiche.typeGrist) && (motifs.length === 0 || motifs.some((m) => correspond(nom, m)));
}

/** Nom proposé pour un nouveau créneau. */
export const nomPropose = (fiche: CibleFiche): string => (fiche.activiteGrist[0] ?? fiche.title).replace(/\*\s*$/, '');

// --- Valeurs proposées -------------------------------------------------------

export const JOURS_CRENEAU = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'] as const;

/** Heures possibles, de 9 h à 20 h par demi-heure : la grille de `WeeklyAgenda.astro`. */
export const HEURES_CRENEAU: readonly string[] = Array.from({ length: 23 }, (_, i) => `${String(9 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

/** Familles du planning, sans celles des extensions (ex. RDV), gérées à part de Grist. */
export const FAMILLES_CRENEAU: { id: string; label: string }[] = Object.entries(AGENDA_KIND_META)
	.filter(([id]) => !(id in (DEFINITIONS_EXTENSIONS.agenda ?? {})))
	.map(([id, meta]) => ({ id, label: meta.label }));

export const PLACES_MAX = 999;
export const SEANCES_MAX = 60;

// --- Saisie --------------------------------------------------------------------

export interface Creneau {
	nom: string;
	type: string;
	/** Famille du planning ; vide = absent du planning. */
	famille: string;
	jour: string;
	debut: string;
	fin: string;
	lieu: string;
	/** Lignes `Membres`. */
	encadrants: number[];
	/** Première séance (AAAA-MM-JJ) ; vide = chaque semaine, sans date de début. */
	ouverture: string;
	/** `null` = sans fin. */
	seances: number | null;
	/** `null` = gratuit. */
	tarif: number | null;
	tarifNonAdherent: number | null;
	adhesionRequise: boolean;
	places: number | null;
	publiee: boolean;
}

/** Jour de la semaine d'une date AAAA-MM-JJ (« Mardi ») ; vide si la date n'existe pas. */
export function jourDe(iso: string): string {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
	const d = new Date(`${iso}T00:00:00Z`);
	if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) return '';
	return ['Dimanche', ...JOURS_CRENEAU][d.getUTCDay()];
}

const texte = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

/** Entier saisi : vide = `null`, illisible = `NaN`. */
function entier(v: unknown): number | null {
	if (v === null || v === undefined || v === '') return null;
	const n = Number(v);
	return Number.isInteger(n) ? n : NaN;
}

/**
 * Lit et contrôle une saisie. `placesObligatoires` (outil « inscription »
 * allumé) : sans nombre de places, le créneau passerait pour complet.
 */
export function lireCreneau(brut: Record<string, unknown>, { placesObligatoires }: { placesObligatoires: boolean }): { creneau: Creneau; erreurs: string[] } {
	const c: Creneau = {
		nom: texte(brut.nom),
		type: texte(brut.type),
		famille: texte(brut.famille),
		jour: texte(brut.jour),
		debut: texte(brut.debut),
		fin: texte(brut.fin),
		lieu: texte(brut.lieu),
		encadrants: Array.isArray(brut.encadrants) ? [...new Set(brut.encadrants.filter((v): v is number => Number.isInteger(v) && v > 0))] : [],
		ouverture: texte(brut.ouverture),
		seances: entier(brut.seances),
		tarif: lirePrix(brut.tarif),
		tarifNonAdherent: lirePrix(brut.tarifNonAdherent),
		adhesionRequise: brut.adhesionRequise === true,
		places: entier(brut.places),
		publiee: brut.publiee === true,
	};
	const erreurs: string[] = [];
	if (!c.nom) erreurs.push('Indiquez le nom du créneau.');
	else if (c.nom.length > 150) erreurs.push('Le nom est trop long (150 caractères max).');
	if (!(TYPES_ACTIVITE_INSCRIPTION as readonly string[]).includes(c.type)) erreurs.push("Choisissez le type d'activité.");
	if (c.famille && !FAMILLES_CRENEAU.some((f) => f.id === c.famille)) erreurs.push('Famille du planning inconnue.');
	if (!(JOURS_CRENEAU as readonly string[]).includes(c.jour)) erreurs.push('Choisissez un jour, du lundi au samedi.');
	if (!HEURES_CRENEAU.includes(c.debut) || !HEURES_CRENEAU.includes(c.fin)) erreurs.push("Choisissez l'heure de début et l'heure de fin.");
	else if (c.debut >= c.fin) erreurs.push("L'heure de fin doit être après l'heure de début.");
	if (c.lieu.length > 150) erreurs.push('Le lieu est trop long (150 caractères max).');
	if (c.ouverture) {
		const jour = jourDe(c.ouverture);
		if (!jour) erreurs.push('Date de la première séance invalide.');
		else if (c.jour && jour !== c.jour) erreurs.push(`La première séance tombe un ${jour.toLowerCase()}, pas un ${c.jour.toLowerCase()}.`);
	}
	if (c.seances !== null && !(c.seances >= 1 && c.seances <= SEANCES_MAX)) erreurs.push(`Nombre de séances invalide (de 1 à ${SEANCES_MAX}, ou vide).`);
	if (c.seances !== null && !c.ouverture) erreurs.push('Avec un nombre de séances, indiquez la date de la première.');
	for (const [prix, nom] of [[c.tarif, 'Tarif'], [c.tarifNonAdherent, 'Tarif non adhérent']] as const) {
		if (prix !== null && !(prix >= 0 && prix <= PRIX_MAX && Math.abs(prix * 100 - Math.round(prix * 100)) < 1e-6)) erreurs.push(`${nom} invalide : un montant en euros est attendu (ex. 45 ou 45,50).`);
	}
	// 0 = « non renseigné » à la lecture (`toActiviteOption`) : ne pas laisser croire à la gratuité.
	if (c.tarifNonAdherent === 0) {
		if ((c.tarif ?? 0) > 0) erreurs.push('Le tarif non adhérent ne peut pas être 0 pour une activité payante : laissez-le vide pour appliquer le même tarif.');
		else c.tarifNonAdherent = null;
	}
	if (c.places !== null && !(c.places >= 1 && c.places <= PLACES_MAX)) erreurs.push(`Nombre de places invalide (de 1 à ${PLACES_MAX}).`);
	else if (c.places === null && placesObligatoires) erreurs.push('Indiquez le nombre de places : sans lui, le créneau serait affiché complet.');
	return { creneau: c, erreurs };
}
