/**
 * Aperçu du texte d'un contenu dans l'éditeur plein écran (`EditeurPleinEcran.vue`) :
 * Markdown → HTML nettoyé comme sur le site (`sanitize-news.ts`), variables
 * `{{association.…}}` remplacées (`page-variables.ts`), marqueurs
 * `[[bloc:<id>]]` montrés par un repère (le bloc lui-même est rendu au build).
 *
 * Moteur CommonMark (`mdast-util-from-markdown`), proche de celui du site :
 * l'aperçu sert à relire la mise en forme, le site publié fait foi.
 */
import { fromMarkdown } from 'mdast-util-from-markdown';
import { toHast } from 'mdast-util-to-hast';
import { toHtml } from 'hast-util-to-html';
import { BLOC_TYPES, type Bloc } from '../../../lib/blocs';
import { applyPageVariables } from '../../../lib/page-variables';
import { sanitizeNewsHtml } from '../../../lib/sanitize-news';

const echapper = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function apercuHtml(markdown: string, blocs: Record<string, Bloc>): string {
	const arbre = fromMarkdown(markdown.replace(/\r\n?/g, '\n'));
	const html = sanitizeNewsHtml(toHtml(toHast(arbre, { allowDangerousHtml: true }), { allowDangerousHtml: true }));
	return applyPageVariables(html).replace(/<p>\[\[bloc:([a-z0-9-]+)\]\]<\/p>/g, (_, id: string) => {
		const def = blocs[id] ? BLOC_TYPES[blocs[id].type] : undefined;
		const libelle = def ? `${def.label} · ${id}` : `Bloc inconnu : ${id}`;
		return `<div class="apercu-bloc"><i class="fa-solid ${def?.icon ?? 'fa-triangle-exclamation'}" aria-hidden="true"></i> ${echapper(libelle)}</div>`;
	});
}
