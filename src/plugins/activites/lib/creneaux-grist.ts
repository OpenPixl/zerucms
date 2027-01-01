/**
 * Créneaux de la saison en cours lus et créés dans la table Grist `Activite`
 * (onglet « Créneaux » d'une fiche d'activité, route `/api/admin/creneaux`).
 * Le site **ajoute** une ligne ; il ne modifie ni ne supprime jamais un
 * créneau : la suite se passe dans Grist.
 *
 * Code serveur uniquement.
 */
import {
	COLS,
	createRecord,
	currentSaisonId,
	dateToEpochSeconds,
	gristConfigure,
	listColumns,
	listRecords,
	membreLabel,
	parseRefList,
	refList,
	TABLES,
} from '../../../lib/grist-asso/grist';
import { normalize, toNumberOrNull } from '../../../lib/http';
import type { Creneau } from './creneau';

export interface CreneauLu {
	id: number;
	nom: string;
	type: string;
	jour: string;
	debut: string;
	fin: string;
	lieu: string;
	/** AAAA-MM-JJ, ou vide. */
	ouverture: string;
	places: number | null;
	publiee: boolean;
}

export interface EtatCreneaux {
	configure: boolean;
	creneaux: CreneauLu[];
	/** Personnes qui encadrent déjà une activité (jamais la liste entière des membres). */
	encadrants: { id: number; nom: string }[];
}

const v = COLS.activite;
const str = (x: unknown) => (typeof x === 'string' ? x : '');

export async function lireCreneaux(): Promise<EtatCreneaux> {
	if (!gristConfigure()) return { configure: false, creneaux: [], encadrants: [] };
	const [saison, lignes] = await Promise.all([currentSaisonId(), listRecords(TABLES.activites)]);
	const ids = [...new Set(lignes.flatMap((r) => parseRefList(r.fields[v.encadrant])))];
	const membres = ids.length ? await listRecords(TABLES.membres, { id: ids }) : [];
	return {
		configure: true,
		creneaux: lignes
			.filter((r) => r.fields[v.saison] === saison)
			.map(({ id, fields: f }) => ({
				id,
				nom: str(f[v.nom]),
				type: str(f[v.type]),
				jour: str(f[v.jour]),
				debut: str(f[v.debuteA]),
				fin: str(f[v.finiA]),
				lieu: str(f[v.lieu]),
				ouverture: typeof f[v.ouverture] === 'number' ? new Date((f[v.ouverture] as number) * 1000).toISOString().slice(0, 10) : '',
				places: toNumberOrNull(f[v.placesMax]),
				publiee: f[v.publiee] === true,
			})),
		encadrants: membres.map((m) => ({ id: m.id, nom: membreLabel(m.fields) })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
	};
}

/** Création refusée, à montrer telle quelle. */
export class CreneauRefuse extends Error {}

/**
 * Ajoute la ligne. Une colonne **calculée** dans le document (ex. `Saison`)
 * n'est pas écrite, Grist la refuserait : `calculees` nomme celles dont la
 * saisie est ainsi laissée de côté.
 */
export async function creerCreneau(c: Creneau): Promise<{ calculees: string[] }> {
	const [etat, saison, colonnes] = await Promise.all([lireCreneaux(), currentSaisonId(), listColumns(TABLES.activites)]);
	if (etat.creneaux.some((x) => normalize(x.nom) === normalize(c.nom) && x.jour === c.jour && x.debut === c.debut && x.ouverture === c.ouverture)) {
		throw new CreneauRefuse('Ce créneau existe déjà dans Grist (même nom, même jour, même heure).');
	}
	const connus = new Set(etat.encadrants.map((e) => e.id));
	if (c.encadrants.some((id) => !connus.has(id))) throw new CreneauRefuse('Encadrant·e introuvable dans Grist : rechargez la page.');

	const payant = (c.tarif ?? 0) > 0 || (c.tarifNonAdherent ?? 0) > 0;
	const valeurs: Record<string, unknown> = {
		[v.nom]: c.nom,
		[v.type]: c.type,
		[v.saison]: saison,
		[v.jour]: c.jour,
		[v.debuteA]: c.debut,
		[v.finiA]: c.fin,
		[v.publiee]: c.publiee,
		[v.payant]: payant,
		[v.adhesionRequise]: c.adhesionRequise,
		...(c.famille ? { [v.categorieAgenda]: c.famille } : {}),
		...(c.lieu ? { [v.lieu]: c.lieu } : {}),
		...(c.encadrants.length ? { [v.encadrant]: refList(...c.encadrants) } : {}),
		...(c.ouverture ? { [v.ouverture]: dateToEpochSeconds(c.ouverture) } : {}),
		...(c.seances !== null ? { [v.nombreSeances]: c.seances } : {}),
		...(payant ? { [v.prix]: c.tarif ?? 0 } : {}),
		// Vide écrit exprès : omis, Grist mettrait 0 (lu comme « non renseigné », mais trompeur dans la table).
		[v.prixNonAdherent]: c.tarifNonAdherent,
		...(c.places !== null ? { [v.placesMax]: c.places } : {}),
	};

	const parId = new Map(colonnes.map((col) => [col.id, col]));
	// Case non cochée ou montant vide : la colonne peut manquer, rien n'est perdu.
	const absentes = Object.keys(valeurs).filter((id) => !parId.has(id) && valeurs[id] !== false && valeurs[id] !== null);
	if (absentes.length) {
		throw new CreneauRefuse(`Colonne(s) absente(s) de la table « ${TABLES.activites} » : ${absentes.join(', ')}. Le bureau peut les ajouter depuis Paramètres → Site, onglet Grist (« Vérifier le document »).`);
	}
	const calculees = Object.keys(valeurs).filter((id) => valeurs[id] !== null && parId.get(id)?.calculee);
	const ecrites = Object.fromEntries(Object.entries(valeurs).filter(([id]) => parId.has(id) && !parId.get(id)!.calculee));
	await createRecord(TABLES.activites, ecrites);
	// `Saison` et `Payant` ne se saisissent pas dans le formulaire : rien à signaler.
	return { calculees: calculees.filter((id) => id !== v.saison && id !== v.payant).map((id) => parId.get(id)!.label) };
}
