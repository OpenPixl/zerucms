/**
 * Type de structure du site : `association` (défaut) ou `entreprise`
 * (auto-entrepreneur, micro-entreprise). Choisi dans l'assistant
 * d'installation, écrit dans `structure:` de `src/content/reglages.yaml`
 * (lu par `src/config/site.ts` : `site.structure`). Il décide :
 *  - des plugins proposés (`structures` du catalogue `src/plugins/catalogue.ts`) ;
 *  - du vocabulaire de l'Espace Admin et des textes par défaut (ci-dessous) ;
 *  - de ce que le site présente : activités ou services (`src/lib/offre.ts`) ;
 *  - des mentions légales et du contenu d'exemple (`src/modeles/entreprise/`,
 *    appliqué par l'assistant : `src/lib/installation.ts`).
 * Les noms techniques (`association.yaml`, `{{association.nom}}`…) ne changent pas.
 *
 * Module pur : aussi utilisé dans le navigateur.
 */

export const STRUCTURES = ['association', 'entreprise'] as const;
export type Structure = (typeof STRUCTURES)[number];

export function estStructure(v: unknown): v is Structure {
	return typeof v === 'string' && (STRUCTURES as readonly string[]).includes(v);
}

export interface Vocabulaire {
	/** Choix de l'assistant d'installation. */
	choix: string;
	choixAide: string;
	/** « Association » / « Entreprise » (module, titres). */
	titre: string;
	/** « l'association » / « l'entreprise ». */
	la: string;
	/** « de l'association » / « de l'entreprise ». */
	de: string;
	/** Libellé du numéro légal principal. */
	numero: string;
	/** Personne responsable (mentions légales). */
	responsable: string;
	/** À qui est réservé l'Espace Admin (formulaire de connexion). */
	acces: string;
	/** À qui s'adresser pour un mot de passe ou un droit manquant. */
	recours: string;
	/** Lecteurs des pages réservées : « réservée aux … ». */
	reserveeAux: string;
	/** Exemple de menu déroulant. */
	exempleMenu: string;
}

export const VOCABULAIRE: Record<Structure, Vocabulaire> = {
	association: {
		choix: 'Association',
		choixAide: 'Association loi 1901 : adhésions, activités, bénévoles, partenaires.',
		titre: 'Association',
		la: "l'association",
		de: "de l'association",
		numero: 'Numéro RNA',
		responsable: 'Président·e',
		acces: "Réservé au bureau et aux animateur·rice·s de l'association.",
		recours: 'un membre du bureau',
		reserveeAux: "aux bénévoles de l'association",
		exempleMenu: 'Association',
	},
	entreprise: {
		choix: 'Auto-entrepreneur',
		choixAide: 'Micro-entreprise (entreprise individuelle) : services, devis et factures.',
		titre: 'Entreprise',
		la: "l'entreprise",
		de: "de l'entreprise",
		numero: 'Numéro SIRET',
		responsable: 'Entrepreneur·e (prénom et nom)',
		acces: "Réservé aux personnes qui gèrent le site de l'entreprise.",
		recours: "la personne qui administre le site",
		reserveeAux: 'aux personnes qui ont un compte sur ce site',
		exempleMenu: 'À propos',
	},
};

export const vocabulaire = (s: Structure): Vocabulaire => VOCABULAIRE[s];
