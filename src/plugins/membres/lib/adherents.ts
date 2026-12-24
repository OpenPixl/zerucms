/**
 * Adhérent·e·s à jour de cotisation, lu·e·s dans le document Grist de
 * l'association (`src/lib/grist-asso/`) pour créer une fiche de membre.
 *
 * « À jour » = cité·e par une adhésion **réglée** (`Adhesions.Regle`) dont la
 * cotisation est celle de la saison en cours. `Membres.Adhesion_en_cours` ne
 * convient pas : elle est vraie dès l'adhésion, payée ou non.
 *
 * Lecture seule. Code serveur uniquement.
 */
import { GRIST_API_KEY, GRIST_BASE_URL, GRIST_DOC_ID } from 'astro:env/server';
import { COLS, currentSaisonId, listRecords, membreLabel, parseRefList, TABLES, type GristRecord } from '../../../lib/grist-asso/grist';
import type { Adherent, AdherentCoordonnees } from './types';

/** Document Grist configuré sur ce site ; sinon les fiches se saisissent à la main. */
export const adherentsDisponibles = (): boolean => Boolean(GRIST_BASE_URL && GRIST_DOC_ID && GRIST_API_KEY);

async function lireAJour(): Promise<GristRecord[]> {
	const saison = await currentSaisonId();
	const [membres, adhesions, cotisations] = await Promise.all([
		listRecords(TABLES.membres),
		listRecords(TABLES.adhesions),
		listRecords(TABLES.cotisations, { [COLS.cotisation.saison]: [saison] }),
	]);
	const deLaSaison = new Set(cotisations.map((c) => c.id));
	const aJour = new Set(
		adhesions
			.filter((a) => a.fields[COLS.adhesion.regle] === true && deLaSaison.has(Number(a.fields[COLS.adhesion.cotisation])))
			.flatMap((a) => parseRefList(a.fields[COLS.adhesion.membres])),
	);
	return membres.filter((m) => aJour.has(m.id));
}

const champ = (m: GristRecord, cle: 'email' | 'adresse' | 'codePostal' | 'commune' | 'telFixe' | 'telMobile') =>
	String(m.fields[COLS.membre[cle]] ?? '').trim();

/** Liste de choix : le strict nécessaire pour reconnaître quelqu'un, sans ses coordonnées. */
export async function listAdherents(): Promise<Adherent[]> {
	return (await lireAJour())
		.map((m) => ({
			id: m.id,
			nom: membreLabel(m.fields),
			commune: champ(m, 'commune'),
			droitImage: m.fields[COLS.membre.droitImage] === true,
		}))
		.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Coordonnées d'un·e adhérent·e à jour, `null` si introuvable ou plus à jour. */
export async function readAdherent(id: number): Promise<AdherentCoordonnees | null> {
	const m = (await lireAJour()).find((a) => a.id === id);
	if (!m) return null;
	return {
		email: champ(m, 'email'),
		telephone: [champ(m, 'telFixe'), champ(m, 'telMobile')].filter(Boolean).join(' | '),
		adresse: [champ(m, 'adresse'), `${champ(m, 'codePostal')} ${champ(m, 'commune')}`.trim()].filter(Boolean).join('\n'),
	};
}
