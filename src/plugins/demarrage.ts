/**
 * Tâches d'un plugin à faire une fois par démarrage du serveur, donc après
 * chaque publication (le serveur redémarre sur la nouvelle version). Lancées
 * en arrière-plan par `src/middleware.ts` à la première requête non
 * prérendue ; un échec est écrit dans les journaux du serveur, sans effet sur
 * le site. Jamais en développement : un site de travail n'écrit pas de
 * lui-même dans les documents de l'organisation.
 */
import { pluginActif } from './index';

let faites = false;

export function tachesDeDemarrage(): void {
	if (faites || import.meta.env.DEV) return;
	faites = true;
	if (pluginActif('facturation')) {
		void import('./facturation/lib/catalogue')
			.then((m) => m.synchroniserServices())
			.catch((err) => console.error('[facturation] services non recopiés dans Grist :', err));
	}
}
