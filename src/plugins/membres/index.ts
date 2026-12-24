/**
 * Ce que le plugin membres fournit au reste du site — toujours à travers ce
 * fichier ou `pluginActif('membres')`.
 */
import { membresConfig } from './lib/config';

/** Page publique « Les membres » ; la fiche d'un membre est à `<MEMBRES_HREF>/<slug>`. */
export const MEMBRES_HREF = membresConfig.adresse;
export const membreHref = (slug: string) => `${MEMBRES_HREF}/${slug}`;
