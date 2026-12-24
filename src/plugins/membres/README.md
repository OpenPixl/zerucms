# Plugin « Présentation des membres » (`membres`)

Les membres de l'association en cartes : page publique (`/membres` par
défaut), une fiche détaillée par membre, et une section « Membres » pour
l'accueil et les pages enrichies. Proposé aux associations, inactif par
défaut. Le document Grist de l'association est facultatif (voir ci-dessous).

## Mise en route

1. « Plugins » (super admin) : activer « Présentation des membres ». La page
   de configuration règle l'**adresse** de la page (`src/content/membres.yaml`).
2. « Contenus ▾ → Membres » (rédacteur·rice·s, bureau) : créer les fiches et,
   si besoin, les groupes.
3. « Pages » : textes de la page « Membres », lien du menu, activation,
   **membres affichés** (4 ou 8 premiers, tous en une grille, tous par groupe
   — défaut) et **intitulé des groupes** (ex. « La sphère », vide = aucun).
4. Facultatif : section « Membres » sur l'accueil ou une page enrichie ; son
   réglage « Membres affichés » est indépendant de celui de la page
   (choix communs : `lib/affichage.ts`).

Avec « Tous, rangés par groupe », page et sections proposent un **titre par
groupe** (`titres-groupes`, une ligne `<slug>: Titre` par groupe,
`admin/TitresGroupes.vue`) et l'intitulé commun ; vide = nom du groupe.

Les coordonnées sont visibles par tout le monde : les publier avec l'accord
des personnes concernées.

## Choisir parmi les adhérent·e·s (Grist)

Si `GRIST_BASE_URL`, `GRIST_DOC_ID` et `GRIST_API_KEY` sont renseignés (les
mêmes que pour l'adhésion), « Nouveau membre » propose les adhérent·e·s **à
jour de cotisation** : cité·e·s par une adhésion réglée (`Adhesions.Regle`,
formule) dont la cotisation (`Cotisation.Saison`) est celle de la saison
« Actuelle ». Le nom est repris ; e-mail, téléphone et adresse seulement si on
les coche. La fiche garde le numéro de ligne Grist (`adherent:`, jamais
affiché) pour signaler qui a déjà une fiche. Lecture seule ; une fiche n'est
pas dépubliée quand l'adhésion expire. Sans Grist, tout se saisit à la main.

## Contenu

```
src/content/membres/
├── _groupes.yaml            # groupes, dans l'ordre du site (facultatif)
└── cave-saint-jean/         # → /membres/cave-saint-jean
    ├── index.md
    ├── cover.jpg            # photo du haut de la carte
    ├── logo.webp
    └── photo_1.jpg          # photos des blocs
```

```md
---
nom: "Cave Saint-Jean"          # seul champ obligatoire
accroche: "Une phrase, sur la carte."
groupe: "conseils-services"     # slug de _groupes.yaml
order: 1
contact: "Prénom Nom"
adresse: |
  1 rue de l'Exemple
  40000 Mont-de-Marsan
email: "contact@exemple.fr"
telephone: "05 00 00 00 00 | 06 00 00 00 00"
site: "https://www.exemple.fr"          # fiche seulement, comme reseaux et infos
reseaux:
  facebook: "https://www.facebook.com/exemple"
infos:
  - { label: "Horaires", valeur: "Du mardi au samedi" }
cover: "./cover.jpg"
imageCredit: "Photo : Prénom Nom"
logo: "./logo.webp"
isPublish: true
---

Présentation (Markdown + blocs), affichée sur la fiche.
```

Haut de la carte : photo, sinon logo entier, sinon initiales. Un groupe sans
membre publié n'apparaît pas ; les membres sans groupe viennent en dernier.
Changer l'adresse de la page change celle de toutes les fiches.

## Code

| Fichier | Rôle |
|---|---|
| `lib/schema.ts` | Champs (zod), partagés entre la collection (`content.config.ts`) et l'admin |
| `lib/membres.ts` | Lecture au build : `getMembres()`, `getMembresParGroupe()`, `renderMembre()` |
| `lib/writer.ts` | Écriture des fiches, groupes et ordre (transaction sur le dossier) |
| `lib/groupes.ts`, `lib/config.ts` | `_groupes.yaml`, `membres.yaml` |
| `lib/adherents.ts`, `admin/ChoixAdherent.vue` | Adhérent·e·s à jour, lu·e·s dans Grist (`src/lib/grist-asso/`) |
| `api/` | Routes `/api/admin/membres*` (garde `redacteur`) |
| `composants/`, `pages/`, `sections/` | Cartes, page et fiche, section |
| `admin/` | Module « Membres », fichier `.md` d'échange (`membre-markdown.ts`) |

Dans le cœur : page du site `membres` de `src/lib/site-pages.ts`
(`plugin: 'membres'`), collection `membres`, section étalée dans
`home-modules.ts`. Plugin inactif : rien n'est construit, les fiches restent
sur le disque.
