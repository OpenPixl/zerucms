/**
 * Choix « Membres affichés », proposé séparément par la page dédiée
 * (`src/lib/site-pages.ts`) et par chaque section « Membres »
 * (`../sections/definitions.ts`). Module pur : aussi utilisé par l'îlot d'admin.
 */
export const OPTIONS_AFFICHAGE = [
	{ value: '4', label: 'Les 4 premiers' },
	{ value: '8', label: 'Les 8 premiers' },
	{ value: 'tous', label: 'Tous, en une seule grille' },
	{ value: 'groupes', label: 'Tous, rangés par groupe' },
];

/** Choix qui fait apparaître les titres des groupes. */
export const PAR_GROUPE = 'groupes';

/**
 * Titres propres à une page ou à une section, une ligne par groupe
 * (`<slug>: Titre affiché`) ; groupe absent = son nom. Texte simple : reste
 * lisible et modifiable dans le fichier `.md`.
 */
export function lireTitresGroupes(texte: string): Record<string, string> {
	const titres: Record<string, string> = {};
	for (const ligne of texte.split('\n')) {
		const [, slug, titre] = ligne.match(/^\s*([a-z0-9-]+)\s*:\s*(.*?)\s*$/) ?? [];
		if (slug && titre) titres[slug] = titre;
	}
	return titres;
}

export function ecrireTitresGroupes(titres: Record<string, string>): string {
	return Object.entries(titres)
		.map(([slug, titre]) => [slug, titre.replace(/\s+/g, ' ').trim()])
		.filter(([, titre]) => titre)
		.map(([slug, titre]) => `${slug}: ${titre}`)
		.join('\n');
}
