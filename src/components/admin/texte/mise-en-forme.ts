/**
 * Mise en forme du texte Markdown d'un contenu (page, actualité, activité),
 * appliquée à la zone de saisie : gras, italique, souligné (`<u>`, gardé
 * par `sanitize-news.ts`), titres `##` / `###`, listes, citation, lien.
 * Le texte reste du Markdown (principe « tout contenu se fait aussi par
 * fichier `.md` ») : la barre (`BarreMiseEnForme.vue`) écrit la syntaxe à la
 * place de la personne.
 *
 * Écriture par `execCommand('insertText')` quand le navigateur l'accepte :
 * Ctrl+Z annule la mise en forme comme une frappe. Sinon `setRangeText` +
 * événement `input` (le `v-model` suit dans les deux cas).
 */

export type Action = 'gras' | 'italique' | 'souligne' | 'titre' | 'sous-titre' | 'liste' | 'liste-numerotee' | 'citation' | 'lien';

export const ACTIONS: { action: Action; label: string; icon?: string; texte?: string; raccourci?: string }[] = [
	{ action: 'titre', label: 'Titre de section', texte: 'T1' },
	{ action: 'sous-titre', label: 'Sous-titre', texte: 'T2' },
	{ action: 'gras', label: 'Gras', icon: 'fa-bold', raccourci: 'b' },
	{ action: 'italique', label: 'Italique', icon: 'fa-italic', raccourci: 'i' },
	{ action: 'souligne', label: 'Souligné', icon: 'fa-underline', raccourci: 'u' },
	{ action: 'liste', label: 'Liste à puces', icon: 'fa-list-ul' },
	{ action: 'liste-numerotee', label: 'Liste numérotée', icon: 'fa-list-ol' },
	{ action: 'citation', label: 'Citation', icon: 'fa-quote-right' },
	{ action: 'lien', label: 'Lien', icon: 'fa-link', raccourci: 'k' },
];

/** Remplace `[debut, fin)` par `texte`, puis sélectionne `[selDebut, selFin)` (relatifs à `debut`). */
function remplacer(champ: HTMLTextAreaElement, debut: number, fin: number, texte: string, selDebut: number, selFin: number) {
	champ.focus();
	champ.setSelectionRange(debut, fin);
	let fait = false;
	try {
		fait = document.execCommand('insertText', false, texte);
	} catch {
		fait = false;
	}
	if (!fait || champ.value.slice(debut, debut + texte.length) !== texte) {
		champ.setRangeText(texte, debut, fin, 'end');
		champ.dispatchEvent(new Event('input', { bubbles: true }));
	}
	champ.setSelectionRange(debut + selDebut, debut + selFin);
}

/** Entoure la sélection (ou le mot `exemple`) ; retire l'entourage s'il y est déjà. */
function entourer(champ: HTMLTextAreaElement, avant: string, apres: string, exemple: string) {
	const { selectionStart: s, selectionEnd: e, value } = champ;
	if (value.slice(s - avant.length, s) === avant && value.slice(e, e + apres.length) === apres) {
		const choisi = value.slice(s, e);
		remplacer(champ, s - avant.length, e + apres.length, choisi, 0, choisi.length);
		return;
	}
	const choisi = value.slice(s, e);
	// Espaces de la sélection gardés à l'extérieur : `** mot**` ne serait pas du gras.
	const [, gauche, coeur, droite] = /^(\s*)([\s\S]*?)(\s*)$/.exec(choisi)!;
	const mot = coeur || exemple;
	const texte = `${gauche}${avant}${mot}${apres}${droite}`;
	const debut = gauche.length + avant.length;
	remplacer(champ, s, e, texte, debut, debut + mot.length);
}

/** Lignes touchées par la sélection : préfixe ajouté à chacune, ou retiré s'il y est partout. */
function prefixer(champ: HTMLTextAreaElement, prefixe: (i: number) => string, motif: RegExp) {
	const { selectionStart: s, selectionEnd: e, value } = champ;
	const debut = value.lastIndexOf('\n', s - 1) + 1;
	const finLigne = value.indexOf('\n', e);
	const fin = finLigne === -1 ? value.length : finLigne;
	const lignes = value.slice(debut, fin).split('\n');
	const partout = lignes.every((l) => !l.trim() || motif.test(l));
	const nouvelles = partout
		? lignes.map((l) => l.replace(motif, ''))
		: lignes.map((l, i) => (l.trim() ? prefixe(i) + l.replace(/^(#{1,6} |> |- |\* |\d+\. )/, '') : l));
	const texte = nouvelles.join('\n');
	remplacer(champ, debut, fin, texte, texte.length, texte.length);
}

export function appliquer(champ: HTMLTextAreaElement, action: Action): void {
	switch (action) {
		case 'gras':
			return entourer(champ, '**', '**', 'texte en gras');
		case 'italique':
			return entourer(champ, '*', '*', 'texte en italique');
		case 'souligne':
			return entourer(champ, '<u>', '</u>', 'texte souligné');
		case 'titre':
			return prefixer(champ, () => '## ', /^## /);
		case 'sous-titre':
			return prefixer(champ, () => '### ', /^### /);
		case 'liste':
			return prefixer(champ, () => '- ', /^[-*] /);
		case 'liste-numerotee':
			return prefixer(champ, (i) => `${i + 1}. `, /^\d+\. /);
		case 'citation':
			return prefixer(champ, () => '> ', /^> ?/);
		case 'lien': {
			const { selectionStart: s, selectionEnd: e, value } = champ;
			const mot = value.slice(s, e).trim() || 'texte du lien';
			const texte = `[${mot}](https://)`;
			// Adresse sélectionnée : il reste à la taper (ou à choisir une page du site).
			return remplacer(champ, s, e, texte, mot.length + 3, texte.length - 1);
		}
	}
}

/** Raccourcis Ctrl/Cmd + B, I, U, K dans la zone de saisie. */
export function raccourci(event: KeyboardEvent): Action | null {
	if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return null;
	return ACTIONS.find((a) => a.raccourci === event.key.toLowerCase())?.action ?? null;
}

/** Insère `texte` au curseur (variable, marqueur…), seul sur sa ligne si `bloc`. */
export function insererAuCurseur(champ: HTMLTextAreaElement, texte: string, bloc = false): void {
	const { selectionStart: s, selectionEnd: e, value } = champ;
	if (!bloc) return remplacer(champ, s, e, texte, texte.length, texte.length);
	const avant = value.slice(0, s);
	const apres = value.slice(e);
	const debut = avant.replace(/\s*$/, '').length;
	const fin = e + (apres.length - apres.replace(/^\s*/, '').length);
	const sep = debut ? '\n\n' : '';
	const insere = `${sep}${texte}\n\n`;
	remplacer(champ, debut, fin, insere, sep.length + texte.length, sep.length + texte.length);
}
