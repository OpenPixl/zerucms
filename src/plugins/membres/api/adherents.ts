/**
 * Adhérent·e·s à jour de cotisation (Grist), pour créer une fiche
 * (groupes `redacteur` / `admin`, garde dans `src/middleware.ts`) :
 *  - GET       : `{ disponible, adherents }` (nom, commune, droit à l'image) ;
 *  - GET ?id=  : coordonnées d'une personne, demandées une à une.
 */
import type { APIRoute } from 'astro';
import { json, jsonError } from '../../../lib/auth/api';
import { adherentsDisponibles, listAdherents, readAdherent } from '../lib/adherents';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
	const id = url.searchParams.get('id');
	if (!adherentsDisponibles()) return id === null ? json({ disponible: false, adherents: [] }) : jsonError('Document Grist non configuré.', 404);
	try {
		if (id === null) return json({ disponible: true, adherents: await listAdherents() });
		const adherent = await readAdherent(Number(id));
		return adherent ? json(adherent) : jsonError('Adhérent·e introuvable, ou plus à jour de cotisation.', 404);
	} catch (err) {
		// Détail (adresse du document…) dans les journaux du serveur seulement.
		console.error('[api/admin/membres/adherents]', err);
		return jsonError('Liste des adhérent·e·s indisponible : Grist ne répond pas. La saisie à la main reste possible.', 502);
	}
};
