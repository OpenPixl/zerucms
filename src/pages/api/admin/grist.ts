/**
 * Serveur et documents Grist du site (module « Site », onglet Grist, bureau :
 * garde `/api/admin/grist` de `src/middleware.ts`). Logique :
 * `src/lib/grist-documents.ts`. Sans reconstruction du site.
 *  - GET : `{ etat }` (la clé n'est jamais renvoyée, seulement « renseignée ») ;
 *  - POST `{ action, … }` : `serveur` (vérifié avant d'être gardé),
 *    `espaces`, `creer`, `rattacher`, `detacher`, `verifier`, `completer`.
 * Journal : `grist` (jamais la clé).
 */
import type { APIRoute } from 'astro';
import { json, jsonError, readJson, withErrors } from '../../../lib/auth/api';
import {
	completerDocument,
	creerDocument,
	detacherDocument,
	enregistrerServeur,
	ErreurGrist,
	etatGrist,
	libelleDocument,
	listerEspaces,
	rattacherDocument,
	verifierDocument,
} from '../../../lib/grist-documents';
import { logEvent } from '../../../lib/journal';

export const prerender = false;

const texte = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export const GET: APIRoute = withErrors(async () => json({ etat: etatGrist() }));

export const POST: APIRoute = withErrors(async ({ request, locals }) => {
	const b = (await readJson(request)) ?? {};
	const noter = (label: string, message: string, outcome: 'ok' | 'echec' = 'ok') => logEvent({ by: locals.user!, action: 'grist', label, message, outcome });
	const ecritures: Record<string, () => Promise<{ label: string; message: string; reponse: object }>> = {
		serveur: async () => {
			await enregistrerServeur({ url: texte(b.url, 300), cle: texte(b.cle, 300) });
			const etat = etatGrist();
			return { label: 'Serveur Grist', message: `${etat.url}${texte(b.cle, 1) ? ', clé remplacée' : ''}`, reponse: { etat } };
		},
		creer: async () => {
			await creerDocument(b.document, b.espace, texte(b.nom, 100));
			return { label: libelleDocument(b.document), message: `document « ${texte(b.nom, 100)} » créé`, reponse: { etat: etatGrist() } };
		},
		rattacher: async () => {
			await rattacherDocument(b.document, texte(b.adresse, 500));
			return { label: libelleDocument(b.document), message: 'document rattaché', reponse: { etat: etatGrist() } };
		},
		detacher: async () => {
			detacherDocument(b.document);
			return { label: libelleDocument(b.document), message: 'document détaché', reponse: { etat: etatGrist() } };
		},
		completer: async () => {
			const v = await completerDocument(b.document);
			return {
				label: libelleDocument(b.document),
				message: `ajouté : ${[...v.tables, ...v.colonnes].join(', ') || 'rien'}`,
				reponse: { verification: await verifierDocument(b.document) },
			};
		},
	};
	try {
		if (b.action === 'espaces') return json({ espaces: await listerEspaces(b.document) });
		if (b.action === 'verifier') return json({ verification: await verifierDocument(b.document) });
		const ecriture = typeof b.action === 'string' && Object.hasOwn(ecritures, b.action) ? ecritures[b.action] : null;
		if (!ecriture) return jsonError('Action inconnue.', 400);
		const { label, message, reponse } = await ecriture();
		await noter(label, message);
		return json(reponse);
	} catch (err) {
		if (!(err instanceof ErreurGrist)) throw err;
		if (b.action === 'creer' || b.action === 'completer') await noter('Document Grist', err.message, 'echec');
		return jsonError(err.message, 422);
	}
});
