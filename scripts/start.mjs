/**
 * Démarrage du site en production (Node seul ou Docker) :
 *
 *   npm start     (= node --env-file-if-exists=.env scripts/start.mjs)
 *
 * Petit superviseur : lance le serveur (`scripts/serveur.mjs` : construction
 * si besoin, puis serveur HTTP) et le RELANCE quand il s'arrête pour passer
 * sur une nouvelle version — publication ou restauration depuis l'Espace
 * Admin (`src/lib/site-build.ts` sort avec `CODE_RELANCE`). Aucun outil
 * à installer (PM2, systemd…) : `npm start` suffit, Ctrl+C arrête tout.
 *
 * Tout autre arrêt du serveur (erreur, signal) arrête aussi le superviseur,
 * avec le même code : un gestionnaire éventuel (Docker `restart`, systemd)
 * fait alors son travail habituel. SIGTERM / SIGINT / SIGHUP reçus sont
 * transmis au serveur, qui termine les requêtes en cours.
 *
 * Image Docker seule (`ZERUCMS_IMAGE_SEULE`, cf. scripts/versions-image.mjs) :
 * le code lancé est le plus récent entre celui de l'image et celui installé
 * dans le volume par le bouton « Mettre à jour ». Une version qui s'arrête
 * avant d'avoir annoncé « prêt » est écartée, la suivante est lancée. Image
 * remplacée à la main : le contenu est sauvegardé avant de démarrer.
 */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { menageVersions, noterEchecDemarrage, noterEnLigne, racineImage, relierDist, versionEnLigne, versionsLancables } from './versions-image.mjs';

/** Code de sortie du serveur qui demande une relance (cf. site-build.ts). */
const CODE_RELANCE = 75;
const serveur = fileURLToPath(new URL('./serveur.mjs', import.meta.url));
const log = (message) => console.log(`[démarrage] ${message}`);

let enfant;
let arret = false;

// ── Image Docker seule : choix de la version ─────────────────────────────────
const imageRoot = racineImage();
const dataDir = resolve(process.env.DATA_DIR || join(process.cwd(), 'data'));
/** Versions qui n'ont pas démarré depuis le lancement du conteneur. */
const ecartees = new Set();

/** Version à lancer, ou `null` (toutes écartées). */
function choisir() {
	return versionsLancables(imageRoot, dataDir).find((v) => !ecartees.has(v.root)) ?? null;
}

/**
 * Autre version que la dernière servie : contenu, comptes et journal
 * sauvegardés avant qu'elle n'y touche. Une mise à jour par le bouton a déjà
 * fait la sienne et noté sa version. Notée avant le lancement : un conteneur
 * qui redémarre en boucle ne chasse pas les anciennes sauvegardes.
 */
function sauvegarderAvant(version) {
	const avant = versionEnLigne(dataDir);
	if (avant === version.version) return;
	if (existsSync(join(version.root, 'src/content/association.yaml'))) {
		log(`version ${avant ?? 'inconnue'} → ${version.version} : sauvegarde du contenu…`);
		const { status } = spawnSync(process.execPath, ['scripts/sauvegarde.mjs', 'creer', 'avant mise à jour', '--garder', '5'], {
			cwd: version.root,
			stdio: 'inherit',
		});
		if (status !== 0) console.error('[démarrage] Sauvegarde impossible (message ci-dessus) : le site démarre quand même.');
	}
	noterEnLigne(dataDir, version.version);
}

/** Le serveur répond : les versions devenues inutiles sont supprimées. */
function versionPrete(version) {
	// L'image, ou une version précédente du volume, sert de secours.
	const secours = version.image ? null : versionsLancables(imageRoot, dataDir).find((v) => !v.image && v.root !== version.root && !ecartees.has(v.root));
	menageVersions(dataDir, version.image ? [] : [version.version, ...(secours ? [secours.version] : [])]);
}

/** Version arrêtée avant d'être prête : écartée. Rend `true` si une autre peut prendre le relais. */
function ecarter(version) {
	ecartees.add(version.root);
	const suivante = choisir();
	if (!suivante) return false;
	console.error(`[démarrage] La version ${version.version} n'a pas démarré : retour à la version ${suivante.version}.`);
	noterEchecDemarrage(dataDir, version.version, suivante.version);
	// Retirée du volume : le bouton « Mettre à jour » pourra la réinstaller.
	if (!version.image) rmSync(version.root, { recursive: true, force: true });
	return true;
}

/** Une erreur de rangement (disque plein…) n'empêche jamais le site de démarrer. */
function sansBloquer(action) {
	try {
		action();
	} catch (err) {
		console.error(`[démarrage] ${err.message}`);
	}
}

function lancer() {
	const version = imageRoot ? choisir() : null;
	if (version) {
		if (!version.image) log(`version ${version.version} installée par l'Espace Admin (image : ${versionsLancables(imageRoot, dataDir).find((v) => v.image).version}).`);
		sansBloquer(() => sauvegarderAvant(version));
		sansBloquer(() => relierDist(imageRoot, version, dataDir));
	}
	let pret = false;

	// Mêmes options Node (`--env-file-if-exists=.env` : un .env modifié est
	// relu à chaque relance), même dossier ; ZERUCMS_SUPERVISE indique au
	// serveur qu'il sera relancé.
	enfant = spawn(process.execPath, [...process.execArgv, version ? join(version.root, 'scripts/serveur.mjs') : serveur, ...process.argv.slice(2)], {
		stdio: version ? ['inherit', 'inherit', 'inherit', 'ipc'] : 'inherit',
		...(version ? { cwd: version.root } : {}),
		env: { ...process.env, ZERUCMS_SUPERVISE: '1', ...(version ? { PWD: version.root } : {}) },
	});
	enfant.on('message', (message) => {
		if (message !== 'pret' || pret) return;
		pret = true;
		sansBloquer(() => versionPrete(version));
	});
	enfant.on('exit', (code, signal) => {
		if (code === CODE_RELANCE && !arret) {
			log('nouvelle version : relance du serveur…');
			lancer();
			return;
		}
		if (version && !pret && !arret && ecarter(version)) {
			lancer();
			return;
		}
		process.exit(code ?? (signal ? 1 : 0));
	});
}

for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
	process.on(signal, () => {
		arret = true;
		enfant?.kill(signal === 'SIGHUP' ? 'SIGTERM' : signal);
	});
}

lancer();
