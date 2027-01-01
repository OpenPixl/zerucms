/**
 * Versions du modèle installées par le bouton « Mettre à jour » d'un site
 * sous **Docker**, dans son volume `/app/data` : image seule (`docker run -v
 * …:/app/data`, NAS ; docs/deploiement.md partie F) ou `docker-compose.yml` du
 * modèle (dossiers montés à part, partie A).
 *
 * Un conteneur ne peut pas remplacer sa propre image. Le bouton « Mettre à
 * jour » installe donc la nouvelle version du code dans le volume, à côté de
 * celle de l'image (`scripts/update.mjs`, `miseAJourImage()`) :
 *
 *   <DATA_DIR>/modele/<X.Y.Z>/     code, node_modules, .releases/, dist
 *       src/content → contenu du site ; extensions → extensions du site
 *       .pret                      écrit en dernier : version complète
 *   <DATA_DIR>/modele/en-ligne.json  dernière version servie
 *
 * Le superviseur (`scripts/start.mjs`, toujours celui de l'image) lance la
 * plus récente entre l'image et le volume : une mise à jour survit au
 * remplacement du conteneur, une image plus récente reprend la main. Une
 * version qui ne démarre pas est écartée au profit de la suivante.
 *
 * `ZERUCMS_IMAGE_SEULE` (posée par `scripts/docker-entrypoint.sh`) : dossier
 * du code de l'image (`/app`). Nom d'origine : aussi posée avec des dossiers
 * montés à part. Absente (Node seul, contenu resté dans le conteneur) : rien
 * de tout cela ne s'applique.
 *
 * Module sans dépendance.
 */

import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Fichier qui marque une version entièrement installée et construite. */
export const PRET = '.pret';
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

export const racineImage = (env = process.env) => (env.ZERUCMS_IMAGE_SEULE ? resolve(env.ZERUCMS_IMAGE_SEULE) : null);
export const dossierModele = (dataDir) => join(dataDir, 'modele');

export function lireVersion(root) {
	try {
		return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version ?? '';
	} catch {
		return '';
	}
}

/** Ordre de deux versions X.Y.Z (< 0, 0, > 0) ; illisible = la plus ancienne. */
export function comparer(a, b) {
	const [x, y] = [a, b].map((v) => VERSION.exec(v)?.slice(1).map(Number) ?? [-1, -1, -1]);
	return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** Le Node en marche convient-il à `engines.node` (forme `>=X.Y.Z`) du code de `root` ? */
export function nodeSuffisant(root, node = process.versions.node) {
	try {
		const voulu = /^>=\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).engines?.node ?? '');
		return !voulu || comparer(node, [voulu[1], voulu[2] ?? 0, voulu[3] ?? 0].join('.')) >= 0;
	} catch {
		return false;
	}
}

/** Dossiers de versions du volume (complètes ou non). */
function dossiersDeVersions(dataDir) {
	try {
		return readdirSync(dossierModele(dataDir)).filter((nom) => VERSION.test(nom));
	} catch {
		return [];
	}
}

/**
 * Versions que le conteneur peut lancer, dans l'ordre à essayer.
 * @returns {{ version: string, root: string, image: boolean }[]}
 */
export function versionsLancables(imageRoot, dataDir) {
	const image = { version: lireVersion(imageRoot), root: imageRoot, image: true };
	const volume = dossiersDeVersions(dataDir)
		.map((version) => ({ version, root: join(dossierModele(dataDir), version), image: false }))
		.filter((v) => existsSync(join(v.root, PRET)) && lireVersion(v.root) === v.version && nodeSuffisant(v.root));
	// À version égale, celle de l'image d'abord.
	return [image, ...volume].sort((a, b) => comparer(b.version, a.version) || Number(b.image) - Number(a.image));
}

/** Supprime les versions du volume autres que `garder` (~500 Mo chacune). */
export function menageVersions(dataDir, garder) {
	for (const version of dossiersDeVersions(dataDir)) {
		if (!garder.includes(version)) rmSync(join(dossierModele(dataDir), version), { recursive: true, force: true });
	}
	rmSync(join(dossierModele(dataDir), '.travail'), { recursive: true, force: true });
}

const fichierEnLigne = (dataDir) => join(dossierModele(dataDir), 'en-ligne.json');

/** Dernière version servie, ou `null` (inconnue : site d'avant ce mécanisme, ou neuf). */
export function versionEnLigne(dataDir) {
	try {
		return JSON.parse(readFileSync(fichierEnLigne(dataDir), 'utf8')).version ?? null;
	} catch {
		return null;
	}
}

export function noterEnLigne(dataDir, version) {
	mkdirSync(dossierModele(dataDir), { recursive: true });
	const fichier = fichierEnLigne(dataDir);
	writeFileSync(`${fichier}.tmp`, JSON.stringify({ version, date: new Date().toISOString() }));
	renameSync(`${fichier}.tmp`, fichier);
}

/**
 * Relie le contenu et les extensions du site au code d'une version du volume :
 * là où l'image les trouve elle-même, `<DATA_DIR>/contenu` (volume unique,
 * lien suivi) ou `/app/src/content` (dossier monté à part).
 */
export function relierDonnees(root, imageRoot) {
	for (const chemin of ['src/content', 'extensions']) {
		const cible = realpathSync(join(imageRoot, chemin));
		rmSync(join(root, chemin), { recursive: true, force: true });
		symlinkSync(cible, join(root, chemin));
	}
}

/**
 * `/app/dist` suit la version lancée quand elle vient du volume : les
 * commandes tapées dans le conteneur (`node dist/cli/auth-user.mjs …`)
 * continuent de marcher après son remplacement. Version de l'image : lien
 * retiré, `serveur.mjs` pose le sien.
 */
export function relierDist(imageRoot, version, dataDir) {
	const dist = join(imageRoot, 'dist');
	const info = lstatSync(dist, { throwIfNoEntry: false });
	const versVolume = info?.isSymbolicLink() && readlinkSync(dist).startsWith(dossierModele(dataDir));
	if (version.image) {
		if (versVolume) rmSync(dist);
	} else if (!info || info.isSymbolicLink()) {
		rmSync(dist, { force: true });
		symlinkSync(join(version.root, 'dist'), dist);
	}
}

/** Mise à jour annoncée réussie dont la version n'a pas démarré : résultat corrigé (module « Mise à jour »). */
export function noterEchecDemarrage(dataDir, version, revenue) {
	const fichier = join(dataDir, 'publication', 'mise-a-jour.json');
	try {
		const resultat = JSON.parse(readFileSync(fichier, 'utf8'));
		if (resultat.version !== version) return;
		const message = `La version ${version} n'a pas démarré : le site est revenu tout seul en version ${revenue}. Votre contenu n'a pas changé.`;
		writeFileSync(fichier, JSON.stringify({ ...resultat, etat: 'echec', fin: new Date().toISOString(), message }, null, 2));
	} catch {
		// Pas de mise à jour lancée depuis l'Espace Admin.
	}
}
