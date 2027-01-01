# Grist : serveur et documents

Le site range ses données (adhésions, activités, devis, factures…) dans des
documents [Grist](https://www.getgrist.com/). **Paramètres → Site, onglet
Grist** (bureau) relie le site à un serveur Grist et crée le document qu'il
lui faut. Rien n'est reconstruit : tout vaut aussitôt.

## Mise en place

1. Dans Grist, avec un **compte réservé au site** de préférence (la clé ouvre
   tout ce que voit son compte) : Paramètres du compte → **Clé d'API**.
2. **Paramètres → Site → Grist** : adresse du serveur et clé, « Vérifier et
   enregistrer ». Une adresse ou une clé refusée n'est pas gardée.
3. **Créer le document** : nom et espace de travail (toute personne qui a accès
   à l'espace verra les données). Ou **Utiliser un document existant** : coller
   son adresse.

| Structure | Document créé | Ensuite, dans Grist |
| --- | --- | --- |
| Association | **Adhésions et activités** : `Membres`, `Saisons`, `Cotisation`, `Adhesions`, `Reglement`, `Activite`, `Inscription`, `Presence`, `Association`, `Modele` | Vérifier les dates de la saison (du 1er septembre au 31 août par défaut), **ajouter les cotisations**, puis les activités |
| Auto-entrepreneur | **Devis et facturation** : `Clients`, `Services`, `Devis`, `Factures`, `Lignes` ([facturation.md](facturation.md)) | Rien : les services du site y sont recopiés |

L'assistant d'installation demande aussi le serveur et la clé ; l'identifiant
du document peut y rester vide.

## Vérifier et compléter

**Vérifier le document** liste les tables et colonnes absentes et les colonnes
d'un autre type que prévu. **Ajouter ce qui manque** crée les absentes, sans
rien modifier ni supprimer d'autre ; un type différent se corrige dans Grist.
À faire après une mise à jour du site qui annonce une nouvelle colonne, ou
après une création interrompue.

**Détacher** : le site oublie le document, qui reste entier dans Grist.

## Document d'une association

- **Saison** : celle d'une adhésion vient de sa cotisation, celle d'une activité
  est fixée à sa création. Nouvelle saison = ajouter une ligne dans `Saisons`
  puis les cotisations de l'année ; les anciennes lignes gardent la leur.
- **Règlement** : ajouter une ligne dans `Reglement`, choisir les adhésions et
  inscriptions liées, saisir le montant : solde et statut se calculent, et les
  adhésions passent « Réglé ».
- **Bulletin PDF** ([bulletin-pdf.md](bulletin-pdf.md)) : modèle HTML dans la
  table `Modele`, repères `{{Association}}`, `{{Adresse_association}}`,
  `{{Identifiants}}`, `{{Logo}}`, `{{Saison}}`, `{{Membres}}`, `{{Cotisation}}`,
  `{{Montant}}`, `{{Description_cotisation}}`. Logo : adresse web dans la table
  `Association`.

## Où sont gardés les réglages

`GRIST_BASE_URL`, `GRIST_API_KEY` et l'identifiant du document (`GRIST_DOC_ID` ou
`GRIST_DOC_ID_FACTURATION`) dans `src/private/installation/secrets.env` (droits 600, hors
sauvegardes). Une variable du **`.env` l'emporte** et s'affiche alors sans pouvoir
être changée. Changer d'adresse de serveur demande de ressaisir la clé : elle
n'est jamais envoyée à un autre serveur. Une extension qui lit ces variables
(ex. RDV) les voit au redémarrage suivant.

## Technique

- `src/lib/grist-acces.ts` : `secretGrist()`, `serveurGrist()`, lus à chaque usage
  (jamais `import { GRIST_… } from 'astro:env/server'` dans le cœur).
- `src/lib/grist-documents.ts` : serveur, créer, rattacher, vérifier, compléter ;
  route `/api/admin/grist` (garde `admin`, journal `grist`) ; écran
  `src/components/admin/modules/site/Grist.vue`.
- `src/plugins/documents-grist.ts` : documents par type de structure. Schémas
  (`src/lib/grist-modele.ts`) : `src/lib/grist-asso/schema.ts`,
  `src/plugins/facturation/lib/schema.ts`. **Nouvelle colonne lue par le site =
  l'ajouter au schéma** ; colonne de confort : `facultative: true`.
- Essai en local : image Docker `gristlabs/grist-oss` avec `GRIST_IN_SERVICE=true`,
  `GRIST_SINGLE_ORG`, `GRIST_DEFAULT_EMAIL`.
