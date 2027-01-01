/**
 * Authentification : renseigne `Astro.locals.user` sur chaque requête rendue
 * à la demande et garde les routes de l'Espace Admin :
 *  - `/api/auth/*`, `/api/admin/*` : requêtes du site lui-même uniquement ;
 *  - `/api/adhesion/*` (sauf le bulletin PDF, ouvert par un lien signé) :
 *    requêtes du site lui-même uniquement aussi ;
 *  - `/api/admin/*` : connexion obligatoire (401) ;
 *  - préfixes de `GUARDS` : groupe requis (403), `admin` / `superadmin`
 *    passent toujours, sauf garde `noAdmin` (journal, plugins : `superadmin` seul) ;
 *  - mot de passe provisoire (`mustChangePassword`) : seule
 *    `/api/admin/mot-de-passe` répond (403 ailleurs).
 * L'interface (modale de connexion, barre et modules) est un îlot Vue
 * (`src/components/admin/AdminRoot.vue`) ; les pages de contenu restreintes
 * par `access:` sont contrôlées par `src/pages/[...slug].astro`.
 * Les pages prérendues (statiques) ne passent pas ici à l'exécution, mais
 * au build : leurs coordonnées (e-mails, téléphones) y sont masquées comme
 * celles des pages rendues à la demande (`src/lib/coordonnees-masquees.ts`).
 */

import { defineMiddleware } from 'astro:middleware';
import { isAdmin } from './lib/auth/access';
import type { AuthGroup } from './lib/auth/groups';
import { isSameOrigin, jsonError, vientDuSite } from './lib/auth/api';
import { readSession } from './lib/auth/session';
import { EXTENSIONS } from './lib/extensions';
import { masquerCoordonnees } from './lib/coordonnees-masquees';
import { site } from './config/site';
import { tachesDeDemarrage } from './plugins/demarrage';

/** Routes réservées à certains groupes (en plus de la connexion). Tenir aligné avec `ADMIN_MODULES`. */
const GUARDS: { prefix: string; groups: AuthGroup[]; message: string; noAdmin?: true }[] = [
	{ prefix: '/api/admin/sauvegardes/restauration', groups: ['superadmin'], message: 'La restauration est réservée au super admin.', noAdmin: true },
	{ prefix: '/api/admin/sauvegardes', groups: ['admin'], message: 'Les sauvegardes sont réservées au bureau.' },
	{ prefix: '/api/admin/installation', groups: ['superadmin'], message: "L'installation est réservée au super admin.", noAdmin: true },
	{ prefix: '/api/admin/mise-a-jour', groups: ['admin'], message: 'La mise à jour du site est réservée au bureau.' },
	{ prefix: '/api/admin/journal', groups: ['superadmin'], message: 'Le journal est réservé au super admin.', noAdmin: true },
	{ prefix: '/api/admin/plugins', groups: ['superadmin'], message: 'La gestion des plugins est réservée au super admin.', noAdmin: true },
	{ prefix: '/api/admin/extensions', groups: ['superadmin'], message: 'La gestion des extensions est réservée au super admin.', noAdmin: true },
	// Extensions installées : `gardes` de leur extension.json (routes ajoutées seulement si elles sont actives).
	...EXTENSIONS.flatMap((e) => (e.gardes ?? []).map((g) => ({ prefix: g.prefixe, groups: g.groupes, message: g.message }))),
	// Plugin facturation (routes ajoutées seulement s'il est actif).
	{ prefix: '/api/admin/facturation', groups: ['admin'], message: 'La facturation est réservée aux administrateur·rice·s.' },
	// Plugin diffusion (réseaux sociaux) : celles et ceux qui publient les actualités.
	{ prefix: '/api/admin/diffusion', groups: ['redacteur'], message: 'La diffusion des actualités est réservée aux rédacteur·rice·s.' },
	// Plugin membres (présentation des membres).
	{ prefix: '/api/admin/membres', groups: ['redacteur'], message: 'La gestion des membres est réservée aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/comptes', groups: ['admin'], message: 'La gestion des comptes est réservée au bureau.' },
	{ prefix: '/api/admin/version', groups: ['admin'], message: 'Réservé au bureau.' },
	{ prefix: '/api/admin/maintenance', groups: ['admin'], message: 'Le mode maintenance est réservé au bureau.' },
	{ prefix: '/api/admin/adresse-site', groups: ['admin'], message: "L'adresse du site est réservée au bureau." },
	{ prefix: '/api/admin/confidentialite', groups: ['admin'], message: 'La confidentialité du site est réservée au bureau.' },
	{ prefix: '/api/admin/grist', groups: ['admin'], message: 'La connexion à Grist est réservée au bureau.' },
	{ prefix: '/api/admin/email', groups: ['admin'], message: 'Le compte e-mail du site est réservé au bureau.' },
	{ prefix: '/api/admin/association', groups: ['admin'], message: "Les informations de l'association sont réservées au bureau." },
	{ prefix: '/api/admin/charte', groups: ['admin'], message: 'La charte graphique est réservée au bureau.' },
	{ prefix: '/api/admin/actualites', groups: ['redacteur'], message: 'La publication des actualités est réservée aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/publication', groups: ['redacteur'], message: 'Réservé aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/activites', groups: ['redacteur'], message: 'La gestion des activités est réservée aux rédacteur·rice·s.' },
	// Plugin activités : créneaux Grist, depuis une fiche.
	{ prefix: '/api/admin/creneaux', groups: ['redacteur'], message: 'Les créneaux des activités sont réservés aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/annonces', groups: ['redacteur'], message: 'La gestion des annonces est réservée aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/pages', groups: ['redacteur'], message: 'La gestion des pages est réservée aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/photos-contenu', groups: ['redacteur'], message: 'Réservé aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/ordre-menu', groups: ['redacteur'], message: 'La gestion du menu est réservée aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/pages-du-site', groups: ['redacteur'], message: 'La gestion des pages est réservée aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/liens', groups: ['redacteur'], message: 'Réservé aux rédacteur·rice·s.' },
	{ prefix: '/api/admin/menus-deroulants', groups: ['redacteur'], message: 'La gestion des menus déroulants est réservée aux rédacteur·rice·s.' },
];

/** Pages HTML : e-mails et téléphones masqués aux robots (`coordonnees-masquees.ts`). */
async function sansCoordonneesEnClair(response: Response): Promise<Response> {
	if (!response.headers.get('content-type')?.includes('text/html') || !response.body) return response;
	const html = await response.text();
	const masque = masquerCoordonnees(html, site.confidentialite);
	const headers = new Headers(response.headers);
	headers.delete('content-length');
	return new Response(masque, { status: response.status, statusText: response.statusText, headers });
}

function startsWithSegment(path: string, prefix: string): boolean {
	return path === prefix || path.startsWith(`${prefix}/`);
}

export const onRequest = defineMiddleware(async (context, next) => {
	if (context.isPrerendered) return sansCoordonneesEnClair(await next());
	tachesDeDemarrage();

	const path = context.url.pathname.replace(/\/+$/, '') || '/';
	const isAuthApi = startsWithSegment(path, '/api/auth') || startsWithSegment(path, '/api/admin');
	if (isAuthApi && !isSameOrigin(context)) {
		// Souvent : site ouvert à une autre adresse que SITE_URL (IP, 127.0.0.1…).
		console.warn(`[admin] requête refusée (origine) : ${context.request.method} ${path} depuis ${context.request.headers.get('origin') ?? context.request.headers.get('sec-fetch-site') ?? 'origine inconnue'}`);
		return jsonError('Requête refusée.', 403);
	}

	// Données des adhérent·e·s : pas d'appel direct depuis un autre site ou un robot simple.
	if (startsWithSegment(path, '/api/adhesion') && path !== '/api/adhesion/bulletin' && !vientDuSite(context)) {
		return jsonError('Requête refusée.', 403);
	}

	const user = await readSession(context.cookies);
	context.locals.user = user;

	if (startsWithSegment(path, '/api/admin')) {
		if (!user) return jsonError('Session expirée : reconnectez-vous.', 401);
		if (user.mustChangePassword && path !== '/api/admin/mot-de-passe') {
			return jsonError('Choisissez d’abord votre mot de passe personnel.', 403);
		}
		const guard = GUARDS.find((g) => startsWithSegment(path, g.prefix));
		if (guard && !(isAdmin(user) && !guard.noAdmin) && !guard.groups.some((g) => user.groups.includes(g))) {
			return jsonError(guard.message, 403);
		}
	}

	const response = await sansCoordonneesEnClair(await next());
	// Contenu personnalisé : jamais mis en cache par un proxy partagé.
	if (user) response.headers.set('Cache-Control', 'private, no-store');
	return response;
});
