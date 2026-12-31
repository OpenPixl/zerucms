/**
 * Bouton « Demander un devis » d'un service : page du plugin facturation
 * (service déjà coché) si les demandes en ligne sont ouvertes, sinon page
 * Contact (sujet pré-rempli), sinon aucun (`null`). `devis: false` dans la
 * fiche le masque.
 */
import type { Activity } from './activites';
import { getSitePagesState } from './site-pages-content';
import { pluginActif } from '../plugins';
import { DEVIS_HREF, devisToggle } from '../plugins/facturation';

export async function lienDevis(service: Activity): Promise<string | null> {
	if (!service.devis) return null;
	if (pluginActif('facturation') && devisToggle().enabled) return `${DEVIS_HREF}?${new URLSearchParams({ service: service.slug })}`;
	const contact = (await getSitePagesState()).find((p) => p.id === 'contact');
	return contact?.active ? `${contact.href}?${new URLSearchParams({ sujet: `Demande de devis : ${service.title}` })}` : null;
}
