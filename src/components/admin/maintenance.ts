/**
 * État du mode maintenance partagé par la barre (pastille « Maintenance »)
 * et le module « Site ». Lu sur `/__maintenance` (public, servi par la porte
 * de `scripts/maintenance.mjs`), mis à jour par le module après chaque action.
 */
import { ref } from 'vue';

/** `true` quand le site est en maintenance (les membres connectés le voient quand même). */
export const enMaintenance = ref(false);

export async function chargerMaintenance(): Promise<void> {
	try {
		const res = await fetch('/__maintenance', { cache: 'no-store' });
		const etat = res.ok ? ((await res.json()) as { etat: string }) : null;
		enMaintenance.value = Boolean(etat && etat.etat !== 'aucune');
	} catch {
		// Information seulement : rien à signaler.
	}
}

/**
 * Après le lancement d'une tâche en maintenance (mise à jour, restauration) :
 * attend que le serveur annonce la maintenance (`/__maintenance`, quelques
 * secondes au plus), puis ouvre la page de suivi (barre de progression) à une
 * adresse unique (`/?maintenance=<horodatage>`) : jamais une page d'accueil
 * gardée en cache par le navigateur ou l'hébergeur, qui ne se rafraîchirait
 * pas d'elle-même.
 */
export async function rejoindreSuiviMaintenance(): Promise<void> {
	for (let essai = 0; essai < 10; essai++) {
		try {
			const res = await fetch('/__maintenance', { cache: 'no-store' });
			const etat = res.ok ? ((await res.json()) as { etat: string }) : null;
			if (etat && etat.etat !== 'aucune') break;
		} catch {
			// Serveur déjà en train de redémarrer : la page de suivi prendra le relais.
			break;
		}
		await new Promise((r) => setTimeout(r, 500));
	}
	window.location.assign(`/?maintenance=${Date.now()}`);
}
