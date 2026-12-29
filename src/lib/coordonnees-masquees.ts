/**
 * Adresses e-mail et numéros de téléphone masqués aux robots qui moissonnent
 * le HTML, lisibles par les personnes. Appliqué à toute page HTML par le
 * middleware (`src/middleware.ts`, pages prérendues comprises : au build) :
 * un seul endroit couvre le pied de page, la page Contact, les fiches des
 * membres, les contenus Markdown, les variables, les sections et les blocs.
 * Réglage : `confidentialite:` de `reglages.yaml` (module « Site », onglet
 * Confidentialité).
 *
 * Dans le `<body>` (hors `<script>`, `<style>`, `<textarea>`, `<template>`) :
 *  - lien `href="mailto:…"` / `href="tel:…"` → `data-masque="<codé>"` : plus
 *    de `href` tant que le script n'est pas passé ;
 *  - adresse ou numéro dans le texte → `<span data-masque="<codé>">` contenant
 *    une forme lisible sans JavaScript (`nom [arobase] domaine [point] fr`,
 *    `06 [point] 12 [point] …`) ;
 *  - adresse e-mail d'un attribut lu par les personnes (`title`,
 *    `aria-label`, `alt`) → forme lisible.
 * Dans le `<head>` : adresses e-mail du titre, des descriptions et des
 * données structurées → forme lisible. Le téléphone y reste : celui de la
 * structure sert au référencement local (JSON-LD de `seo.ts`).
 *
 * Codage : texte à l'envers, en base64 (UTF-8). Un script en ligne, ajouté
 * en fin de page seulement s'il y a quelque chose à remettre, rétablit
 * textes et liens — aussitôt, ou au clic de la personne (`clic`).
 *
 * Ce n'est pas une protection absolue : un robot qui se comporte comme un
 * navigateur lit ce qu'une personne lit. Les propriétés des îlots
 * (`<astro-island props>`) ne sont pas masquées : ne pas y mettre de coordonnées.
 */

export interface ReglageConfidentialite {
	/** Masquer adresses e-mail et téléphones aux robots. */
	masquer: boolean;
	/** N'afficher les coordonnées qu'au clic (sans effet si `masquer` est faux). */
	clic: boolean;
}

export const DEFAULT_CONFIDENTIALITE: Readonly<ReglageConfidentialite> = { masquer: true, clic: false };

const EMAIL_SRC = String.raw`[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}`;
/** Numéro français : `06 12 34 56 78`, `0612345678`, `+33 (0)6.12.34.56.78`… (même séparateur entre les paires). */
const SEP = String.raw`(?:[ \u00a0\u202f.-]|&nbsp;)`;
const TEL_SRC = String.raw`(?<![\p{L}\p{N}+/_-])(?<!\d${SEP})(?:(?:\+|00)33${SEP}?(?:\(0\)${SEP}?)?|0)[1-9](?:\d{8}|(?<sep>${SEP})\d{2}(?:\k<sep>\d{2}){3})(?![\p{L}\p{N}])(?!${SEP}\d)`;
const EMAIL = new RegExp(EMAIL_SRC, 'gu');
const COORDONNEE = new RegExp(`${EMAIL_SRC}|${TEL_SRC}`, 'gu');
/** « @ » écrit sous forme codée : même adresse pour le navigateur comme pour les robots. */
const AROBASE = /&(?:#0*64|#x0*40|commat);/gi;
/** Blocs dont le texte n'est pas du texte affiché (ou qu'on ne doit pas toucher). */
const BRUT = /<(script|style|textarea|template)\b[\s\S]*?<\/\1\s*>/gi;
/** Balise (un `>` peut figurer entre guillemets, dans un attribut) ou texte. */
const BALISE_OU_TEXTE = /(<(?:"[^"]*"|'[^']*'|[^'">])*>)|([^<]+|<)/g;
const LIEN = /(\s)href\s*=\s*(["'])((?:mailto|tel):.*?)\2/i;
const ATTRIBUT_LU = /(\s(?:title|aria-label|alt)\s*=\s*)("[^"]*"|'[^']*')/gi;

const coder = (texte: string) => Buffer.from([...texte].reverse().join(''), 'utf8').toString('base64');

/** `contact@exemple.fr` → `contact [arobase] exemple [point] fr` ; `06 12 …` → `06 [point] 12 …`. */
export function formeLisible(coordonnee: string): string {
	const [nom, domaine] = coordonnee.split('@');
	if (domaine) return `${nom} [arobase] ${domaine.split('.').join(' [point] ')}`;
	const chiffres = coordonnee.replace(/&nbsp;/g, ' ').replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
	const national = chiffres.replace(/^(?:\+|00)33/, '0');
	return national.match(/\d{1,2}/g)!.join(' [point] ');
}

/** Adresses e-mail d'un texte simple (flux RSS, description…) → forme lisible. */
export const sansCourriels = (texte: string): string => texte.replace(AROBASE, '@').replace(EMAIL, (a) => formeLisible(a));

/** Remet chaque `data-masque` de la page (texte et liens). Gardé court : en ligne dans chaque page concernée. */
const DECODER = `const d=s=>[...new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)))].reverse().join('');const m=e=>{if(!e.dataset.masque)return;const v=d(e.dataset.masque);if(e.tagName==='A')e.href=v;else e.textContent=v;e.removeAttribute('data-masque')};const t=[...document.querySelectorAll('[data-masque]')];`;
export const SCRIPT_COORDONNEES = `<script>(()=>{${DECODER}t.forEach(m)})()</script>`;
/**
 * Au clic : un lien (ou une coordonnée seule) devient un bouton « Afficher … » ;
 * premier clic = coordonnée affichée, le lien fonctionne ensuite. Un lien au
 * libellé propre (« Nous écrire ») le garde et s'ouvre dès le premier clic.
 * Coordonnée placée dans un autre lien ou un bouton : affichée aussitôt.
 */
export const SCRIPT_COORDONNEES_CLIC = `<script>(()=>{${DECODER}for(const e of t){const a=e.closest('a[data-masque]');if(a&&a!==e)continue;if(e.tagName!=='A'&&e.closest('a,button,summary,label')){m(e);continue}const s=e.tagName==='A'?[...e.querySelectorAll('[data-masque]')]:[e],h=s.map(x=>x.textContent);for(const x of s)x.textContent=d(x.dataset.masque).includes('@')?"Afficher l\\u2019e-mail":'Afficher le num\\u00e9ro';e.setAttribute('role','button');e.tabIndex=0;e.style.cursor='pointer';if(s.length){e.style.textDecoration='underline';if(e.tagName!=='A')e.style.position='relative',e.style.zIndex=10}const o=v=>{if(!v.isTrusted||(v.type==='keydown'&&v.key!=='Enter'&&v.key!==' '))return;v.preventDefault();e.removeEventListener('click',o);e.removeEventListener('keydown',o);s.forEach(m);m(e);e.removeAttribute('role');e.style.cursor=e.style.textDecoration='';if(e.tagName==='A'){e.removeAttribute('tabindex');if(!s.length)location.href=e.href}else e.tabIndex=-1};e.addEventListener('click',o);e.addEventListener('keydown',o)}})()</script>`;

function masquerSegment(html: string): { html: string; masque: boolean } {
	let masque = false;
	const sortie = html.replace(BALISE_OU_TEXTE, (tout, balise: string | undefined) => {
		if (balise) {
			const lue = balise.replace(ATTRIBUT_LU, (_, nom: string, valeur: string) => nom + sansCourriels(valeur));
			if (!/^<a\s/i.test(lue)) return lue;
			return lue.replace(LIEN, (_, espace: string, _g: string, lien: string) => {
				masque = true;
				// `&amp;` du HTML rendu au navigateur : `?subject=…&body=…`.
				return `${espace}data-masque="${coder(lien.replace(AROBASE, '@').replace(/&amp;/g, '&'))}"`;
			});
		}
		return tout.replace(AROBASE, '@').replace(COORDONNEE, (trouve) => {
			masque = true;
			return `<span data-masque="${coder(trouve.replace(/&nbsp;/g, '\u00a0'))}">${formeLisible(trouve)}</span>`;
		});
	});
	return { html: sortie, masque };
}

/** `<head>` : titre, descriptions et données structurées sans adresse e-mail. Adresses web laissées telles quelles. */
function masquerTete(tete: string): string {
	return tete
		.replace(/<title>[^<]*<\/title>/gi, (t) => sansCourriels(t))
		.replace(/(<meta\b[^>]*?\scontent\s*=\s*)("[^"]*"|'[^']*')/gi, (tout, avant: string, valeur: string) =>
			/^.https?:/i.test(valeur) ? tout : avant + sansCourriels(valeur),
		)
		.replace(/(<script\b[^>]*application\/ld\+json[^>]*>)([\s\S]*?)(<\/script>)/gi, (_, debut: string, donnees: string, fin: string) =>
			debut + donnees.replace(/"(?:[^"\\]|\\.)*"/g, (texte) => (/^"https?:/i.test(texte) ? texte : sansCourriels(texte))) + fin,
		);
}

/** Page HTML complète → coordonnées masquées (+ script s'il y en a). Sans `<body>` : inchangée. */
export function masquerCoordonnees(page: string, { masquer, clic }: ReglageConfidentialite = DEFAULT_CONFIDENTIALITE): string {
	if (!masquer) return page;
	const ouverture = /<body\b[^>]*>/i.exec(page);
	if (!ouverture) return page;
	const debut = ouverture.index + ouverture[0].length;
	const tete = masquerTete(page.slice(0, ouverture.index)) + ouverture[0];
	const corps = page.slice(debut);

	let masque = false;
	let resultat = '';
	let dernier = 0;
	const ajouter = (segment: string) => {
		const s = masquerSegment(segment);
		masque ||= s.masque;
		resultat += s.html;
	};
	for (const bloc of corps.matchAll(BRUT)) {
		ajouter(corps.slice(dernier, bloc.index));
		resultat += bloc[0];
		dernier = bloc.index! + bloc[0].length;
	}
	ajouter(corps.slice(dernier));

	if (masque) {
		const script = clic ? SCRIPT_COORDONNEES_CLIC : SCRIPT_COORDONNEES;
		const fermeture = resultat.lastIndexOf('</body>');
		resultat = fermeture === -1 ? resultat + script : resultat.slice(0, fermeture) + script + resultat.slice(fermeture);
	}
	return tete + resultat;
}
