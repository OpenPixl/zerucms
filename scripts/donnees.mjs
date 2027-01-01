/**
 * Dossier des données privées du site : comptes, journal, connexions,
 * secrets de l'installation, sauvegardes, état des publications. Seul
 * endroit qui décide de son emplacement :
 *
 * 1. `DATA_DIR` (ou l'ancien nom `AUTH_DATA_DIR`) : Docker (`/app/data` dans
 *    le conteneur, `./src/private` ou l'ancien `./data` sur le serveur) ;
 * 2. `src/private/`, à côté du contenu publié (`src/content/`) ;
 * 3. `data/`, emplacement d'avant la 0.5.41, tant qu'il contient les données
 *    du site et que `src/private/` n'en a pas : rien à déplacer pour mettre à
 *    jour (`mv data src/private`, site arrêté, pour passer au nouveau).
 *
 * `src/private/` est ignoré par git et par Docker, jamais lu par la
 * construction du site, et gardé par les mises à jour (scripts/update.mjs).
 *
 * Module sans dépendance (serveur, CLI, intégrations Astro).
 */

import { chmodSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const DOSSIER_PRIVE = 'src/private';
export const ANCIEN_DOSSIER = 'data';
/** Sous-dossiers écrits par le site : leur présence = des données sont là. */
const CONNUS = ['accounts', 'installation', 'journal', 'connexions', 'sauvegardes', 'publication'];

const contientDesDonnees = (dir) => CONNUS.some((nom) => existsSync(join(dir, nom)));

/** @param {string} [root] dossier du projet */
export function dossierDonnees(root = process.cwd()) {
	const choisi = process.env.DATA_DIR || process.env.AUTH_DATA_DIR;
	if (choisi) return resolve(choisi);
	const prive = resolve(root, DOSSIER_PRIVE);
	const ancien = resolve(root, ANCIEN_DOSSIER);
	return !contientDesDonnees(prive) && contientDesDonnees(ancien) ? ancien : prive;
}

/**
 * Crée le dossier s'il manque et le réserve au compte qui fait tourner le
 * site (droits 700). Seulement pour `src/private/` : un dossier choisi par
 * `DATA_DIR` (volume, partage d'un NAS) garde les droits qu'on lui a donnés.
 */
export function preparerDonnees(root = process.cwd()) {
	const dir = dossierDonnees(root);
	if (dir !== resolve(root, DOSSIER_PRIVE)) return dir;
	mkdirSync(dir, { recursive: true, mode: 0o700 });
	try {
		chmodSync(dir, 0o700);
	} catch {
		// Dossier d'un autre compte : les sous-dossiers sensibles ont leurs propres droits.
	}
	return dir;
}
