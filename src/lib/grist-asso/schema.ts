/**
 * Document Grist d'une association (adhésions, activités, présence), créé et
 * vérifié par `src/lib/grist-documents.ts`. Colonnes lues ou écrites par le
 * site : `COLS` de `./grist.ts` ; le reste sert à la tenue dans Grist
 * (règlements, modèle du bulletin).
 *
 * La saison d'une adhésion est celle de sa **cotisation**, celle d'une
 * activité est fixée à sa création : à la saison suivante, les anciennes
 * lignes y restent.
 */
import { AGENDA_KIND_META } from '../agenda';
import { association } from '../association';
import { choix, date, entier, liste, montant, oui, ref, texte, type TableGrist } from '../grist-modele';
import { DISPO_ATTENTE, DISPO_INSCRIT, GENRE_CHOICES, ROLE_CONTACT, ROLE_MORAL, ROLE_PHYSIQUE, STATUT_IMPAYE, TYPES_ACTIVITE_ADHESION, TYPES_ACTIVITE_INSCRIPTION } from './choices';
import { COLS, TABLES } from './grist';
import { BULLETIN_FORMULE, BULLETIN_MODELE, BULLETIN_TYPE } from './bulletin-modele';

const REGLEMENT = 'Reglement';
const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

/** Saison en cours, du 1er septembre au 31 août. */
export function saisonDuJour(aujourdhui = new Date()): Record<string, unknown> {
	const annee = aujourdhui.getMonth() >= 8 ? aujourdhui.getFullYear() : aujourdhui.getFullYear() - 1;
	return { [COLS.saison.nom]: `${annee}-${annee + 1}`, Ouverture: Date.UTC(annee, 8, 1) / 1000, Fermeture: Date.UTC(annee + 1, 7, 31) / 1000 };
}

export function schemaAssociation(): TableGrist[] {
	const { membre: m, adhesion: a, inscription: i, cotisation: c, activite: v, saison: s, presence: p } = COLS;
	const T = TABLES;
	const saisonActuelle = `${T.saisons}.lookupOne(${s.actuelle}=True)`;
	return [
		{
			id: T.membres,
			colonnes: [
				texte('Nom_complet', 'Nom complet', { formule: `f"{$${m.prenom} or ''} {$${m.nom} or ''}".strip()` }),
				texte(m.nom),
				texte(m.prenom, 'Prénom'),
				texte(m.email),
				choix(m.role, 'Rôle', [ROLE_PHYSIQUE, ROLE_MORAL, ROLE_CONTACT, 'Salarié.e', 'Partenaire']),
				choix(m.genre, undefined, GENRE_CHOICES),
				date(m.dateNaissance, 'Date de naissance'),
				texte(m.adresse),
				texte(m.codePostal, 'Code postal'),
				texte(m.commune),
				texte(m.telFixe, 'Téléphone fixe'),
				texte(m.telMobile, 'Téléphone mobile'),
				oui(m.newsletter),
				oui(m.droitImage, "Droit à l'image"),
				liste(m.responsableDe, 'Responsable de', T.membres, 'Nom_complet'),
				texte(m.commentaires),
				oui(m.adhesionEnCours, 'Adhésion en cours', {
					formule: `saison = ${saisonActuelle}\nreturn bool(saison) and bool(${T.adhesions}.lookupRecords(${a.membres}=CONTAINS($id), Saison=saison))`,
				}),
			],
		},
		{
			id: T.saisons,
			colonnes: [
				texte(s.nom),
				date('Ouverture'),
				date('Fermeture'),
				oui(s.actuelle, undefined, { formule: 'bool($Ouverture and $Fermeture) and $Ouverture <= TODAY() <= $Fermeture' }),
			],
			lignes: () => [saisonDuJour()],
		},
		{
			id: T.cotisations,
			colonnes: [
				texte(c.type),
				montant(c.prix, 'Tarif conseillé'),
				texte(c.description),
				ref(c.saison, undefined, T.saisons, s.nom, { initiale: saisonActuelle }),
				oui(c.multiple, 'Plusieurs membres (famille…)'),
				oui(c.personneMorale, 'Personne morale'),
				date('Valable_du', 'Valable du', { facultative: true, initiale: '$Saison.Ouverture' }),
				date('Valable_au', 'Valable au', { facultative: true, initiale: '$Saison.Fermeture' }),
				texte(c.label, undefined, { formule: `f"Adhésion {$${c.type} or ''} {$${c.saison}.${s.nom} or ''}".strip()` }),
			],
		},
		{
			id: T.adhesions,
			colonnes: [
				liste(a.membres, undefined, T.membres, 'Nom_complet'),
				ref(a.cotisation, undefined, T.cotisations, c.label),
				ref('Saison', undefined, T.saisons, s.nom, { formule: `$${a.cotisation}.${c.saison}` }),
				choix(a.statut, undefined, ['Payé', 'Partiellement', STATUT_IMPAYE]),
				montant(a.montantDu, 'Montant dû', { initiale: `$${a.cotisation}.${c.prix}`, recalcul: [a.cotisation] }),
				ref(REGLEMENT, 'Règlement', REGLEMENT, 'Label'),
				oui(a.regle, 'Réglé', { formule: `bool($${REGLEMENT}) and $${REGLEMENT}.Statut in ("Payé", "Trop perçu", "Gratuit")` }),
				texte('Notes', undefined, { facultative: true }),
				texte('Intitule', 'Intitulé', {
					facultative: true,
					formule: `", ".join(m.Nom_complet for m in $${a.membres}) + " — " + ($${a.cotisation}.${c.label} or "")`,
				}),
				{ id: a.bulletinHtml, label: 'Bulletin (HTML)', type: 'Any', formule: BULLETIN_FORMULE },
			],
		},
		{
			id: REGLEMENT,
			colonnes: [
				ref('Membre', undefined, T.membres, 'Nom_complet'),
				ref('Saison', undefined, T.saisons, s.nom, { initiale: saisonActuelle }),
				date('Date_de_reglement', 'Date de règlement'),
				montant('Montant_regle', 'Montant réglé'),
				choix('Mode_de_reglement', 'Mode de règlement', ['Espèces', 'Chèque', 'Carte', 'Virement']),
				texte('Ref_reglement', 'Référence'),
				liste('Adhesions_liees', 'Adhésions liées', T.adhesions, 'Intitule', { inverse: { table: T.adhesions, colonne: REGLEMENT } }),
				liste('Inscriptions_liees', 'Inscriptions liées', T.inscriptions, 'Intitule', { inverse: { table: T.inscriptions, colonne: REGLEMENT } }),
				montant('Montant_du_total', 'Montant dû total', {
					formule: `sum(x.${a.montantDu} or 0 for x in ${T.adhesions}.lookupRecords(${REGLEMENT}=$id)) + sum(x.${i.montantDu} or 0 for x in ${T.inscriptions}.lookupRecords(${REGLEMENT}=$id))`,
				}),
				montant('Solde', undefined, { formule: '($Montant_du_total or 0) - ($Montant_regle or 0)' }),
				choix('Statut', undefined, ['Payé', 'Partiel', 'Impayé', 'Trop perçu', 'Gratuit'], {
					formule: [
						'if not $Montant_du_total and not $Montant_regle:',
						'  return "Gratuit"',
						'if not $Montant_regle:',
						'  return "Impayé"',
						'if $Solde > 0:',
						'  return "Partiel"',
						'return "Trop perçu" if $Solde < 0 else "Payé"',
					].join('\n'),
				}),
				entier('Numero', 'Numéro', {
					initiale: `max([PEEK(r.Numero) or 0 for r in ${REGLEMENT}.lookupRecords(Saison=$Saison) if r.id != $id] or [0]) + 1`,
				}),
				texte('Label', 'Intitulé', { formule: '"{}-R{:03d}".format($Saison.Nom or "", $Numero or 0)' }),
				texte('Commentaires', undefined, { facultative: true }),
			],
		},
		{
			id: T.activites,
			colonnes: [
				texte(v.nom),
				choix(v.type, undefined, [...new Set<string>([...TYPES_ACTIVITE_ADHESION, ...TYPES_ACTIVITE_INSCRIPTION])]),
				ref(v.saison, undefined, T.saisons, s.nom, { initiale: saisonActuelle }),
				oui(v.publiee, 'Publiée'),
				choix(v.categorieAgenda, 'Catégorie agenda', Object.keys(AGENDA_KIND_META)),
				choix(v.jour, undefined, JOURS),
				texte(v.debuteA, 'Débute à (16:30)'),
				texte(v.finiA, 'Finit à (18:00)'),
				texte(v.lieu),
				liste(v.encadrant, undefined, T.membres, 'Nom_complet'),
				date(v.ouverture, 'Première séance'),
				entier(v.nombreSeances, 'Nombre de séances'),
				oui(v.payant),
				montant(v.prix),
				montant(v.prixNonAdherent, 'Tarif non adhérent'),
				oui(v.adhesionRequise, 'Adhésion requise'),
				entier(v.placesMax, 'Places max'),
				entier(v.placesRestantes, 'Places restantes', {
					formule: `($${v.placesMax} or 0) - len(${T.inscriptions}.lookupRecords(${i.activite}=$id, ${i.disponibilite}=${JSON.stringify(DISPO_INSCRIT)}))`,
				}),
			],
		},
		{
			id: T.inscriptions,
			colonnes: [
				ref(i.membre, undefined, T.membres, 'Nom_complet'),
				ref(i.activite, 'Activité', T.activites, v.nom),
				ref('Saison', undefined, T.saisons, s.nom, { formule: `$${i.activite}.${v.saison}` }),
				date(i.dateInscription, "Date d'inscription", { initiale: 'TODAY()' }),
				montant(i.montantDu, 'Montant dû', { initiale: `$${i.activite}.${v.prix} if $${i.activite}.${v.payant} else 0`, recalcul: [i.activite] }),
				choix(i.disponibilite, 'Disponibilité', [DISPO_INSCRIT, DISPO_ATTENTE, 'Annulé'], { initiale: JSON.stringify(DISPO_INSCRIT) }),
				ref(REGLEMENT, 'Règlement', REGLEMENT, 'Label'),
				oui('Regle', 'Réglé', { formule: `bool($${REGLEMENT}) and $${REGLEMENT}.Statut in ("Payé", "Trop perçu", "Gratuit")` }),
				texte('Intitule', 'Intitulé', { facultative: true, formule: `($${i.membre}.Nom_complet or "") + " — " + ($${i.activite}.${v.nom} or "")` }),
			],
		},
		{
			id: T.presence,
			colonnes: [
				ref(p.activite, 'Activité', T.activites, v.nom),
				date(p.date),
				liste(p.presents, 'Présents', T.membres, 'Nom_complet'),
				liste(p.absents, undefined, T.membres, 'Nom_complet'),
			],
		},
		{
			id: 'Association',
			colonnes: [
				texte('Nom'),
				texte('Siege', 'Siège'),
				texte('CP', 'Code postal', { facultative: true }),
				texte('Commune'),
				texte('RNA'),
				texte('SIREN_SIRET', 'SIREN / SIRET'),
				texte('URL_Logo_principal', 'Adresse web du logo (https://…)'),
			],
			lignes: () => [
				{
					Nom: association.name,
					Siege: association.address.street.replace(/\n/g, ', '),
					CP: association.address.postalCode,
					Commune: association.address.city,
					RNA: association.legal.registrationNumber,
					SIREN_SIRET: association.legal.siretNumber,
				},
			],
		},
		{
			id: 'Modele',
			colonnes: [texte('Type'), texte('Modele', 'Modèle (HTML)')],
			lignes: () => [{ Type: BULLETIN_TYPE, Modele: BULLETIN_MODELE }],
		},
	];
}
