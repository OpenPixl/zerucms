/**
 * Adresses e-mail masquées aux robots qui moissonnent le HTML, lisibles par
 * les personnes. Appliqué à toute page HTML par le middleware
 * (`src/middleware.ts`, pages prérendues comprises : au build) : un seul
 * endroit couvre le pied de page, la page Contact, les contenus Markdown, les
 * variables `{{association.email}}`, les sections et les blocs.
 *
 * Dans le `<body>` (hors `<script>`, `<style>`, `<textarea>`, `<template>`) :
 *  - lien `href="mailto:…"` → `data-courriel="<codé>"`, sans adresse en clair
 *    (le lien n'a plus de `href` tant que le script n'est pas passé) ;
 *  - adresse dans le texte → `<span data-courriel="<codé>">nom [arobase] domaine [point] fr</span>`,
 *    lisible même sans JavaScript.
 * Codage : adresse à l'envers, en base64 (UTF-8). Un script en ligne, ajouté
 * en fin de page seulement s'il y a des adresses, remet l'adresse dans le
 * texte et dans le lien (`mailto:`, sujet `?subject=…` compris).
 *
 * Ce n'est pas une protection absolue (un robot qui exécute le JavaScript
 * lit l'adresse) : il écarte la grande majorité des moissonneurs, qui lisent
 * le HTML brut. Le `<head>` n'est pas modifié : l'adresse n'y est plus mise
 * (JSON-LD de `seo.ts` sans `email`).
 */

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu;
/** Blocs dont le texte n'est pas du texte affiché (ou qu'on ne doit pas toucher). */
const BRUT = /<(script|style|textarea|template)\b[\s\S]*?<\/\1\s*>/gi;
const MAILTO = /(\shref\s*=\s*)(["'])mailto:([^"']*)\2/i;

const coder = (adresse: string) => Buffer.from([...adresse].reverse().join(''), 'utf8').toString('base64');
const echapperAttr = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** `contact@exemple.fr` → `contact [arobase] exemple [point] fr` (sans JavaScript). */
export function adresseLisible(adresse: string): string {
	const [nom, domaine] = adresse.split('@');
	return `${nom} [arobase] ${domaine.split('.').join(' [point] ')}`;
}

/** Décode les `data-courriel` de la page (texte et liens). Gardé court : en ligne dans chaque page concernée. */
export const SCRIPT_COURRIELS = `<script>(()=>{const d=s=>[...new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)))].reverse().join('');for(const e of document.querySelectorAll('[data-courriel]')){const v=d(e.dataset.courriel);if(e.tagName==='A')e.href='mailto:'+v;else e.textContent=v;e.removeAttribute('data-courriel')}})()</script>`;

function masquerSegment(html: string): { html: string; masque: boolean } {
	let masque = false;
	// Balises et texte alternés : `<…>` puis texte jusqu'à la balise suivante.
	const sortie = html.replace(/(<[^>]*>)|([^<]+)/g, (tout, balise: string | undefined, texte: string | undefined) => {
		if (balise) {
			if (!/^<a\s/i.test(balise)) return balise;
			const m = MAILTO.exec(balise);
			if (!m) return balise;
			masque = true;
			// `&amp;` du HTML rendu au navigateur : `?subject=…&body=…`.
			return balise.replace(MAILTO, ` data-courriel="${coder(m[3].replace(/&amp;/g, '&'))}"`);
		}
		return texte!.replace(EMAIL, (adresse) => {
			masque = true;
			return `<span data-courriel="${coder(adresse)}">${echapperAttr(adresseLisible(adresse))}</span>`;
		});
	});
	return { html: sortie, masque };
}

/** Page HTML complète → adresses masquées (+ script de décodage s'il y en a). Sans `<body>` : inchangée. */
export function masquerCourriels(page: string): string {
	if (!page.includes('@')) return page;
	const ouverture = /<body\b[^>]*>/i.exec(page);
	if (!ouverture) return page;
	const debut = ouverture.index + ouverture[0].length;
	const corps = page.slice(debut);

	let masque = false;
	let resultat = '';
	let dernier = 0;
	for (const bloc of corps.matchAll(BRUT)) {
		const avant = masquerSegment(corps.slice(dernier, bloc.index));
		masque ||= avant.masque;
		resultat += avant.html + bloc[0];
		dernier = bloc.index! + bloc[0].length;
	}
	const fin = masquerSegment(corps.slice(dernier));
	masque ||= fin.masque;
	resultat += fin.html;

	if (!masque) return page;
	const fermeture = resultat.lastIndexOf('</body>');
	resultat = fermeture === -1 ? resultat + SCRIPT_COURRIELS : resultat.slice(0, fermeture) + SCRIPT_COURRIELS + resultat.slice(fermeture);
	return page.slice(0, debut) + resultat;
}
