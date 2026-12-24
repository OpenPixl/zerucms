/** Types d'une fiche de membre partagés par le serveur (`writer.ts`) et le module d'admin. Module pur. */
import type { Bloc } from '../../../lib/blocs';

/** Clé des membres sans groupe dans un nouvel ordre (jamais un identifiant de groupe). */
export const SANS_GROUPE = '_sans';

export interface InfoMembre {
	label: string;
	valeur: string;
}

/** Adhérent·e à jour de cotisation, proposé·e à la création d'une fiche. */
export interface Adherent {
	id: number;
	nom: string;
	commune: string;
	/** Accord donné pour l'utilisation de son image (`Membres.Droit_image`). */
	droitImage: boolean;
}

export interface AdherentCoordonnees {
	email: string;
	telephone: string;
	adresse: string;
}

export interface MembreSaisie {
	/** Ligne de la table Grist `Membres` dont vient la fiche (`null` : saisie à la main). Jamais affichée. */
	adherent: number | null;
	/** Création seulement (déduit du nom s'il est vide). */
	slug: string;
	nom: string;
	accroche: string;
	isPublish: boolean;
	/** Identifiant du groupe, vide = aucun. */
	groupe: string;
	contact: string;
	adresse: string;
	email: string;
	telephone: string;
	site: string;
	reseaux: Record<string, string>;
	infos: InfoMembre[];
	imageCredit: string;
	body: string;
	blocs: Record<string, Bloc>;
	/** Photos des blocs à enregistrer, sous la valeur du champ qui les cite. */
	photos?: Record<string, { type: string; data: string }>;
}

export interface MembreSource extends Omit<MembreSaisie, 'photos'> {
	order: number;
	cover: string | null;
	logo: string | null;
}
