/**
 * Ordre des membres et des groupes (glisser-déposer, flèches du module) :
 *  - PUT : `{ niveaux?: { <groupe>: [slugs…] }, groupes?: [slugs…] }` → une
 *          seule reconstruction (`saveOrdre()`).
 */
import type { APIRoute } from 'astro';
import { jsonError, readJson, withErrors } from '../../../lib/auth/api';
import { publishBlocked, publishChange } from '../../../lib/admin-publish';
import { saveOrdre } from '../lib/writer';

export const prerender = false;

export const PUT: APIRoute = withErrors(async ({ request, locals }) => {
	const blocked = await publishBlocked(request);
	if (blocked) return blocked;
	const body = (await readJson(request)) ?? {};
	const bruts = body.niveaux && typeof body.niveaux === 'object' ? Object.entries(body.niveaux as Record<string, unknown>) : [];
	const niveaux = Object.fromEntries(bruts.filter(([, s]) => Array.isArray(s)).map(([g, s]) => [g, (s as unknown[]).map(String)]));
	const result = await saveOrdre(niveaux, Array.isArray(body.groupes) ? body.groupes.map(String) : null);
	if (!result.applied) return jsonError(result.errors.join(' '), 422);
	return publishChange({
		request,
		user: locals.user!,
		action: 'membre.ordre',
		subject: 'Ordre des membres',
		label: 'Nouvel ordre des membres',
		applied: result.applied,
	});
});
