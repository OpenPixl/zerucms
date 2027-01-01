/**
 * Serveur du site en production (Node seul ou Docker), lancé et relancé par
 * le superviseur `scripts/start.mjs` (= npm start) :
 *
 * 0. nouveau site (src/content/ sans association.yaml) : copie le contenu de
 *    démonstration de `src/modeles/association/` (scripts/contenu-initial.mjs) ;
 *    Charge ensuite les secrets saisis à l'installation
 *    (`<DATA_DIR>/installation/secrets.env`, scripts/installation.mjs : le
 *    .env l'emporte) et génère `AUTH_SECRET` s'il manque ;
 * 1. compare l'empreinte de l'état courant (version du modèle, SITE_URL,
 *    contenu de src/content/ — cf. releases.mjs) à celle du site en place
 *    (`dist/build-info.json`) ;
 * 2. si elles diffèrent (premier démarrage, mise à jour du modèle, domaine ou
 *    contenu changés hors publication) : bascule sur une version de
 *    `.releases/` déjà construite avec cette empreinte s'il y en a une
 *    (construite à l'avance par `update.sh`), sinon `npm run build` dans
 *    `.releases/<horodatage>`, puis `dist` pointe dessus. Pendant ce temps le
 *    site ne répond pas (le serveur n'est pas encore lancé) ;
 * 3. sert le site (`dist/server/entry.mjs`, gestionnaire de l'adaptateur
 *    Node) derrière la porte du mode maintenance (scripts/maintenance.mjs :
 *    page « Site en maintenance » avec progression pendant une restauration,
 *    ou maintenance manuelle décidée dans l'Espace Admin), puis retire un
 *    éventuel reste de maintenance de restauration (la manuelle reste).
 *
 * Le serveur HTTP écoute DÈS LE DÉPART : pendant une construction au
 * démarrage (premier lancement d'une image Docker, mise à jour…), les
 * visiteurs voient la page « Le site est en cours de préparation » avec sa
 * progression, au lieu d'une erreur de connexion.
 *
 * `SITE_URL` absente (ni .env, ni environnement, ni assistant
 * d'installation) : adresse provisoire `http://localhost:<port>` pour
 * construire, signalée par `ZERUCMS_ADRESSE_PROVISOIRE` ; l'assistant
 * d'installation demande la vraie (src/lib/installation.ts).
 *
 * Build en échec : l'ancien site est servi s'il existe (message d'erreur
 * dans les logs), sinon arrêt avec le code 1. Les publications depuis
 * l'Espace Admin construisent elles-mêmes (src/lib/site-build.ts) : leur
 * build-info.json correspond, le redémarrage qui suit ne reconstruit pas.
 *
 * `SITE_ROOT` : dossier du projet (défaut : dossier courant), comme la publication.
 */

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RELEASES_DIR, computeFingerprint, findRelease, pruneReleases, readBuildInfo, releaseStamp, swapDist } from './releases.mjs';
import { installerContenuInitial } from './contenu-initial.mjs';
import { preparerDonnees } from './donnees.mjs';
import { avancerMaintenance, fermerMaintenance, lireMaintenance, nomAssociation, ouvrirMaintenance, porteMaintenance } from './maintenance.mjs';
import { assurerAuthSecret, chargerSecrets } from './installation.mjs';

const root = resolve(process.env.SITE_ROOT || process.cwd());
const log = (message) => console.log(`[démarrage] ${message}`);

async function buildIfNeeded() {
	// Nouveau site : contenu de démonstration, avant l'empreinte (qui inclut src/content/).
	installerContenuInitial(root);
	const current = await computeFingerprint(root, process.env.SITE_URL);
	const built = await readBuildInfo(root);
	const serverEntry = join(root, 'dist/server/entry.mjs');

	if (built?.fingerprint === current.fingerprint && existsSync(serverEntry)) {
		log(`site à jour (version ${built.version}, construit le ${built.builtAt}).`);
		return;
	}

	const reason = !built
		? 'aucun site construit'
		: built.version !== current.version
			? `nouvelle version du modèle (${built.version} → ${current.version})`
			: built.siteUrl !== current.siteUrl
				? `adresse du site changée (${built.siteUrl || '—'} → ${current.siteUrl || '—'})`
				: 'contenu modifié';

	// Déjà construite à l'avance (mise à jour, publication…) : simple bascule.
	const ready = await findRelease(root, current.fingerprint);
	if (ready) {
		await swapDist(root, ready);
		log(`${reason} : version déjà construite (${ready}), aucune construction.`);
		return;
	}

	log(`construction du site : ${reason}…`);

	// Page « préparation » pendant la construction (sauf maintenance déjà en
	// cours : restauration reprise, maintenance manuelle). Retirée une fois le
	// serveur prêt (fin du fichier).
	const page = !lireMaintenance(dataDir);
	if (page) ouvrirMaintenance(dataDir, 'Préparation du site', 'Préparation…', built ? 'mise-a-jour' : 'preparation');

	const release = releaseStamp();
	const outDir = join(RELEASES_DIR, release);
	await mkdir(join(root, RELEASES_DIR), { recursive: true });
	const started = Date.now();
	const status = await construire(outDir, page ? (etape, progression) => avancerMaintenance(dataDir, { etape, progression }) : () => {});

	if (status !== 0) {
		await rm(join(root, outDir), { recursive: true, force: true });
		if (existsSync(serverEntry)) {
			console.error(`[démarrage] ÉCHEC de la construction : l'ancienne version du site reste en ligne. Corriger l'erreur ci-dessus puis redémarrer.`);
			return;
		}
		console.error('[démarrage] ÉCHEC de la construction et aucun site existant : arrêt.');
		process.exit(1);
	}

	await swapDist(root, release);
	await pruneReleases(root).catch(() => {});
	log(`site construit en ${Math.round((Date.now() - started) / 1000)} s.`);
}

/**
 * `npm run build` dans `outDir`, sortie recopiée dans les logs et lue pour la
 * progression (mêmes repères que `suiviDuBuild` de src/lib/site-build.ts).
 * @returns {Promise<number>} code de sortie
 */
function construire(outDir, avancer) {
	return new Promise((resolveStatus) => {
		const child = spawn('npm', ['run', '-s', 'build'], {
			cwd: root,
			env: { ...process.env, ASTRO_OUT_DIR: outDir },
			stdio: ['ignore', 'pipe', 'inherit'],
		});
		let reste = '';
		let pages = 0;
		child.stdout.on('data', (chunk) => {
			process.stdout.write(chunk);
			const lignes = (reste + chunk.toString()).split('\n');
			reste = lignes.pop() ?? '';
			for (const ligne of lignes) {
				if (ligne.includes('Syncing content')) avancer('Lecture du contenu…', 15);
				else if (ligne.includes('Building server entrypoints')) avancer('Construction du site…', 22);
				else if (ligne.includes('prerendering static routes')) avancer('Création des pages…', 35);
				else if (/[├└]─ \/.*\.html/.test(ligne)) avancer(`Création des pages (${++pages})…`, Math.min(70, 35 + pages / 2));
				else {
					const image = ligne.match(/▶ .*\((\d+)\/(\d+)\)\s*$/);
					if (image) avancer(`Optimisation des images (${image[1]}/${image[2]})…`, 70 + (20 * Number(image[1])) / Number(image[2]));
					else if (ligne.includes('build:cli')) avancer('Finalisation…', 90);
				}
			}
		});
		child.on('error', () => resolveStatus(1));
		child.on('close', (code) => resolveStatus(code ?? 1));
	});
}

const dataDir = preparerDonnees(root);

// Secrets saisis à l'installation (Espace Admin) : complètent le .env, qui l'emporte.
const charges = chargerSecrets(dataDir);
if (charges.length) log(`secrets de l'installation chargés : ${charges.join(', ')}.`);
if (assurerAuthSecret(dataDir)) log("AUTH_SECRET absent : généré et gardé dans installation/secrets.env (dossier des données privées).");

const port = process.env.PORT ? Number(process.env.PORT) : 4321;
const host = process.env.HOST || 'localhost';

// Adresse publique inconnue (image Docker lancée telle quelle…) : provisoire,
// demandée par l'assistant d'installation.
if (!process.env.SITE_URL?.trim()) {
	process.env.SITE_URL = `http://localhost:${port}`;
	process.env.ZERUCMS_ADRESSE_PROVISOIRE = '1';
	log(`SITE_URL absente : adresse provisoire ${process.env.SITE_URL} (à indiquer dans l'assistant d'installation, ou SITE_URL dans le .env).`);
}

// Serveur lancé ici (et non par l'adaptateur) pour placer la porte du mode
// maintenance devant les pages prérendues, servies avant tout middleware ;
// à l'écoute avant la construction (page « préparation »).
/** @type {((req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void) | null} */
let handler = null;
const enPreparation = (_req, res) => {
	res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '30', 'cache-control': 'no-store' });
	res.end('Site en cours de préparation, réessayez dans un instant.');
};
/**
 * Adresse réelle de la connexion ajoutée à la fin de `X-Forwarded-For`, comme
 * le ferait un proxy : l'en-tête reçu peut être inventé par le visiteur quand
 * aucun proxy ne précède (cf. `adresseVisiteur()` de src/lib/limite.ts).
 */
const noterAdresse = (req) => {
	const recu = req.headers['x-forwarded-for'];
	req.headers['x-forwarded-for'] = [recu, req.socket.remoteAddress].filter(Boolean).join(', ');
};
const traiter = (req, res) => {
	noterAdresse(req);
	return (handler ?? enPreparation)(req, res);
};
const server = createServer(porteMaintenance(traiter, { dataDir, nom: () => nomAssociation(root) }));
await new Promise((ok, ko) => {
	server.once('error', ko);
	server.listen(port, host, ok);
});
log(`serveur à l'écoute sur http://${host}:${port}`);

await buildIfNeeded();

process.env.ASTRO_NODE_AUTOSTART = 'disabled';
({ handler } = await import(pathToFileURL(join(root, 'dist/server/entry.mjs')).href));
log('site prêt.');
// Image Docker seule : le superviseur garde cette version (scripts/start.mjs).
process.send?.('pret');
// Fin du redémarrage qui suit une restauration ou de la préparation (ou reste
// d'un serveur arrêté en cours de route). Une maintenance manuelle (Espace
// Admin) est gardée, ou remise si l'opération l'avait mise de côté.
const maintenance = lireMaintenance(dataDir);
if (maintenance?.manuel) log('site en maintenance (manuelle : à lever depuis l\'Espace Admin, module « Site »).');
else if (maintenance) {
	fermerMaintenance(dataDir);
	log(lireMaintenance(dataDir) ? 'mode maintenance terminé : le site reste hors ligne, comme avant (à lever depuis le module « Site »).' : 'mode maintenance terminé.');
}

// Arrêt demandé (docker stop, update.sh, systemd, Ctrl-C) : on termine les
// requêtes en cours puis on sort. Sans ce gestionnaire, Node lancé en PID 1
// (conteneur sans `init`) ignore SIGTERM et Docker attend 10 s avant de le tuer.
let arretEnCours = false;
function arreter(signal) {
	if (arretEnCours) return;
	arretEnCours = true;
	log(`${signal} reçu : arrêt du serveur.`);
	server.close(() => process.exit(0));
	server.closeIdleConnections();
	// Requête qui traîne (flux, client lent) : on n'attend pas plus de 5 s.
	setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', () => arreter('SIGTERM'));
process.on('SIGINT', () => arreter('SIGINT'));
