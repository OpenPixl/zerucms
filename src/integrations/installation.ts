/**
 * Secrets saisis à l'installation (`<DATA_DIR>/installation/secrets.env`,
 * `scripts/installation.mjs`) en développement (`astro dev`) : en production,
 * `scripts/start.mjs` les charge avant de lancer le serveur. Le `.env`
 * l'emporte, comme en production (Vite donnerait sinon la priorité à
 * `process.env`).
 */

import type { AstroIntegration } from 'astro';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { dossierDonnees } from '../../scripts/donnees.mjs';
import { defini, lireSecrets } from '../../scripts/installation.mjs';

export default function installation(): AstroIntegration {
	return {
		name: 'numerik:installation',
		hooks: {
			'astro:config:setup': ({ command, config, logger }) => {
				if (command !== 'dev') return;
				const root = fileURLToPath(config.root);
				const dataDir = dossierDonnees(root);
				const fichiers = loadEnv('development', root, '');
				const charges: string[] = [];
				for (const [nom, valeur] of Object.entries(lireSecrets(dataDir))) {
					if (defini(fichiers, nom) || defini(process.env, nom)) continue;
					process.env[nom] = valeur;
					charges.push(nom);
				}
				if (charges.length) logger.info(`secrets de l'installation chargés : ${charges.join(', ')}`);
			},
		},
	};
}
