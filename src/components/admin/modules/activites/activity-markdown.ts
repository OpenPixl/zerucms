/**
 * Fichier `.md` d'une fiche d'activité (navigateur) : téléchargé depuis le
 * formulaire en modification, puis rechargé pour le remplir (`EditFileBar`),
 * ou déposé dans « Ajouter un contenu » pour créer une fiche (modèle :
 * `downloadActivityTemplate`).
 * Mêmes clés que `src/content/activites/<adresse>/index.md` (cf.
 * src/lib/activity-writer.ts) ; l'adresse, l'ordre et la photo restent dans
 * le formulaire. Le serveur revalide tout à l'enregistrement.
 */
import type { Bloc } from '../../../../lib/blocs';
import { SERVICES } from '../../../../lib/offre';
import { estTarif, lirePrix, TARIFS } from '../../../../lib/tarif';
import { TYPES_ACTIVITE_INSCRIPTION } from '../../../../lib/grist-asso/choices';
import { lireBlocsFichier, type PhotoDeposee } from '../../blocs-fichier';
import { contentKindProblem } from '../../content-import';
import { buildMarkdownFile, downloadMarkdown, keyWarnings, parseMarkdownFile, textField } from '../../markdown-file';

export interface ActivityFileFields {
	title: string;
	excerpt: string;
	category: string;
	isPublish: boolean;
	level: string;
	inscription: boolean;
	activiteGrist: string[];
	typeGrist: string;
	tarif: string;
	prix: number | string | null;
	unite: string;
	duree: string;
	devis: boolean;
	imageCredit: string;
	body: string;
	blocs: Record<string, Bloc>;
}

const KNOWN = ['title', 'excerpt', 'category', 'isPublish', 'level', 'inscription', 'activiteGrist', 'typeGrist', 'imageCredit', 'blocs', 'cover', ...(SERVICES ? ['tarif', 'prix', 'unite', 'duree', 'devis'] : [])];
/** Clés des sources réglées ailleurs : ignorées sans remarque (`null`) ou avec. */
const IGNORED: Record<string, string | null> = {
	order: null,
};

/** `cover` : photo de couverture jointe au `.zip` (nom dans l'archive). */
export function activityMarkdownFile(a: ActivityFileFields, cover?: string): string {
	const prix = lirePrix(a.prix);
	return buildMarkdownFile(
		'activite',
		{
			title: a.title,
			isPublish: a.isPublish,
			excerpt: a.excerpt,
			category: a.category,
			level: a.level,
			inscription: a.inscription ? undefined : false,
			activiteGrist: a.activiteGrist.length === 1 ? a.activiteGrist[0] : a.activiteGrist,
			typeGrist: a.typeGrist,
			tarif: a.tarif,
			prix: a.tarif === 'devis' ? undefined : (prix !== null && Number.isFinite(prix) ? prix : undefined),
			unite: a.unite,
			duree: a.duree,
			devis: a.devis ? undefined : false,
			cover,
			imageCredit: a.imageCredit,
			blocs: Object.keys(a.blocs).length ? a.blocs : undefined,
		},
		a.body,
	);
}

/** Lit un fichier chargé ; catégorie ou type Grist inconnus = remarque, valeur du formulaire gardée (`undefined`). */
export function parseActivityMarkdown(
	source: string,
	categories: string[],
	photo?: PhotoDeposee,
): {
	fields?: Omit<ActivityFileFields, 'category' | 'typeGrist'> & { category?: string; typeGrist?: string; cover: string };
	warnings: string[];
	error?: string;
} {
	const { data, body, error } = parseMarkdownFile(source);
	if (!data) return { warnings: [], error };
	const wrongKind = contentKindProblem(data, 'activite');
	if (wrongKind) return { warnings: [], error: wrongKind };
	const warnings = keyWarnings(data, KNOWN, IGNORED);

	const category = textField(data.category);
	if (category && !categories.includes(category)) warnings.push(`Catégorie « ${category} » inconnue : catégorie actuelle gardée.`);
	const typeGrist = textField(data.typeGrist);
	if (typeGrist && !(TYPES_ACTIVITE_INSCRIPTION as readonly string[]).includes(typeGrist)) {
		warnings.push(`Type Grist « ${typeGrist} » inconnu (attendu : ${TYPES_ACTIVITE_INSCRIPTION.join(', ')}) : ignoré.`);
	}
	const tarif = textField(data.tarif);
	const prix = lirePrix(data.prix);
	if (tarif && !estTarif(tarif)) warnings.push(`Tarif « ${tarif} » inconnu (attendu : ${TARIFS.join(', ')}) : ignoré.`);
	if (Number.isNaN(prix)) warnings.push(`Prix « ${textField(data.prix)} » illisible (ex. 45 ou 45,50) : ignoré.`);
	const grist = data.activiteGrist;
	const lus = lireBlocsFichier(data.blocs, photo);
	warnings.push(...lus.warnings);

	return {
		fields: {
			title: textField(data.title),
			excerpt: textField(data.excerpt),
			category: category && categories.includes(category) ? category : undefined,
			isPublish: data.isPublish !== false,
			level: textField(data.level),
			inscription: data.inscription !== false,
			activiteGrist: (Array.isArray(grist) ? grist : grist ? [grist] : []).map(textField).filter(Boolean),
			typeGrist: (TYPES_ACTIVITE_INSCRIPTION as readonly string[]).includes(typeGrist) ? typeGrist : typeGrist ? undefined : '',
			// Prix seul : prix fixe.
			tarif: estTarif(tarif) ? tarif : prix !== null && !Number.isNaN(prix) ? 'fixe' : '',
			prix: Number.isNaN(prix) ? null : prix,
			unite: textField(data.unite),
			duree: textField(data.duree),
			devis: data.devis !== false,
			imageCredit: textField(data.imageCredit),
			blocs: lus.blocs,
			/** Photo de couverture citée (`cover:`), à retrouver parmi les fichiers déposés. */
			cover: textField(data.cover),
			body,
		},
		warnings,
	};
}

/** Modèle de fiche à compléter (généré dans le navigateur). */
export function downloadActivityTemplate(): void {
	if (SERVICES) return downloadMarkdown('modele-service.md', MODELE_SERVICE);
	downloadMarkdown(
		'modele-activite.md',
		`---
contenu: activite
title: "Nom de l'activité"
excerpt: "Une ou deux phrases, affichées sur la carte de l'activité et dans les moteurs de recherche."
category: "adresse-de-la-categorie"   # adresse d'une catégorie existante (module « Activités »)
# Facultatif — retirer le « # » en début de ligne pour activer :
# level: "Débutant"
# isPublish: false                    # brouillon
# inscription: false                  # pas de bouton « S'inscrire »
# activiteGrist: "Nom de l'activité dans Grist"
# imageCredit: "Photo : Prénom Nom"
# Photo de couverture : fichier déposé avec ce .md (ou dans le même .zip).
# cover: "couverture.jpg"
#
# Blocs (photos, carrousel, vidéo…) : retirer les « # » ci-dessous, puis
# ajouter dans le texte la ligne [[bloc:galerie]] (ou [[bloc:video]]) seule,
# là où le bloc doit s'afficher. Les photos sont citées par leur nom de
# fichier et déposées avec ce .md (ou dans le même .zip).
# blocs:
#   galerie:
#     type: photos              # ou carrousel (2 photos au moins)
#     legende: "Légende générale facultative"
#     items:
#       - { photo: "photo-1.jpg", alt: "Ce que montre la photo" }
#       - { photo: "photo-2.jpg", alt: "Ce que montre la photo", legende: "Légende facultative" }
#   video:
#     type: video
#     lien: "https://www.youtube.com/watch?v=xxxxxxxxxxx"   # YouTube, Vimeo, Framatube ou peertube.fr
#     titre: "Titre de la vidéo"
---

Présentation de l'activité : à qui elle s'adresse, ce qu'on y fait.

## Déroulement

- Un point de liste
- Un autre point

## Infos pratiques

- **Quand :** jour, horaires
- **Où :** lieu
`,
	);
}

const MODELE_SERVICE = `---
contenu: service
title: "Nom du service"
excerpt: "Une ou deux phrases, affichées sur la carte du service et dans les moteurs de recherche."
tarif: "a-partir"                   # fixe, a-partir ou devis (« Sur devis », sans prix) ; à retirer = aucun tarif
prix: 45                            # en euros
unite: "heure"                      # facultatif : heure, jour, séance, forfait, m²…
# Facultatif — retirer le « # » en début de ligne pour activer :
# duree: "1 h 30"
# category: "adresse-de-la-categorie"   # adresse d'une catégorie existante (module « Services »)
# isPublish: false                    # brouillon
# devis: false                        # pas de bouton « Demander un devis »
# imageCredit: "Photo : Prénom Nom"
# Photo de couverture : fichier déposé avec ce .md (ou dans le même .zip).
# cover: "couverture.jpg"
#
# Blocs (photos, carrousel, vidéo…) : retirer les « # » ci-dessous, puis
# ajouter dans le texte la ligne [[bloc:galerie]] (ou [[bloc:video]]) seule,
# là où le bloc doit s'afficher. Les photos sont citées par leur nom de
# fichier et déposées avec ce .md (ou dans le même .zip).
# blocs:
#   galerie:
#     type: photos              # ou carrousel (2 photos au moins)
#     legende: "Légende générale facultative"
#     items:
#       - { photo: "photo-1.jpg", alt: "Ce que montre la photo" }
#       - { photo: "photo-2.jpg", alt: "Ce que montre la photo", legende: "Légende facultative" }
#   video:
#     type: video
#     lien: "https://www.youtube.com/watch?v=xxxxxxxxxxx"   # YouTube, Vimeo, Framatube ou peertube.fr
#     titre: "Titre de la vidéo"
---

Présentation du service : à qui il s'adresse, ce qu'il apporte.

## Ce qui est compris

- Un point de liste
- Un autre point

## Comment ça se passe

Les étapes, de la prise de contact à la livraison.
`;
