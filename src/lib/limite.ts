/**
 * Limite d'usage par visiteur des routes publiques qui lisent des données
 * personnelles (recherche d'adhérent·e…) : assez large pour un atelier où
 * tout le monde partage la même connexion, trop étroite pour qu'un robot
 * reconstitue le fichier. En mémoire : remise à zéro au redémarrage.
 * (Échecs de connexion et formulaires : `auth/rate-limit.ts`.)
 */
import { json } from './http';

const MINUTE = 60_000;

/** `parVisiteur` par quart d'heure, `parJour` par visiteur, `total` par heure pour tout le site (adresses falsifiées). */
export interface Limite {
	parVisiteur: number;
	parJour: number;
	total: number;
}

const compteurs = new Map<string, { n: number; fin: number }>();
let menage = 0;

/** Compte un appel ; faux = au-delà de `max` pendant `duree`. */
function compter(cle: string, max: number, duree: number): boolean {
	const t = Date.now();
	if (t > menage) {
		for (const [k, c] of compteurs) if (c.fin <= t) compteurs.delete(k);
		menage = t + 10 * MINUTE;
	}
	let c = compteurs.get(cle);
	if (!c || c.fin <= t) compteurs.set(cle, (c = { n: 0, fin: t + duree }));
	c.n += 1;
	return c.n <= max;
}

const PRIVEE = /^(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80:)/i;

/**
 * Adresse IP du visiteur : dans `X-Forwarded-For`, la dernière adresse
 * publique, donc celle notée par le proxy du site (ou par
 * `scripts/serveur.mjs`) ; les premières peuvent être inventées par le
 * visiteur. IPv6 : réduite au /64, attribué d'un bloc à un même abonné.
 */
export function adresseVisiteur(request: Request, clientAddress: string): string {
	const liste = (request.headers.get('x-forwarded-for') ?? '')
		.split(',')
		.map((a) => a.trim().replace(/^::ffff:/i, ''))
		.filter(Boolean);
	const ip = liste.findLast((a) => !PRIVEE.test(a)) ?? liste[0] ?? clientAddress;
	if (!ip.includes(':')) return ip;
	const [debut, fin] = ip.split('::');
	const groupes = debut.split(':').filter(Boolean);
	if (fin !== undefined) while (groupes.length < 8 - fin.split(':').filter(Boolean).length) groupes.push('0');
	return groupes.slice(0, 4).join(':');
}

/** Réponse 429 si le visiteur (ou l'ensemble des visiteurs) dépasse la limite, sinon `null`. */
export function limiter(nom: string, limite: Limite, { request, clientAddress }: { request: Request; clientAddress: string }): Response | null {
	const ip = adresseVisiteur(request, clientAddress);
	const ok =
		compter(`${nom}:${ip}`, limite.parVisiteur, 15 * MINUTE) &&
		compter(`${nom}:jour:${ip}`, limite.parJour, 24 * 60 * MINUTE) &&
		compter(`${nom}:total`, limite.total, 60 * MINUTE);
	return ok ? null : json({ error: 'Trop de recherches depuis cette connexion : réessayez dans un quart d’heure, ou contactez-nous.' }, 429);
}
