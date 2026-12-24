/**
 * Membres publiés : collection `membres` (`src/content.config.ts`), un
 * dossier par fiche dans `src/content/membres/`. Résolu au build.
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { decouperBlocs, type BlocPart } from '../../../lib/bloc-parts';
import { applyPageVariables } from '../../../lib/page-variables';
import { sanitizeNewsHtml } from '../../../lib/sanitize-news';
import { membreHref } from '../index';
import { groupes, type Groupe } from './groupes';

export type Membre = CollectionEntry<'membres'>['data'] & { slug: string; href: string; initiales: string; entry: CollectionEntry<'membres'> };

export interface MembresDuGroupe {
	/** `null` : membres sans groupe. */
	groupe: Groupe | null;
	membres: Membre[];
}

function initiales(nom: string): string {
	return nom
		.split(/[\s'’-]+/)
		// Mots de liaison ignorés (« Menuiserie de l'Adour » → MA).
		.filter((mot) => /^[\p{L}\p{N}]/u.test(mot) && !/^(?:l|d|de|du|des|le|la|les|et|à|au|aux|en)$/.test(mot))
		.slice(0, 2)
		.map((mot) => mot.charAt(0).toUpperCase())
		.join('');
}

/** Membres publiés rangés par groupe, dans l'ordre du site ; sans groupe en dernier, groupes vides omis. */
export async function getMembresParGroupe(): Promise<MembresDuGroupe[]> {
	const membres = (await getCollection('membres', ({ data }) => data.isPublish))
		.map((entry): Membre => ({ ...entry.data, slug: entry.id, href: membreHref(entry.id), initiales: initiales(entry.data.nom), entry }))
		.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
	const connus = new Set(groupes.map((g) => g.slug));
	return [
		...groupes.map((groupe) => ({ groupe, membres: membres.filter((m) => m.groupe === groupe.slug) })),
		{ groupe: null, membres: membres.filter((m) => !m.groupe || !connus.has(m.groupe)) },
	].filter((g) => g.membres.length > 0);
}

/** Tous les membres publiés, dans l'ordre d'affichage de la page. */
export async function getMembres(): Promise<Membre[]> {
	return (await getMembresParGroupe()).flatMap((g) => g.membres);
}

/** Lots de cartes selon le choix « Membres affichés » (`affichage.ts`) ; vide sans membre publié. */
export async function getLotsMembres(affichage: string): Promise<MembresDuGroupe[]> {
	if (affichage === 'groupes') return getMembresParGroupe();
	const tous = await getMembres();
	const membres = affichage === 'tous' ? tous : tous.slice(0, Number(affichage));
	return membres.length ? [{ groupe: null, membres }] : [];
}

/** Présentation d'un membre : HTML nettoyé (comme les actualités), découpé aux blocs. */
export function renderMembre(membre: Membre): BlocPart[] {
	return decouperBlocs(applyPageVariables(sanitizeNewsHtml(membre.entry.rendered?.html ?? '')), membre.blocs ?? {});
}

/** `05 58 … | 06 32 …` → un numéro par lien `tel:`. */
export function numeros(telephone: string | undefined): { texte: string; href: string }[] {
	return (telephone ?? '')
		.split(/[|;\n]/)
		.map((t) => t.trim())
		.filter(Boolean)
		.map((texte) => ({ texte, href: `tel:${texte.replace(/\(0\)/g, '').replace(/[^\d+]/g, '')}` }));
}
