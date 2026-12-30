/**
 * Routes des services (`src/services/pages/`), pour une entreprise seulement
 * (`structure: entreprise` de `src/content/reglages.yaml`) dont la page du
 * site « Services » est active. Ajoutées ici plutôt que dans `src/pages/` :
 * `/services` reste ainsi libre pour une page de contenu d'une association, ou
 * d'une entreprise qui n'utilise pas les fiches de services.
 *
 * Lit les fichiers directement (ni collections ni `?raw` à ce stade).
 */
import { existsSync, readFileSync } from 'node:fs';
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

export default function services(): AstroIntegration {
	return {
		name: 'numerik:services',
		hooks: {
			'astro:config:setup': ({ config, injectRoute, addWatchFile, logger }) => {
				const url = (chemin: string) => new URL(chemin, config.root);
				// `reglages.yaml` est déjà surveillé par l'intégration des plugins.
				if (yaml(lire(url('src/content/reglages.yaml')))?.structure !== 'entreprise') return;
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
