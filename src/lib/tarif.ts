/**
 * Tarif d'un service (fiches d'une entreprise, `src/content/activites/`) :
 *
 *   tarif: fixe | a-partir | devis   # absent = aucun tarif affiché
 *   prix: 45                         # en euros (pas pour « devis »)
 *   unite: "heure"                   # facultatif : heure, forfait, m²…
 *   duree: "1 h 30"                  # facultatif, texte libre
 *
 * Module pur : partagé par le schéma, l'enregistrement, l'admin et l'affichage.
 */

export const TARIFS = ['fixe', 'a-partir', 'devis'] as const;
export type Tarif = (typeof TARIFS)[number];

export const TARIF_LABELS: Record<Tarif, string> = {
	fixe: 'Prix fixe',
	'a-partir': 'À partir de…',
	devis: 'Sur devis',
};

/** Unités proposées (saisie libre). */
export const UNITES = ['heure', 'demi-journée', 'jour', 'séance', 'forfait', 'personne', 'mois', 'm²', 'pièce'];

export const UNITE_MAX = 30;
export const DUREE_MAX = 40;
export const PRIX_MAX = 1_000_000;

export interface ChampsTarif {
	tarif?: string;
	prix?: number | null;
	unite?: string;
	duree?: string;
}

export const estTarif = (v: unknown): v is Tarif => typeof v === 'string' && (TARIFS as readonly string[]).includes(v);

/** « 45 », « 45,50 », « 1 200 € » → nombre ; vide = `null`, illisible = `NaN`. */
export function lirePrix(v: unknown): number | null {
	if (typeof v === 'number') return v;
	const texte = typeof v === 'string' ? v.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.') : '';
	if (!texte) return null;
	return /^\d+(?:\.\d+)?$/.test(texte) ? Number(texte) : NaN;
}

/** Problèmes d'un tarif saisi (vide = valide). */
export function problemesTarif(t: ChampsTarif): string[] {
	const erreurs: string[] = [];
	if (t.tarif && !estTarif(t.tarif)) erreurs.push(`Tarif inconnu « ${t.tarif} » (attendu : ${TARIFS.join(', ')}).`);
	const prix = t.prix ?? null;
	if (prix !== null && !(Number.isFinite(prix) && prix >= 0 && prix <= PRIX_MAX)) erreurs.push('Prix invalide : un nombre en euros est attendu (ex. 45 ou 45,50).');
	else if (prix !== null && Math.abs(prix * 100 - Math.round(prix * 100)) > 1e-6) erreurs.push('Prix invalide : deux décimales au plus.');
	if ((t.tarif === 'fixe' || t.tarif === 'a-partir') && prix === null) erreurs.push('Indiquez le prix, ou choisissez « Sur devis ».');
	if ((t.unite ?? '').length > UNITE_MAX) erreurs.push(`L'unité est trop longue (${UNITE_MAX} caractères max).`);
	if ((t.duree ?? '').length > DUREE_MAX) erreurs.push(`La durée est trop longue (${DUREE_MAX} caractères max).`);
	return erreurs;
}

const montant = (n: number) =>
	n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });

/** Tarif affiché : « 45 € / heure », « À partir de 45 € », « Forfait : 120 € », « Sur devis » ; vide = rien. */
export function tarifTexte({ tarif, prix, unite }: ChampsTarif): string {
	if (tarif === 'devis') return 'Sur devis';
	if (!estTarif(tarif) || typeof prix !== 'number' || !Number.isFinite(prix)) return '';
	const u = unite?.trim() ?? '';
	if (u.toLowerCase() === 'forfait') return tarif === 'fixe' ? `Forfait : ${montant(prix)}` : `Forfait à partir de ${montant(prix)}`;
	return `${tarif === 'fixe' ? '' : 'À partir de '}${montant(prix)}${u ? `\u00a0/\u00a0${u}` : ''}`;
}
