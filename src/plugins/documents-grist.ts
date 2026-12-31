/**
 * Documents Grist que le site sait créer et vérifier (module « Site »,
 * onglet Grist ; `src/lib/grist-documents.ts`), selon le type de structure.
 * Nouveau document = une entrée ici + son schéma (`src/lib/grist-modele.ts`).
 *
 * Code serveur uniquement (schémas chargés à la demande).
 */
import type { TableGrist } from '../lib/grist-modele';
import type { Structure } from '../lib/structure';
import type { PluginId } from './catalogue';

export interface DocumentGrist {
	id: string;
	label: string;
	description: string;
	structures: readonly Structure[];
	/** Plugins qui s'en servent. */
	plugins: readonly PluginId[];
	/** Variable de l'identifiant du document. */
	variable: string;
	/** Variables de la clé d'API, par ordre de préférence. */
	cles: readonly string[];
	schema(): Promise<TableGrist[]>;
	/** À faire une fois le document créé (données du site recopiées…). */
	apres?(): Promise<unknown>;
	/** Ce qu'il reste à remplir dans Grist après la création. */
	suite: string;
}

export const DOCUMENTS_GRIST: readonly DocumentGrist[] = [
	{
		id: 'association',
		label: 'Adhésions et activités',
		description: 'Membres, cotisations, adhésions, règlements, activités, inscriptions et présences.',
		structures: ['association'],
		plugins: ['adhesion', 'activites', 'presence', 'membres'],
		variable: 'GRIST_DOC_ID',
		cles: ['GRIST_API_KEY'],
		schema: () => import('../lib/grist-asso/schema').then((m) => m.schemaAssociation()),
		suite: 'Dans Grist : vérifiez les dates de la saison (table « Saisons »), puis ajoutez vos cotisations (table « Cotisation »). Sans elles, l’adhésion en ligne n’a rien à proposer.',
	},
	{
		id: 'facturation',
		label: 'Devis et facturation',
		description: 'Clients, catalogue des services, devis et factures.',
		structures: ['entreprise'],
		plugins: ['facturation'],
		variable: 'GRIST_DOC_ID_FACTURATION',
		cles: ['GRIST_API_KEY_FACTURATION', 'GRIST_API_KEY'],
		schema: () => import('./facturation/lib/schema').then((m) => m.schemaFacturation()),
		apres: () => import('./facturation/lib/catalogue').then((m) => m.synchroniserServices()),
		suite: 'Rien d’autre à remplir : les services du site y sont recopiés tout seuls.',
	},
];
