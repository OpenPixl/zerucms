/**
 * Réglages du plugin membres : `src/content/membres.yaml` (facultatif, écrit
 * par le module « Plugins »). Les textes de la page se règlent, eux, dans le
 * module « Pages » (`src/lib/site-pages.ts`). Lecture synchrone, aussi dans
 * le navigateur ; fichier invalide = build en échec.
 */
import { z } from 'astro/zod';
import { parse as parseYaml } from 'yaml';
import { ADRESSE_DEFAUT, ADRESSE_RE } from './adresse';

const schema = z
	.strictObject({ adresse: z.string().regex(ADRESSE_RE, 'adresse au format /membres (minuscules, chiffres, tirets)') })
	.partial()
	.nullish()
	.transform((v) => v ?? {});

function parseMembresConfig(raw: string | undefined): { adresse: string } {
	const result = schema.safeParse(raw ? parseYaml(raw) : {});
	if (!result.success) {
		const details = result.error.issues.map((i) => `  - ${i.path.join('.') || '(fichier)'} : ${i.message}`).join('\n');
		throw new Error(`src/content/membres.yaml invalide :\n${details}`);
	}
	return { adresse: result.data.adresse ?? ADRESSE_DEFAUT };
}

const fichiers = import.meta.glob<string>('../../../content/membres.yaml', { eager: true, query: '?raw', import: 'default' });

export const membresConfig = parseMembresConfig(Object.values(fichiers)[0]);
