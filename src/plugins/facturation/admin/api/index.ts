/** Module « Facturation » : clients, devis, factures et catalogue des services, remis à jour d'après les fiches du site (`GET`), et réglages utiles au module. */
import type { APIRoute } from 'astro';
import { json } from '../../../../lib/auth/api';
import { isGotenbergEnabled } from '../../../../lib/gotenberg';
import { facturationConfig } from '../../lib/config';
import { catalogueAJour } from '../../lib/catalogue';
import { charger } from '../../lib/documents';
import { traiter } from './erreurs';

export const prerender = false;

export const GET: APIRoute = () =>
	traiter('api/admin/facturation', async () => {
		const [donnees, catalogue] = await Promise.all([charger(), catalogueAJour()]);
		return json({
			...donnees,
			...catalogue,
			reglages: {
				modesPaiement: facturationConfig.factures.modesPaiement,
				validiteJours: facturationConfig.devis.validiteJours,
				pdf: isGotenbergEnabled(),
			},
		});
	});
