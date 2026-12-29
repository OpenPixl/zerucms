import type { APIRoute } from 'astro';
import { COLS, GristError, listRecords, TABLES } from '../grist';
import { json } from '../../http';
import { limiter } from '../../limite';
import { chercherPersonnes, rechercheAssezLongue } from '../recherche';

export const prerender = false;

/** Un atelier entier peut chercher son nom depuis la même connexion. */
const LIMITE = { parVisiteur: 100, parJour: 400, total: 1000 };

/**
 * Recherche de membres par nom/prénom (« Je participe », rattachement d'un
 * membre existant). Route publique : réponse réduite au strict nécessaire
 * (`../recherche.ts`), nombre de recherches limité, requêtes du site
 * seulement (`src/middleware.ts`).
 */
export const GET: APIRoute = async (context) => {
	const q = (context.url.searchParams.get('q') ?? '').slice(0, 100);
	if (!rechercheAssezLongue(q)) return json([]);
	const refus = limiter('membres', LIMITE, context);
	if (refus) return refus;

	try {
		const c = COLS.membre;
		const personnes = (await listRecords(TABLES.membres)).map((r) => ({
			membreId: r.id,
			prenom: String(r.fields[c.prenom] ?? '').trim(),
			nom: String(r.fields[c.nom] ?? '').trim(),
			commune: String(r.fields[c.commune] ?? '').trim(),
		}));
		return json(chercherPersonnes(personnes, q));
	} catch (err) {
		const status = err instanceof GristError ? err.status : 500;
		console.error('[api/adhesion/membres]', err);
		return json({ error: 'Recherche impossible.' }, status);
	}
};
