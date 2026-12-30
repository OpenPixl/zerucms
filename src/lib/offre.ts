/**
 * Ce que la structure propose, selon son type (`site.structure`) : des
 * **activités** pour une association, des **services** pour une entreprise.
 * Même moteur dans les deux cas (fiches de `src/content/activites/`,
 * catégories, module d'admin, routes `/api/admin/activites*`, identifiant
 * `activites` de la page du site) ; seuls changent :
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

/** Le site propose des services (entreprise) plutôt que des activités. */
export const SERVICES: boolean = site.structure === 'entreprise';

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
