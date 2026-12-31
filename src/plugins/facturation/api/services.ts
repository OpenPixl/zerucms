/** Services proposés dans la demande de devis d'un site sans service publié (`GET`, lignes actives de la table Grist `Services`). */
import type { APIRoute } from 'astro';
import { json } from '../../../lib/http';
import { listerServices } from '../lib/catalogue';
import { GristError } from '../lib/grist';

export const prerender = false;

export const GET: APIRoute = async () => {
	try {
		const services = (await listerServices()).map(({ id, libelle, description }) => ({ id, libelle, description }));
		return json({ services }, 200);
	} catch (err) {
		if (err instanceof GristError) {
			console.error('[api/facturation/services]', err);
			return json({ services: [] }, 200);
		}
		throw err;
	}
};
