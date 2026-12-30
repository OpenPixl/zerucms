/**
 * Description d'un document Grist que le site sait créer et vérifier
 * (`src/lib/grist-documents.ts`) : tables, colonnes, formules et premières
 * lignes. Un document = une entrée de `src/plugins/documents-grist.ts`.
 * Module pur.
 */

export interface ColonneGrist {
	id: string;
	/** Nom affiché (défaut : `id`). */
	label?: string;
	/** Type Grist : `Text`, `Numeric`, `Int`, `Bool`, `Date`, `Choice`, `Ref:<Table>`, `RefList:<Table>`, `Any`. */
	type: string;
	choix?: readonly string[];
	/** Colonne calculée (Python), jamais écrite par le site. */
	formule?: string;
	/** Valeur donnée à la création d'une ligne (Python), modifiable ensuite. */
	initiale?: string;
	/** Colonnes dont le changement recalcule `initiale`. */
	recalcul?: readonly string[];
	/** Référence : colonne de l'autre table affichée dans la cellule. */
	affiche?: string;
	/** Liste liée dans les deux sens à la référence `colonne` de `table`. */
	inverse?: { table: string; colonne: string };
	/** Confort dans Grist : créée avec sa table, jamais réclamée ni contrôlée dans un document existant. */
	facultative?: boolean;
	/** Montant en euros. */
	euros?: boolean;
}

export interface TableGrist {
	id: string;
	colonnes: readonly ColonneGrist[];
	/** Premières lignes, écrites seulement quand la table vient d'être créée. */
	lignes?: () => Record<string, unknown>[];
}

export const texte = (id: string, label?: string, plus: Partial<ColonneGrist> = {}): ColonneGrist => ({ id, label, type: 'Text', ...plus });
export const nombre = (id: string, label?: string, plus: Partial<ColonneGrist> = {}): ColonneGrist => ({ id, label, type: 'Numeric', ...plus });
export const entier = (id: string, label?: string, plus: Partial<ColonneGrist> = {}): ColonneGrist => ({ id, label, type: 'Int', ...plus });
export const montant = (id: string, label?: string, plus: Partial<ColonneGrist> = {}): ColonneGrist => ({ id, label, type: 'Numeric', euros: true, ...plus });
export const oui = (id: string, label?: string, plus: Partial<ColonneGrist> = {}): ColonneGrist => ({ id, label, type: 'Bool', ...plus });
export const date = (id: string, label?: string, plus: Partial<ColonneGrist> = {}): ColonneGrist => ({ id, label, type: 'Date', ...plus });
export const choix = (id: string, label: string | undefined, valeurs: readonly string[], plus: Partial<ColonneGrist> = {}): ColonneGrist => ({ id, label, type: 'Choice', choix: valeurs, ...plus });
export const ref = (id: string, label: string | undefined, table: string, affiche: string, plus: Partial<ColonneGrist> = {}): ColonneGrist => ({ id, label, type: `Ref:${table}`, affiche, ...plus });
export const liste = (id: string, label: string | undefined, table: string, affiche: string, plus: Partial<ColonneGrist> = {}): ColonneGrist => ({ id, label, type: `RefList:${table}`, affiche, ...plus });
