/**
 * Groupes de membres (« Conseils & Services », « Artisans »…), facultatifs :
 * `src/content/membres/_groupes.yaml` (liste, ordre = ordre du site), géré
 * depuis le module « Membres » (`writer.ts`). Sans fichier ou liste vide :
 * tous les membres en une seule grille. Même principe que
 * `src/lib/categories.ts` : lecture synchrone, fichier invalide = build en
 * échec avec un message clair.
 */
import { z } from 'astro/zod';
import { parse as parseYaml } from 'yaml';

export interface Groupe {
	/** Valeur de `groupe:` dans les fiches ; fixée à la création. */
	slug: string;
	label: string;
}

export const GROUPE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const GROUPE_LABEL_MAX = 60;

const schema = z
	.array(
		z.object({
			slug: z.string().regex(GROUPE_SLUG, 'identifiant invalide (minuscules, chiffres et tirets)'),
			label: z.string().trim().min(1, 'champ obligatoire').max(GROUPE_LABEL_MAX, `${GROUPE_LABEL_MAX} caractères au plus`),
		}),
		{ error: 'liste de groupes attendue' },
	)
	.superRefine((liste, ctx) => {
		const vus = new Set<string>();
		liste.forEach((g, i) => {
			if (vus.has(g.slug)) ctx.addIssue({ code: 'custom', path: [i, 'slug'], message: `« ${g.slug} » en double` });
			vus.add(g.slug);
		});
	});

export function parseGroupes(texte: string): Groupe[] {
	const result = schema.safeParse(parseYaml(texte) ?? []);
	if (result.success) return result.data;
	const details = result.error.issues.map((i) => `  - ${i.path.join('.') || '(fichier)'} : ${i.message}`).join('\n');
	throw new Error(`src/content/membres/_groupes.yaml invalide :\n${details}`);
}

const fichiers = import.meta.glob<string>('../../../content/membres/_groupes.yaml', { eager: true, query: '?raw', import: 'default' });
const brut = Object.values(fichiers)[0];

export const groupes: Groupe[] = brut === undefined ? [] : parseGroupes(brut);
