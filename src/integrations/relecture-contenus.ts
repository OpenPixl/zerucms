/**
 * Relecture complète des contenus quand le code qui les valide change.
 *
 * Astro garde le résultat de la lecture des collections (`data-store.json` :
 * `cacheDir` en construction, `.astro/` en dev) et ne relit un fichier que
 * s'il a changé — ou si le texte de `src/content.config.ts` lui-même change.
 * Or les schémas s'appuient sur d'autres modules (catalogue des blocs
 * `src/lib/blocs.ts`, sections `src/lib/home-modules.ts`, définitions des
 * plugins et des extensions…) : un champ ajouté à un bloc (ex. l'image des
 * cartes) restait ignoré pour les contenus déjà lus, jusqu'à leur prochaine
 * modification.
 *
 * Au lancement (`astro build`, `astro dev`), une empreinte de ce code est
 * comparée à celle de la lecture précédente ; différente, les
 * `data-store.json` sont supprimés : Astro relit tout le contenu. Un contenu
 * publié sans changement de code garde le cache (construction rapide).
 * En dev, il faut donc redémarrer le serveur après avoir modifié un schéma.
 */

import type { AstroIntegration } from 'astro';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Code dont dépendent les schémas des collections (relatif à la racine du projet). */
const SOURCES = ['src/content.config.ts', 'src/lib', 'src/plugins', 'src/config', 'package.json'];
const EXTENSIONS_CODE = /\.(?:ts|mjs|js|json)$/;
/** Fichiers des extensions qui comptent : leur fiche et leurs définitions (blocs, sections). */
const FICHIERS_EXTENSION = new Set(['extension.json', 'definitions.ts']);
const DATA_STORE = 'data-store.json';
const EMPREINTE = 'empreinte-schemas.txt';

async function fichiers(chemin: string): Promise<string[]> {
	try {
		const entrees = await readdir(chemin, { withFileTypes: true });
		const listes = await Promise.all(
			entrees
				.filter((e) => !e.name.startsWith('.') && e.name !== 'node_modules')
				.map((e) => (e.isDirectory() ? fichiers(join(chemin, e.name)) : EXTENSIONS_CODE.test(e.name) ? [join(chemin, e.name)] : [])),
		);
		return listes.flat();
	} catch (err) {
		// Fichier simple (content.config.ts, package.json), ou dossier absent.
		if ((err as NodeJS.ErrnoException).code === 'ENOTDIR') return [chemin];
		return [];
	}
}

async function extensions(racine: string): Promise<string[]> {
	try {
		const dossiers = (await readdir(join(racine, 'extensions'), { withFileTypes: true })).filter((e) => e.isDirectory() && !e.name.startsWith('.'));
		return dossiers.flatMap((d) => [...FICHIERS_EXTENSION].map((f) => join(racine, 'extensions', d.name, f)));
	} catch {
		return [];
	}
}

/** Empreinte du code des schémas : chemins + contenus, dans un ordre stable. */
export async function empreinteSchemas(racine: string): Promise<string> {
	const liste = [...(await Promise.all(SOURCES.map((s) => fichiers(join(racine, s))))).flat(), ...(await extensions(racine))].sort();
	const hash = createHash('sha256');
	for (const chemin of liste) {
		const contenu = await readFile(chemin).catch(() => null);
		if (!contenu) continue;
		hash.update(relative(racine, chemin)).update('\0').update(contenu).update('\0');
	}
	return hash.digest('hex');
}

export default function relectureContenus(): AstroIntegration {
	return {
		name: 'numerik:relecture-contenus',
		hooks: {
			'astro:config:setup': async ({ config, logger }) => {
				const racine = fileURLToPath(config.root);
				const empreinte = await empreinteSchemas(racine);
				const memo = join(fileURLToPath(config.cacheDir), EMPREINTE);
				const precedente = await readFile(memo, 'utf8').catch(() => '');
				if (precedente.trim() === empreinte) return;
				const caches = [join(fileURLToPath(config.cacheDir), DATA_STORE), join(racine, '.astro', DATA_STORE)];
				await Promise.all(caches.map((f) => rm(f, { force: true })));
				// Premier passage (aucune empreinte) : rien à signaler, le cache est simplement repris à neuf.
				if (precedente) logger.info('Code des schémas modifié : tout le contenu sera relu.');
				await mkdir(fileURLToPath(config.cacheDir), { recursive: true });
				await writeFile(memo, empreinte + '\n');
			},
		},
	};
}
