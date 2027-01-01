/**
 * Bibliothèque des pages du site : pages communes à tous les sites du
 * template (Accueil, Activités…), écrites dans le code (`src/pages/*.astro`)
 * mais réglées par chaque association depuis le module « Pages » :
 *  - activée ou non (désactivée = absente du menu ET introuvable, 404 ;
 *    l'accueil reste toujours actif) ;
 *  - lien dans le menu de navigation : libellé, position, visibilité ;
 *  - textes (titres, accroches…), variables `{{association.nom}}` admises ;
 *    l'accueil est composé de modules (`src/lib/home-modules.ts`).
 *
 * Seuls les écarts aux valeurs par défaut ci-dessous sont enregistrés, dans
 * `src/content/pages/_pages-site.md` (collection `sitePages`, frontmatter
 * `pages: { <id>: { active, label, order, show, textes } }`).
 *
 * Ajouter une page = une entrée dans `SITE_PAGES` (+ lecture de ses textes
 * avec `getSitePage()` dans la page `.astro`, et suppression du HTML
 * prérendu si désactivée : `src/integrations/site-pages.ts`).
 *
 * Module sans dépendance à Astro ni à Node : aussi utilisé par l'îlot Vue.
 */

import { DEFAULT_HOME, validateHomeModules, type HomeModule } from './home-modules.ts';
import { OFFRE, OFFRE_HREF, SERVICES } from './offre.ts';
import { applyPageVariablesText } from './page-variables.ts';
import { disponible, type PluginId } from '../plugins/index.ts';
import { OPTIONS_AFFICHAGE, PAR_GROUPE } from '../plugins/membres/lib/affichage.ts';
import { membresConfig } from '../plugins/membres/lib/config.ts';

/** Aide des accroches (mise en forme rendue par `inlineMarkdownHtml()`). */
const ACCROCHE_HELP = 'Mots clés en gras : **mot** ; italique : *mot*.';

export interface SitePageText {
	name: string;
	label: string;
	default: string;
	/** Zone de texte sur plusieurs lignes. */
	multiline?: boolean;
	help?: string;
	/** Réglage à choisir dans une liste (valeur enregistrée avec les textes) plutôt qu'un texte. */
	options?: { value: string; label: string }[];
	/** Titres des groupes de membres (`TitresGroupes.vue`) plutôt qu'un texte. */
	titresGroupes?: boolean;
	/** Affiché seulement si un autre réglage de la page a cette valeur. */
	si?: { nom: string; vaut: string };
	/** Texte repris dans la balise `<title>` ou la description : longueur indiquée (`SeoLength.vue`) ; `suffix` = « · nom de l'asso » ajouté. */
	seo?: { kind: 'titre' | 'description'; suffix?: boolean };
}

export interface SitePageDef {
	id: string;
	label: string;
	href: string;
	/** Position par défaut dans le menu ; se mélange avec celle des pages de contenu. */
	order: number;
	/** `false` = toujours active (accueil). */
	canDisable: boolean;
	/** Une phrase pour la bibliothèque du module. */
	summary: string;
	/** Apportée par un plugin : absente (menu, module « Pages », plan du site) s'il est inactif ; réglages gardés. */
	plugin?: PluginId;
	/** Page composée de modules (accueil, cf. `src/lib/home-modules.ts`) plutôt que de textes fixes. */
	modules?: boolean;
	sections: { title: string; texts: SitePageText[] }[];
}

const SEO_HELP = 'Résultats des moteurs de recherche et partages ; pas affiché sur la page.';

export const SITE_PAGES: SitePageDef[] = [
	{
		id: 'accueil',
		label: 'Accueil',
		href: '/',
		order: 0,
		canDisable: false,
		summary: "Page d'entrée du site, composée de modules (bandeau, actualités, appel à l'action…).",
		// Contenu : modules (src/lib/home-modules.ts), pas de textes fixes.
		modules: true,
		sections: [
			{
				title: 'Référencement',
				texts: [
					{
						name: 'titre',
						label: 'Titre pour les moteurs de recherche',
						help: `Titre de l'onglet du navigateur et des résultats de recherche ; pas affiché sur la page. Ex. : « ${SERVICES ? 'Votre nom · Votre métier à Ville' : "Nom de l'asso · Médiation numérique à Ville"} ».`,
						seo: { kind: 'titre' },
						default: '{{association.nom}}',
					},
					{
						name: 'description',
						label: 'Description pour les moteurs de recherche',
						multiline: true,
						help: SEO_HELP,
						seo: { kind: 'description' },
						default: '{{association.description}}',
					},
				],
			},
		],
	},
	{
		// Entreprise : page « Services » (`src/services/pages/`, routes ajoutées si active : `src/integrations/services.ts`).
		id: 'activites',
		label: OFFRE.titre,
		href: OFFRE_HREF,
		order: 20,
		canDisable: true,
		summary: SERVICES ? 'Les services proposés, avec leur tarif, et une fiche pour chacun.' : 'Catégories d’activités et planning de la semaine.',
		sections: [
			{
				title: 'En-tête',
				texts: [
					{ name: 'titre', label: 'Titre', default: OFFRE.titre, seo: { kind: 'titre', suffix: true } },
					{
						name: 'accroche',
						label: 'Accroche',
						multiline: true,
						help: ACCROCHE_HELP,
						default: SERVICES ? 'Ce que je propose, et à quel tarif.' : 'Des parcours, des ateliers et des temps de médiation numérique pour tous les niveaux.',
					},
					{
						name: 'description',
						label: 'Description pour les moteurs de recherche',
						multiline: true,
						help: SEO_HELP,
						seo: { kind: 'description' },
						default: SERVICES
							? 'Découvrez les services proposés par {{association.nom}} et leurs tarifs.'
							: 'Découvrez les parcours, ateliers et actions de médiation numérique proposés par {{association.nom}}.',
					},
				],
			},
			{
				title: 'Bas de page',
				texts: [
					{ name: 'bas-titre', label: 'Titre', default: SERVICES ? 'Un besoin particulier ?' : 'Une activité à envisager avec nous ?' },
					{
						name: 'bas-texte',
						label: 'Texte',
						multiline: true,
						default: SERVICES
							? 'Votre projet ne rentre dans aucune case ? Parlons-en : je vous réponds rapidement.'
							: 'Vous portez un projet associatif, scolaire ou de quartier en lien avec le numérique ? Parlons-en.',
					},
				],
			},
		],
	},
	{
		id: 'membres',
		label: 'Membres',
		href: membresConfig.adresse,
		order: 25,
		canDisable: true,
		plugin: 'membres',
		summary: 'Les membres de l’association en cartes, avec une fiche pour chacun.',
		sections: [
			{
				title: 'En-tête',
				texts: [
					{ name: 'titre', label: 'Titre', default: 'Les membres', seo: { kind: 'titre', suffix: true } },
					{ name: 'accroche', label: 'Accroche', multiline: true, help: ACCROCHE_HELP, default: 'Celles et ceux qui font vivre {{association.nom}}.' },
					{
						name: 'description',
						label: 'Description pour les moteurs de recherche',
						multiline: true,
						help: SEO_HELP,
						seo: { kind: 'description' },
						default: 'Découvrez les membres de {{association.nom}} : présentation, coordonnées et contacts.',
					},
				],
			},
			{
				title: 'Cartes des membres',
				texts: [
					{
						name: 'affichage',
						label: 'Membres affichés',
						help: 'Pour cette page seulement ; chaque section « Membres » a son propre réglage. Ordre : celui du module « Membres ».',
						options: OPTIONS_AFFICHAGE,
						default: PAR_GROUPE,
					},
					{
						name: 'titres-groupes',
						label: 'Titres des groupes',
						help: 'Vide = nom du groupe. Pour changer ce nom partout : module « Membres ».',
						titresGroupes: true,
						si: { nom: 'affichage', vaut: PAR_GROUPE },
						default: '',
					},
					{
						name: 'intitule-groupe',
						label: 'Intitulé au-dessus du nom de chaque groupe',
						help: 'Ex. « La sphère », « Le pôle ». Vide = aucun.',
						si: { nom: 'affichage', vaut: PAR_GROUPE },
						default: '',
					},
				],
			},
		],
	},
	{
		id: 'actualites',
		label: 'Actualités',
		href: '/actualites',
		order: 30,
		canDisable: true,
		summary: 'Liste de toutes les actualités, filtrables par thème, avec flux RSS.',
		sections: [
			{
				title: 'En-tête',
				texts: [
					{ name: 'titre', label: 'Titre', default: 'Actualités', seo: { kind: 'titre', suffix: true } },
					{
						name: 'accroche',
						label: 'Accroche',
						multiline: true,
						help: ACCROCHE_HELP,
						default: SERVICES ? 'Les dernières nouvelles : réalisations, nouveautés et conseils.' : "Les dernières nouvelles de l'association et de ses actions sur le terrain.",
					},
					{
						name: 'description',
						label: 'Description pour les moteurs de recherche',
						multiline: true,
						help: SEO_HELP,
						seo: { kind: 'description' },
						default: SERVICES
							? 'Les actualités de {{association.nom}} : réalisations, nouveautés et conseils.'
							: "Les dernières actualités de l'association {{association.nom}} : ateliers, partenariats et temps forts.",
					},
				],
			},
		],
	},
	{
		id: 'contact',
		label: 'Contact',
		href: '/contact',
		order: 40,
		canDisable: true,
		summary: 'Coordonnées et formulaire de contact.',
		sections: [
			{
				title: 'En-tête',
				texts: [
					{ name: 'titre', label: 'Titre', default: SERVICES ? 'Contact' : 'Contactez-nous' },
					{
						name: 'accroche',
						label: 'Accroche',
						multiline: true,
						help: ACCROCHE_HELP,
						default: SERVICES ? 'Une question, un projet ? Écrivez-moi, je vous réponds rapidement.' : 'Une question, un projet, une envie de vous impliquer ? Écrivez-nous.',
					},
					{
						name: 'description',
						label: 'Description pour les moteurs de recherche',
						multiline: true,
						help: SEO_HELP,
						seo: { kind: 'description' },
						default: SERVICES
							? 'Contactez {{association.nom}} pour toute question ou demande de devis.'
							: "Contactez l'association {{association.nom}} pour toute question, demande de partenariat ou d'accompagnement.",
					},
				],
			},
			{
				title: 'Coordonnées',
				texts: [
					{ name: 'coordonnees-titre', label: 'Titre', default: SERVICES ? 'Mes coordonnées' : 'Nos coordonnées' },
					{
						name: 'coordonnees-texte',
						label: 'Texte sous les coordonnées',
						multiline: true,
						default: SERVICES ? "Vous pouvez aussi m'appeler directement." : 'Vous pouvez aussi nous retrouver directement lors de nos permanences en atelier.',
					},
				],
			},
		],
	},
];

export const SITE_PAGE_IDS: string[] = SITE_PAGES.map((p) => p.id);

/** Noms des textes d'une page. */
export function sitePageTextNames(id: string): string[] {
	return SITE_PAGES.find((p) => p.id === id)?.sections.flatMap((s) => s.texts.map((t) => t.name)) ?? [];
}

/** Réglages enregistrés d'une page (écarts aux valeurs par défaut). */
export interface SitePageSettings {
	active?: boolean;
	label?: string;
	order?: number;
	show?: boolean;
	textes?: Record<string, string>;
	/** Page à modules (accueil) : liste complète, cf. `validateHomeModules()`. */
	modules?: unknown[];
}

/** Page de la bibliothèque avec ses réglages appliqués (textes bruts, variables non remplacées). */
export interface SitePageState {
	id: string;
	href: string;
	label: string;
	order: number;
	show: boolean;
	active: boolean;
	canDisable: boolean;
	defaultLabel: string;
	defaultOrder: number;
	textes: Record<string, string>;
	/** Page à modules : modules effectifs (enregistrés ou `DEFAULT_HOME`). */
	modules?: HomeModule[];
}

export function sitePagesState(settings: Record<string, SitePageSettings> = {}): SitePageState[] {
	return SITE_PAGES.filter(disponible).map((page) => {
		const s = settings[page.id] ?? {};
		const textes: Record<string, string> = {};
		for (const section of page.sections) {
			for (const t of section.texts) {
				const value = s.textes?.[t.name] ?? t.default;
				textes[t.name] = t.options && !t.options.some((o) => o.value === value) ? t.default : value;
			}
		}
		return {
			id: page.id,
			href: page.href,
			label: s.label?.trim() || page.label,
			order: typeof s.order === 'number' && Number.isFinite(s.order) ? s.order : page.order,
			show: s.show !== false,
			active: !page.canDisable || s.active !== false,
			canDisable: page.canDisable,
			defaultLabel: page.label,
			defaultOrder: page.order,
			textes,
			...(page.modules ? { modules: s.modules ? validateHomeModules(s.modules).modules : DEFAULT_HOME.map((m) => ({ ...m })) } : {}),
		};
	});
}

/** Textes d'une page prêts à afficher (variables remplacées, texte brut : Astro échappe à l'affichage). */
export function resolvedTexts(state: SitePageState): Record<string, string> {
	return Object.fromEntries(Object.entries(state.textes).map(([name, value]) => [name, applyPageVariablesText(value)]));
}
