/**
 * Fichier `.md` d'un membre (navigateur) : téléchargé depuis le formulaire,
 * rechargé pour le remplir, ou déposé dans « Ajouter un contenu » (modèle :
 * `downloadMembreTemplate`). Mêmes clés que `src/content/membres/<slug>/index.md`
 * (cf. `../lib/schema.ts`). Le serveur revalide tout à l'enregistrement.
 */
import type { Bloc } from '../../../lib/blocs';
import { SOCIAL_NETWORKS } from '../../../lib/association';
import { lireBlocsFichier, type PhotoDeposee } from '../../../components/admin/blocs-fichier';
import { contentKindProblem } from '../../../components/admin/content-import';
import { buildMarkdownFile, downloadMarkdown, keyWarnings, parseMarkdownFile, textField } from '../../../components/admin/markdown-file';
import type { InfoMembre, MembreSaisie } from '../lib/types';

export type MembreFichier = Omit<MembreSaisie, 'slug' | 'photos' | 'adherent'>;

const TEXTES = ['nom', 'accroche', 'contact', 'adresse', 'email', 'telephone', 'site', 'imageCredit'] as const;
const CONNUES = [...TEXTES, 'isPublish', 'groupe', 'reseaux', 'infos', 'cover', 'logo', 'blocs'];

/** `cover`, `logo` : images jointes au `.zip` (noms dans l'archive). */
export function membreMarkdownFile(m: MembreFichier, blocs: Record<string, Bloc>, cover?: string, logo?: string): string {
	const reseaux = Object.fromEntries(Object.entries(m.reseaux).filter(([, v]) => v.trim()));
	return buildMarkdownFile(
		'membre',
		{
			nom: m.nom,
			isPublish: m.isPublish,
			accroche: m.accroche,
			groupe: m.groupe,
			contact: m.contact,
			adresse: m.adresse,
			email: m.email,
			telephone: m.telephone,
			site: m.site,
			reseaux: Object.keys(reseaux).length ? reseaux : undefined,
			infos: m.infos.filter((i) => i.label.trim() || i.valeur.trim()),
			cover,
			imageCredit: m.imageCredit,
			logo,
			blocs: Object.keys(blocs).length ? blocs : undefined,
		},
		m.body,
	);
}

/** Lit un fichier chargé ; groupe inconnu = remarque, valeur du formulaire gardée (`undefined`). */
export function parseMembreMarkdown(
	source: string,
	groupes: string[],
	photo?: PhotoDeposee,
): { fields?: Omit<MembreFichier, 'groupe'> & { groupe?: string; cover: string; logo: string }; warnings: string[]; error?: string } {
	const { data, body, error } = parseMarkdownFile(source);
	if (!data) return { warnings: [], error };
	const autreType = contentKindProblem(data, 'membre');
	if (autreType) return { warnings: [], error: autreType };
	const warnings = keyWarnings(data, CONNUES, { order: null, adherent: null });

	const groupe = textField(data.groupe);
	const groupeConnu = !groupe || groupes.includes(groupe);
	if (!groupeConnu) warnings.push(`Groupe « ${groupe} » inconnu : groupe actuel gardé.`);

	const reseaux: Record<string, string> = {};
	for (const [cle, valeur] of Object.entries(data.reseaux && typeof data.reseaux === 'object' ? data.reseaux : {})) {
		if (SOCIAL_NETWORKS.some((r) => r.key === cle)) reseaux[cle] = textField(valeur);
		else warnings.push(`Réseau « ${cle} » ignoré (attendu : ${SOCIAL_NETWORKS.map((r) => r.key).join(', ')}).`);
	}
	const infos: InfoMembre[] = [];
	if (Array.isArray(data.infos)) {
		for (const i of data.infos) {
			const info = (i && typeof i === 'object' ? i : {}) as Record<string, unknown>;
			infos.push({ label: textField(info.label), valeur: textField(info.valeur) });
		}
	} else if (data.infos) warnings.push('« infos » ignoré : liste attendue (cf. modèle).');

	const lus = lireBlocsFichier(data.blocs, photo);
	warnings.push(...lus.warnings);
	const textes = Object.fromEntries(TEXTES.map((k) => [k, textField(data[k])])) as Record<(typeof TEXTES)[number], string>;
	return {
		fields: {
			...textes,
			isPublish: data.isPublish !== false,
			groupe: groupeConnu ? groupe : undefined,
			reseaux,
			infos,
			blocs: lus.blocs,
			cover: textField(data.cover),
			logo: textField(data.logo),
			body,
		},
		warnings,
	};
}

/** Modèle de fiche à compléter (généré dans le navigateur). */
export function downloadMembreTemplate(): void {
	downloadMarkdown(
		'modele-membre.md',
		`---
contenu: membre
nom: "Nom de la structure ou de la personne"
# Tout le reste est facultatif — retirer le « # » en début de ligne pour activer :
# accroche: "Une phrase, affichée sur la carte."
# groupe: "adresse-du-groupe"          # groupe existant (module « Membres »)
# contact: "Prénom Nom"
# adresse: |
#   1 rue de l'Exemple
#   40000 Mont-de-Marsan
# email: "contact@exemple.fr"
# telephone: "05 00 00 00 00 | 06 00 00 00 00"   # plusieurs numéros : séparés par « | »
# site: "https://www.exemple.fr"
# reseaux:
#   facebook: "https://www.facebook.com/exemple"
#   linkedin: "https://www.linkedin.com/company/exemple"
# isPublish: false                     # brouillon
#
# Informations de la fiche détaillée, autant que voulu :
# infos:
#   - { label: "Horaires", valeur: "Du mardi au samedi, 9 h - 19 h" }
#   - { label: "Spécialités", valeur: "Ce que vous proposez" }
#
# Images : fichiers déposés avec ce .md (ou dans le même .zip).
# cover: "photo.jpg"                   # haut de la carte
# imageCredit: "Photo : Prénom Nom"
# logo: "logo.png"
---

Présentation du membre, affichée sur sa fiche détaillée (facultative).
`,
	);
}
