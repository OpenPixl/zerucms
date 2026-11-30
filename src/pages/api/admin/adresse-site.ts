/**
 * Adresse publique du site (`SITE_URL`), module « Site » (bureau, garde dans
 * `src/middleware.ts`) :
 *  - GET : `{ valeur, provisoire, fixee }` ;
 *  - PUT : `{ adresse }` → gardée dans `<DATA_DIR>/installation/secrets.env`
 *          (complète le `.env`), puis reconstruction du site en mode
 *          maintenance (l'adresse sert aux liens absolus : partage, RSS,
 *          sitemap, e-mails). Ancienne adresse remise si la construction
 *          échoue. Refusé si `SITE_URL` vient du `.env` (qui l'emporte).
 * Utile surtout pour une image Docker lancée sans `.env` (NAS…) : adresse
 * provisoire au départ, saisie dans l'assistant d'installation, puis ici.
 */
import type { APIRoute } from 'astro';
import { json, jsonError, readJson, withErrors } from '../../../lib/auth/api';
import { dataDir } from '../../../lib/data-dir';
import { ecrireAdresse, etatAdresse, lireAdresse } from '../../../lib/installation';
import { logEvent } from '../../../lib/journal';
import { canPublish, isPublishing, publish } from '../../../lib/site-build';
import { ecrireSecrets, lireSecrets } from '../../../../scripts/installation.mjs';
import { fermerMaintenance, ouvrirMaintenance } from '../../../../scripts/maintenance.mjs';

export const prerender = false;

export const GET: APIRoute = withErrors(async () => json(etatAdresse()));

export const PUT: APIRoute = withErrors(async ({ request, locals }) => {
	const user = locals.user!;
	const actuelle = etatAdresse();
	if (actuelle.fixee) return jsonError("L'adresse est fixée par le fichier .env du serveur (SITE_URL) : la changer là, puis redémarrer.", 409);
	const body = (await readJson(request)) ?? {};
	const lue = lireAdresse(typeof body.adresse === 'string' ? body.adresse.trim().slice(0, 200) : '');
	if ('error' in lue) return jsonError(lue.error, 422);
	if (lue.url === actuelle.valeur && !actuelle.provisoire) return jsonError("C'est déjà l'adresse du site.", 422);

	const availability = await canPublish();
	if (!availability.ok) return jsonError(availability.reason!, 503);
	if (isPublishing()) return jsonError('Une publication est en cours, réessayez dans une minute.', 409);

	const avant = { env: process.env.SITE_URL, garde: lireSecrets(dataDir()).SITE_URL ?? '', provisoire: actuelle.provisoire };
	const restaurer = async () => {
		ecrireSecrets(dataDir(), { SITE_URL: avant.garde });
		process.env.SITE_URL = avant.env;
		if (avant.provisoire) process.env.ZERUCMS_ADRESSE_PROVISOIRE = '1';
	};
	ecrireAdresse(lue.url);
	await logEvent({ by: user, action: 'site.adresse', label: 'Site', message: `${actuelle.provisoire ? 'adresse provisoire' : actuelle.valeur} → ${lue.url}` });

	const maintenance = !import.meta.env.DEV;
	if (maintenance) ouvrirMaintenance(dataDir(), 'Adresse du site', 'Préparation…', 'mise-a-jour');
	const started = await publish({ label: 'Adresse du site', by: user, maintenance, onFailure: restaurer });
	if (!started.started) {
		await restaurer();
		if (maintenance) fermerMaintenance(dataDir());
		return jsonError(started.reason ?? 'La reconstruction du site ne peut pas démarrer.', 409);
	}
	return json({ ok: true, adresse: lue.url }, 202);
});
