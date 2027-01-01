/**
 * Ce que la structure propose, selon son type (`site.structure`) : des
 * **activités** pour une association, des **services** pour une entreprise.
 * Même moteur dans les deux cas (fiches et catégories, collection `activites`,
 * module d'admin, routes `/api/admin/activites*`, identifiant
 * `activites` de la page du site) ; seuls changent :
 *  - le dossier : `src/content/activites/` ou `src/content/services/`
 *    (`OFFRE_DOSSIER`) ; celui de l'autre type n'est jamais lu ;
 *  - les adresses : `/activites/<catégorie>/<slug>` et une page par catégorie,
 *    ou `/services/<slug>`, une catégorie étant un simple regroupement
 *    (facultatif) de la page `/services` — la changer ne change pas l'adresse ;
 *  - les champs : niveau et inscription, ou tarif, unité et durée
 *    (`src/lib/tarif.ts`) ;
 *  - le vocabulaire.
 * Routes `/services*` : `src/integrations/services.ts`.
 *
 * Module sans dépendance à Astro ni à Node : aussi utilisé par l'îlot Vue.
 */
import { site } from '../config/site.ts';
import { vocabulaire } from './structure.ts';

/** Le site propose des services (entreprise) plutôt que des activités. */
export const SERVICES: boolean = site.structure === 'entreprise';

/** Vocabulaire du type de structure du site. */
export const VOC = vocabulaire(site.structure);

/** Dossier des fiches et de leurs catégories, dans `src/content/`. */
export const OFFRE_DOSSIER = SERVICES ? 'services' : 'activites';

/** Page du site qui les présente. */
export const OFFRE_HREF = SERVICES ? '/services' : '/activites';

export const OFFRE = SERVICES
	? { titre: 'Services', icone: 'fa-briefcase', un: 'un service', pluriel: 'services', introuvable: 'Service introuvable' }
	: { titre: 'Activités', icone: 'fa-person-chalkboard', un: 'une activité', pluriel: 'activités', introuvable: 'Activité introuvable' };

/** Adresse publique d'une fiche. */
export function ficheHref(category: string, slug: string): string {
	return SERVICES ? `${OFFRE_HREF}/${slug}` : `${OFFRE_HREF}/${category}/${slug}`;
}

/** Adresse publique d'une catégorie (services : son groupe dans la page). */
export function categorieHref(slug: string): string {
	return SERVICES ? `${OFFRE_HREF}#${slug}` : `${OFFRE_HREF}/${slug}`;
}
