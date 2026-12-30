/**
 * Accès à Grist (serveur, clé d'API, identifiants des documents) :
 * variables `GRIST_*` lues **à chaque usage**. Elles viennent du `.env`, qui
 * l'emporte, sinon de `<DATA_DIR>/installation/secrets.env`, écrit par
 * l'assistant d'installation et par le module « Site », onglet Grist
 * (`src/lib/grist-documents.ts`) : une valeur saisie là vaut aussitôt, sans
 * redémarrage. Une extension qui importe ces variables par leur nom
 * (`astro:env/server`) les voit au redémarrage suivant.
 *
 * Code serveur uniquement.
 */
import { getSecret } from 'astro:env/server';

/** Première variable renseignée de la liste, sinon `undefined`. */
export function secretGrist(...noms: string[]): string | undefined {
	for (const nom of noms) {
		const valeur = getSecret(nom);
		if (typeof valeur === 'string' && valeur) return valeur;
	}
	return undefined;
}

export const serveurGrist = () => secretGrist('GRIST_BASE_URL')?.replace(/\/+$/, '');
