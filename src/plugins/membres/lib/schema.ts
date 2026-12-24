/**
 * Champs d'une fiche de membre (en-tête de `src/content/membres/<slug>/index.md`) :
 * règles partagées par la collection `membres` (`src/content.config.ts`, qui y
 * ajoute photos et blocs) et l'écriture depuis l'admin (`writer.ts`).
 * Seul le nom est obligatoire. Un `groupe:` inconnu n'est pas une erreur au
 * build : le membre s'affiche hors groupe.
 */
import { z } from 'astro/zod';
import { SOCIAL_NETWORKS } from '../../../lib/association';

export const INFOS_MAX = 20;

const texte = (max: number) =>
	z
		.string({ error: 'texte attendu (entre guillemets)' })
		.trim()
		.max(max, `${max} caractères au plus`)
		.nullish()
		.transform((v) => v || undefined);

const lien = z
	.string({ error: 'adresse web attendue' })
	.trim()
	.max(300, '300 caractères au plus')
	.refine((v) => !v || /^https?:\/\/[^\s.]+\.\S+$/i.test(v), 'adresse web attendue (https://…)')
	.nullish()
	.transform((v) => v || undefined);

export const membreFields = z.object({
	/** Nom de la structure ou de la personne. */
	nom: z.string({ error: 'champ obligatoire' }).trim().min(1, 'champ obligatoire').max(120, '120 caractères au plus'),
	/** Ligne de la table Grist `Membres` dont vient la fiche ; repère interne, jamais affiché. */
	adherent: z.number().int().positive().nullish().transform((v) => v ?? undefined),
	/** Une phrase, sur la carte et en tête de la fiche. */
	accroche: texte(200),
	/** `false` = brouillon, absent du site. */
	isPublish: z.boolean().default(true),
	groupe: texte(60),
	/** Position dans le groupe (croissant). */
	order: z.number().default(999),
	/** Personne(s) à contacter, en bas de la carte. */
	contact: texte(120),
	adresse: texte(300),
	email: texte(200).refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), 'adresse e-mail attendue'),
	/** Un ou plusieurs numéros, séparés par « | ». */
	telephone: texte(120),
	site: lien,
	reseaux: z
		.strictObject(Object.fromEntries(SOCIAL_NETWORKS.map(({ key }) => [key, lien])))
		.nullish()
		.transform((v) => Object.fromEntries(Object.entries(v ?? {}).filter((e): e is [string, string] => Boolean(e[1])))),
	/** Informations libres de la fiche (« Horaires », « Spécialités »…). */
	infos: z
		.array(
			z.object({
				label: z.string({ error: 'intitulé attendu' }).trim().min(1, 'intitulé obligatoire').max(80, '80 caractères au plus'),
				valeur: z.string({ error: 'texte attendu (entre guillemets)' }).trim().min(1, 'texte obligatoire').max(1000, '1000 caractères au plus'),
			}),
		)
		.max(INFOS_MAX, `${INFOS_MAX} informations au plus`)
		.nullish()
		.transform((v) => v ?? []),
	imageCredit: texte(120),
});
