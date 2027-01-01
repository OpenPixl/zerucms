/**
 * Créneaux Grist des fiches d'activité (garde `redacteur`, cf. `src/middleware.ts`) :
 *  - `GET`  → `EtatCreneaux` (créneaux de la saison en cours, encadrant·e·s) ;
 *  - `POST` `{ creneau }` → ajoute une ligne à la table `Activite`, rend
 *    l'état relu. Rien n'est reconstruit : le planning et l'inscription
 *    lisent Grist à chaque visite.
 */
import type { APIRoute } from 'astro';
import { json, jsonError, readJson, withErrors } from '../../../lib/auth/api';
import { GristError } from '../../../lib/grist-error';
import { logEvent } from '../../../lib/journal';
import { inscriptionEnLigne } from '../index';
import { lireCreneau } from '../lib/creneau';
import { CreneauRefuse, creerCreneau, lireCreneaux } from '../lib/creneaux-grist';

export const prerender = false;

/** Erreur → réponse lisible ; le détail technique reste dans les journaux du serveur. */
function refus(err: unknown): Response {
	if (err instanceof CreneauRefuse) return jsonError(err.message, 409);
	console.error('[api/admin/creneaux]', err);
	const message = (err as Error).message;
	if (/^Grist 40[13] /.test(message)) return jsonError("Grist refuse l'accès : le compte relié au site n'a pas le droit de modifier ce document.", 502);
	// Messages de `grist.ts` écrits pour être lus (ex. aucune saison « Actuelle »).
	if (err instanceof GristError && !/^Grist \d/.test(message)) return jsonError(message, err.status);
	return jsonError('Grist ne répond pas comme prévu : réessayez dans quelques minutes.', 502);
}

export const GET: APIRoute = withErrors(async () => {
	try {
		return json(await lireCreneaux());
	} catch (err) {
		return refus(err);
	}
});

export const POST: APIRoute = withErrors(async ({ request, locals }) => {
	const brut = (await readJson(request))?.creneau;
	if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return jsonError('Requête invalide.', 400);
	const { creneau, erreurs } = lireCreneau(brut as Record<string, unknown>, { placesObligatoires: inscriptionEnLigne() });
	if (erreurs.length) return jsonError(erreurs.join(' '), 422);
	let calculees: string[];
	try {
		({ calculees } = await creerCreneau(creneau));
	} catch (err) {
		return refus(err);
	}
	await logEvent({
		by: locals.user!,
		action: 'activite.creneau',
		label: creneau.nom,
		message: `${creneau.jour} ${creneau.debut} – ${creneau.fin}, ${creneau.publiee ? 'publié' : 'non publié'}`,
	});
	// Ligne créée : une relecture en échec ne doit pas faire croire le contraire.
	return json({ ok: true, calculees, etat: await lireCreneaux().catch(() => null) }, 201);
});
