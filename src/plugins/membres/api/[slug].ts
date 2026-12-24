/**
 * Un membre (groupes `redacteur` / `admin`, garde dans `src/middleware.ts`) :
 *  - GET    : fiche des sources + aperçus des images ;
 *  - PUT    : `{ membre, cover, logo }` (cf. `images.ts`) → même dossier, site
 *             reconstruit, sauvegarde remise si échec ;
 *  - DELETE : `{ confirm: <slug> }` → dossier retiré, site reconstruit.
 */
import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { json, jsonError, readJson, withErrors } from '../../../lib/auth/api';
import { publishBlocked, publishChange } from '../../../lib/admin-publish';
import { blocPhotoUrls } from '../../../lib/bloc-images';
import { deleteMembre, readMembreInput, readMembreSource, saveMembre } from '../lib/writer';
import { lireImage } from './images';

export const prerender = false;

export const GET: APIRoute = withErrors(async ({ params }) => {
	const source = await readMembreSource(String(params.slug ?? ''));
	if (!source) return jsonError('Membre introuvable dans les sources.', 404);
	// Aperçus : images du site construit (la source n'est pas servie).
	const construit = (await getCollection('membres')).find((e) => e.id === source.slug)?.data;
	return json({
		...source,
		coverUrl: construit?.cover ? (await getImage({ src: construit.cover, width: 640, height: 360, fit: 'cover' })).src : null,
		logoUrl: construit?.logo ? (await getImage({ src: construit.logo, width: 240 })).src : null,
		blocPhotoUrls: await blocPhotoUrls(`membres/${source.slug}`, source.blocs),
	});
});

export const PUT: APIRoute = withErrors(async ({ params, request, locals }) => {
	const blocked = await publishBlocked(request);
	if (blocked) return blocked;
	const body = (await readJson(request)) ?? {};
	const cover = lireImage(body.cover, 'Photo');
	const logo = lireImage(body.logo, 'Logo');
	if ('error' in cover) return jsonError(cover.error);
	if ('error' in logo) return jsonError(logo.error);

	const saisie = readMembreInput(body.membre);
	const result = await saveMembre(saisie, String(params.slug ?? ''), { cover: cover.change, logo: logo.change });
	if (!result.applied) return jsonError(result.errors.join(' '), result.errors[0]?.includes('introuvable') ? 404 : 422);
	return publishChange({
		request,
		user: locals.user!,
		action: 'membre.modification',
		subject: result.nom!,
		label: `Modification : ${result.nom}`,
		href: saisie.isPublish ? result.href : undefined,
		message: saisie.isPublish ? undefined : 'brouillon',
		applied: result.applied,
	});
});

export const DELETE: APIRoute = withErrors(async ({ params, request, locals }) => {
	const slug = String(params.slug ?? '');
	const blocked = await publishBlocked(request);
	if (blocked) return blocked;
	const body = await readJson(request);
	if (body?.confirm !== slug) return jsonError('Confirmation manquante.');
	const result = await deleteMembre(slug);
	if (!result.applied) return jsonError(result.errors.join(' '), 404);
	return publishChange({
		request,
		user: locals.user!,
		action: 'membre.suppression',
		subject: result.nom!,
		label: `Suppression : ${result.nom}`,
		message: slug,
		applied: result.applied,
	});
});
