/** Un groupe de membres : PUT `{ label }` → renommé ; DELETE `{ confirm: <slug> }` → retiré s'il est vide. */
import type { APIRoute } from 'astro';
import { jsonError, readJson, withErrors } from '../../../../lib/auth/api';
import { publishBlocked, publishChange } from '../../../../lib/admin-publish';
import { MEMBRES_HREF } from '../../index';
import { deleteGroupe, saveGroupe } from '../../lib/writer';

export const prerender = false;

export const PUT: APIRoute = withErrors(async ({ params, request, locals }) => {
	const blocked = await publishBlocked(request);
	if (blocked) return blocked;
	const result = await saveGroupe((await readJson(request))?.label, String(params.slug ?? ''));
	if (!result.applied) return jsonError(result.errors.join(' '), 422);
	return publishChange({
		request,
		user: locals.user!,
		action: 'membre.groupe-modification',
		subject: result.label!,
		label: `Groupe : ${result.label}`,
		href: MEMBRES_HREF,
		applied: result.applied,
	});
});

export const DELETE: APIRoute = withErrors(async ({ params, request, locals }) => {
	const slug = String(params.slug ?? '');
	const blocked = await publishBlocked(request);
	if (blocked) return blocked;
	if ((await readJson(request))?.confirm !== slug) return jsonError('Confirmation manquante.');
	const result = await deleteGroupe(slug);
	if (!result.applied) return jsonError(result.errors.join(' '), 422);
	return publishChange({
		request,
		user: locals.user!,
		action: 'membre.groupe-suppression',
		subject: result.label!,
		label: `Suppression du groupe : ${result.label}`,
		applied: result.applied,
	});
});
