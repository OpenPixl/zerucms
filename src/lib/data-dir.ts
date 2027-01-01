/**
 * Dossier des données privées du site, hors du contenu publié et du build :
 * comptes (`accounts/`), journal, connexions, sauvegardes… `src/private/` par
 * défaut, `DATA_DIR` sinon ; règle unique : `scripts/donnees.mjs`.
 *
 * Module sans dépendance à Astro : aussi utilisé par `scripts/auth-user.ts`.
 */

import { dossierDonnees } from '../../scripts/donnees.mjs';

export function dataDir(): string {
	return dossierDonnees(process.cwd());
}
