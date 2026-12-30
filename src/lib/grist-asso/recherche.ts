/**
 * Recherche d'un·e membre par son nom depuis une page publique (« Je
 * participe », rattachement à une adhésion) : début des mots seulement, trois
 * lettres au moins, et rien d'autre que le nom — la commune n'est ajoutée
 * que pour départager des homonymes. Sans import serveur : le minimum de
 * lettres sert aussi aux formulaires.
 */
import { normalize } from '../http';
import type { MembreRecherche } from './types';

export const RECHERCHE_MIN = 3;
const LIMITE = 8;

export interface PersonneCherchable {
	membreId: number;
	prenom: string;
	nom: string;
	commune: string;
}

const mots = (t: string) => normalize(t).split(/[\s'’-]+/).filter(Boolean);

/** Assez de lettres pour chercher ? */
export const rechercheAssezLongue = (q: string) => mots(q).join('').length >= RECHERCHE_MIN;

export function chercherPersonnes(personnes: PersonneCherchable[], q: string): MembreRecherche[] {
	if (!rechercheAssezLongue(q)) return [];
	const cherches = mots(q);
	const cle = (p: PersonneCherchable) => mots(`${p.prenom} ${p.nom}`).join(' ');
	const trouves = personnes.filter((p) => {
		const siens = mots(`${p.prenom} ${p.nom}`);
		return cherches.every((c) => siens.some((m) => m.startsWith(c)));
	});
	const nombre = new Map<string, number>();
	for (const p of trouves) nombre.set(cle(p), (nombre.get(cle(p)) ?? 0) + 1);
	return trouves.slice(0, LIMITE).map((p) => ({
		membreId: p.membreId,
		prenom: p.prenom,
		nom: p.nom,
		indice: nombre.get(cle(p))! > 1 ? p.commune : '',
	}));
}
