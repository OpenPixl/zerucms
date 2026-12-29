/**
 * Confidentialité (module « Site », bureau, garde dans `src/middleware.ts`) :
 *  - GET : `{ reglage, status, availability }` ;
 *  - PUT : `{ masquer, clic }` → `reglages.yaml`, puis reconstruction du
 *          site (les pages prérendues sont masquées au build), annulée si
 *          elle échoue ; `?publier=non` : rejoint le lot en attente.
 */
import type { APIRoute } from 'astro';
import { json, jsonError, readJson, withErrors } from '../../../lib/auth/api';
import { publishBlocked, publishChange } from '../../../lib/admin-publish';
import { readConfidentialite, saveConfidentialite } from '../../../lib/confidentialite-writer';
import { canPublish, readStatus } from '../../../lib/site-build';

export const prerender = false;

export const GET: APIRoute = withErrors(async () => {
	const status = await readStatus();
	return json({
		reglage: await readConfidentialite(),
		// Seule une publication en cours intéresse cet onglet à l'ouverture.
		status: status.state === 'running' ? status : { state: 'idle' },
		availability: await canPublish(),
	});
});

export const PUT: APIRoute = withErrors(async ({ request, locals }) => {
	const body = await readJson(request);
	if (typeof body?.masquer !== 'boolean' || typeof body.clic !== 'boolean') return jsonError('Requête invalide.', 400);
	const blocked = await publishBlocked(request);
	if (blocked) return blocked;
	const { masquer, clic } = body as { masquer: boolean; clic: boolean };
	const result = await saveConfidentialite({ masquer, clic });
	if ('error' in result) return jsonError(result.error, 422);
	return publishChange({
		request,
		user: locals.user!,
		action: 'site.confidentialite',
		subject: 'Site',
		label: 'Confidentialité',
		message: !masquer ? 'coordonnées non masquées' : clic ? 'coordonnées masquées, affichées au clic' : 'coordonnées masquées aux robots',
		applied: result.applied,
	});
});
