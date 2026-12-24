/** Groupes de membres : POST `{ label }` → ajouté en dernier dans `src/content/membres/_groupes.yaml`. */
import type { APIRoute } from 'astro';
import { jsonError, readJson, withErrors } from '../../../../lib/auth/api';
import { publishBlocked, publishChange } from '../../../../lib/admin-publish';
import { MEMBRES_HREF } from '../../index';
import { saveGroupe } from '../../lib/writer';

export const prerender = false;

export const POST: APIRoute = withErrors(async ({ request, locals }) => {
	const blocked = await publishBlocked(request);
	if (blocked) return blocked;
	const result = await saveGroupe((await readJson(request))?.label, null);
	if (!result.applied) return jsonError(result.errors.join(' '), 422);
	return publishChange({
		request,
		user: locals.user!,
		action: 'membre.groupe-ajout',
		subject: result.label!,
		label: `Groupe : ${result.label}`,
		href: MEMBRES_HREF,
		applied: result.applied,
	});
});
