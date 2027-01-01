/**
 * Routes des services (`src/services/pages/`), pour une entreprise seulement
 * (`structure: entreprise` de `src/content/reglages.yaml`) dont la page du
 * site « Services » est active. Ajoutées ici plutôt que dans `src/pages/` :
 * `/services` reste ainsi libre pour une page de contenu d'une association, ou
 * d'une entreprise qui n'utilise pas les fiches de services.
 *
 * Lit les fichiers directement (ni collections ni `?raw` à ce stade).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { parse as parseYaml } from 'yaml';

const lire = (file: URL) => {
	try {
		return readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
	} catch {
		return '';
	}
};

/** Fichier illisible : `null`, l'erreur précise est donnée ensuite par la lecture du contenu. */
const yaml = (texte: string): any => {
	try {
		return parseYaml(texte);
	} catch {
		return null;
	}
};

/** Nombre de fiches (`<dossier>/<slug>/index.md`) ; 0 si le dossier manque. */
const fichesDe = (dossier: URL): number => {
	try {
		return readdirSync(dossier).filter((slug) => existsSync(new URL(`${slug}/index.md`, dossier))).length;
	} catch {
		return 0;
	}
};

export default function services(): AstroIntegration {
	return {
		name: 'numerik:services',
		hooks: {
			'astro:config:setup': ({ config, injectRoute, addWatchFile, logger }) => {
				const url = (chemin: string) => new URL(chemin, config.root);
				// `reglages.yaml` est déjà surveillé par l'intégration des plugins.
				if (yaml(lire(url('src/content/reglages.yaml')))?.structure !== 'entreprise') return;
				// Dossier des associations (`OFFRE_DOSSIER`, src/lib/offre.ts) : jamais lu ici, le dire plutôt que de l'ignorer.
				const anciennes = fichesDe(url('src/content/activites/'));
				if (anciennes) logger.warn(`${anciennes} fiche(s) ignorée(s) dans src/content/activites/ : les services d'une entreprise sont dans src/content/services/. Déplacez-y celles à garder.`);
				const pagesSite = url('src/content/pages/_pages-site.md');
				addWatchFile(pagesSite);
				const entete = lire(pagesSite).match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
				if (yaml(entete)?.pages?.activites?.active === false) return;
				if (['index.md', 'index.mdx', '_group.md'].some((f) => existsSync(url(`src/content/pages/services/${f}`)))) {
					logger.warn(
						'Page « Services » non construite : une page de contenu occupe déjà l’adresse /services. Supprimez-la, ou désactivez la page « Services » (module « Pages »).',
					);
					return;
				}
				injectRoute({ pattern: '/services', entrypoint: fileURLToPath(url('src/services/pages/index.astro')) });
				injectRoute({ pattern: '/services/[slug]', entrypoint: fileURLToPath(url('src/services/pages/[slug].astro')) });
			},
		},
	};
}
