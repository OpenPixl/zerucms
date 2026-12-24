/**
 * Manifeste du plugin membres (lu par la config Astro, cf. `../manifests.ts`).
 * Le reste du plugin : `README.md` de ce dossier. Document Grist de
 * l'association facultatif : choix parmi les adhérent·e·s à jour.
 */
import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import type { PluginManifest } from '../manifests';
import { ENV_GRIST_ASSO } from '../../lib/grist-asso/manifeste';
import { ADRESSE_DEFAUT, ADRESSE_RE } from './lib/adresse';

const route = (pattern: string, fichier: string) => ({ pattern, entrypoint: `src/plugins/membres/${fichier}` });

/** `adresse:` de `src/content/membres.yaml` (validée en entier au build par `lib/config.ts`). */
function adresse(root: URL): string {
	let valeur: unknown;
	try {
		valeur = parseYaml(readFileSync(new URL('src/content/membres.yaml', root), 'utf8'))?.adresse;
	} catch {
		return ADRESSE_DEFAUT;
	}
	if (valeur === undefined || valeur === null) return ADRESSE_DEFAUT;
	if (typeof valeur !== 'string' || !ADRESSE_RE.test(valeur)) {
		throw new Error(`src/content/membres.yaml invalide :\n  - adresse : adresse au format /membres (minuscules, chiffres, tirets), reçu « ${String(valeur)} »`);
	}
	return valeur;
}

export default {
	id: 'membres',
	routes: (root) => [
		route(adresse(root), 'pages/membres.astro'),
		route(`${adresse(root)}/[slug]`, 'pages/membre.astro'),
		// Module « Membres » de l'Espace Admin (garde `redacteur` : src/middleware.ts).
		route('/api/admin/membres', 'api/index.ts'),
		route('/api/admin/membres/ordre', 'api/ordre.ts'),
		route('/api/admin/membres/adherents', 'api/adherents.ts'),
		route('/api/admin/membres/groupes', 'api/groupes/index.ts'),
		route('/api/admin/membres/groupes/[slug]', 'api/groupes/[slug].ts'),
		route('/api/admin/membres/[slug]', 'api/[slug].ts'),
	],
	env: ENV_GRIST_ASSO,
} satisfies PluginManifest;
