/** Appels de l'onglet « Créneaux » (route `/api/admin/creneaux`, `../api/creneaux.ts`). */
import { request } from '../../../components/admin/client';
import type { EtatCreneaux } from '../lib/creneaux-grist';

export const creneauxApi = {
	etat: () => request<EtatCreneaux>('GET', '/api/admin/creneaux'),
	/** Valeurs du formulaire telles que saisies : lues par `lireCreneau`. */
	creer: (creneau: Record<string, unknown>) =>
		request<{ ok: true; calculees: string[]; etat: EtatCreneaux | null }>('POST', '/api/admin/creneaux', { creneau }),
};
