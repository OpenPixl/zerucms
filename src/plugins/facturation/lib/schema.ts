/** Document Grist de la facturation (README du plugin), créé et vérifié par `src/lib/grist-documents.ts`. */
import { choix, date, entier, montant, nombre, oui, ref, texte, type TableGrist } from '../../../lib/grist-modele';
import { COLS, TABLES, TARIFS_GRIST } from './grist';
import { STATUTS_DEVIS, STATUTS_FACTURE } from './types';

export function schemaFacturation(): TableGrist[] {
	const { client: c, service: s, devis: d, facture: f, ligne: l } = COLS;
	return [
		{
			id: TABLES.clients,
			colonnes: [
				texte(c.nom),
				texte(c.societe, 'Société'),
				texte(c.email),
				texte(c.telephone, 'Téléphone'),
				texte(c.adresse),
				texte(c.codePostal, 'Code postal'),
				texte(c.ville),
				texte(c.siret),
				texte(c.notes),
				date(c.creeLe, 'Créé le'),
			],
		},
		{
			id: TABLES.services,
			colonnes: [
				texte(s.fiche, 'Fiche du site (vide = réservé aux devis)'),
				texte(s.libelle, 'Libellé'),
				texte(s.description),
				choix(s.tarif, undefined, Object.values(TARIFS_GRIST)),
				montant(s.prixUnitaire, 'Prix unitaire'),
				texte(s.unite, 'Unité'),
				oui(s.active, undefined, { initiale: 'True' }),
			],
		},
		{
			id: TABLES.devis,
			colonnes: [
				texte(d.numero, 'Numéro'),
				ref(d.client, undefined, TABLES.clients, c.nom),
				date(d.date),
				date(d.validite, 'Valable jusqu’au'),
				texte(d.objet),
				choix(d.statut, undefined, STATUTS_DEVIS),
				texte(d.message, 'Message du client'),
				texte(d.notes),
				montant(d.total),
				date(d.creeLe, 'Créé le'),
			],
		},
		{
			id: TABLES.factures,
			colonnes: [
				texte(f.numero, 'Numéro'),
				ref(f.client, undefined, TABLES.clients, c.nom),
				ref(f.devis, undefined, TABLES.devis, d.numero),
				date(f.date),
				texte(f.datePrestation, 'Date de la prestation'),
				date(f.echeance, 'Échéance'),
				texte(f.objet),
				choix(f.statut, undefined, STATUTS_FACTURE),
				date(f.datePaiement, 'Date de paiement'),
				texte(f.modePaiement, 'Mode de paiement'),
				texte(f.notes),
				montant(f.total),
				date(f.creeLe, 'Créé le'),
			],
		},
		{
			id: TABLES.lignes,
			colonnes: [
				ref(l.devis, undefined, TABLES.devis, d.numero),
				ref(l.facture, undefined, TABLES.factures, f.numero),
				entier(l.ordre),
				texte(l.libelle, 'Libellé'),
				nombre(l.quantite, 'Quantité'),
				texte(l.unite, 'Unité'),
				montant(l.prixUnitaire, 'Prix unitaire'),
				montant(l.montant),
			],
		},
	];
}
