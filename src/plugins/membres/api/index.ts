/**
 * Module « Membres » (groupes `redacteur` / `admin`, garde dans `src/middleware.ts`) :
 *  - GET  : fiches des sources (brouillons compris) + vignettes, groupes,
 *           état de la dernière publication, disponibilité de la publication ;
 *  - POST : `{ membre, cover?, logo? }` (cf. `images.ts`) →
 *           crée `src/content/membres/<slug>/` puis reconstruit le site.
 */
import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { json, jsonError, readJson, withErrors } from '../../../lib/auth/api';
import { publishBlocked, publishChange } from '../../../lib/admin-publish';
import { canPublish, readStatus } from '../../../lib/site-build';
import { membreHref } from '../index';
import { listMembreSources, readGroupesSource, readMembreInput, saveMembre } from '../lib/writer';
import { lireImage } from './images';

export const prerender = false;

/** Au-delà, le résultat de la dernière publication n'est plus rappelé dans le module. */
const RAPPEL_MS = 24 * 60 * 60 * 1000;

export const GET: APIRoute = withErrors(async () => {
	const sources = await listMembreSources();
	// Vignettes : images du site construit (une fiche toute neuve n'en a pas encore).
	const construits = new Map(sources.length ? (await getCollection('membres')).map((e) => [e.id, e.data.cover ?? e.data.logo]) : []);
	const membres = await Promise.all(
		sources.map(async ({ slug, nom, isPublish, groupe, adherent }) => {
			const image = construits.get(slug);
			return {
				slug,
				nom,
				isPublish,
				groupe,
				adherent,
				href: membreHref(slug),
				thumbnail: image ? (await getImage({ src: image, width: 128, height: 80, fit: 'contain' })).src : null,
			};
		}),
	);
	const status = await readStatus();
	const fini = status.finishedAt ? Date.parse(status.finishedAt) : 0;
	const recent = status.state === 'running' || status.state === 'idle' || Date.now() - fini < RAPPEL_MS;
	return json({ membres, groupes: await readGroupesSource(), status: recent ? status : { state: 'idle' }, availability: await canPublish() });
});

export const POST: APIRoute = withErrors(async ({ request, locals }) => {
	const blocked = await publishBlocked(request);
	if (blocked) return blocked;
	const body = (await readJson(request)) ?? {};
	const cover = lireImage(body.cover, 'Photo');
	const logo = lireImage(body.logo, 'Logo');
	if ('error' in cover) return jsonError(cover.error);
	if ('error' in logo) return jsonError(logo.error);

	const saisie = readMembreInput(body.membre);
	const result = await saveMembre(saisie, null, { cover: cover.change, logo: logo.change });
	if (!result.applied) return jsonError(result.errors.join(' '), 422);
	return publishChange({
		request,
		user: locals.user!,
		action: 'membre.ajout',
		subject: result.nom!,
		label: `Membre : ${result.nom}`,
		href: saisie.isPublish ? result.href : undefined,
		message: saisie.isPublish ? undefined : 'brouillon',
		applied: result.applied,
	});
});
