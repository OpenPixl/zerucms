# Créer ou modifier une page

Deux mécanismes coexistent :

- **Pages de contenu** (éditoriales) — un simple fichier Markdown dans
  `src/content/pages/`, créé à la main ou depuis le module **« Pages »** de
  l'Espace Admin (voir plus bas). Aucune ligne de code à écrire. **C'est
  le cas courant.**
  Guide pas-à-pas pour les éditeurs : [`src/content/README.md`](../src/content/README.md).
- **Pages applicatives** — un `.astro` dans `src/pages/` (routage par fichiers
  d'Astro), pour tout ce qui a une logique propre (listes, filtres, formulaires).

## Pages existantes

| Fichier | URL | Type | Contenu |
| :--- | :--- | :--- | :--- |
| `src/pages/index.astro` | `/` | applicative | Accueil (Hero, Actualités, Activités, CTA) |
| `src/pages/activites.astro` | `/activites` | applicative | Les catégories d'activités |
| `src/pages/activites/[category].astro` | `/activites/<categorie>` | applicative | Liste des activités d'une catégorie (`src/content/activites/_categories.yaml`) |
| `src/pages/activites/[category]/[slug].astro` | `/activites/<categorie>/<slug>` | applicative | Détail d'une activité (`src/content/activites/`) |
| `src/pages/actualites.astro` | `/actualites` | applicative | Liste des actualités + filtres + RSS |
| `src/pages/actualites/[slug].astro` | `/actualites/<slug>` | applicative | Détail d'un article (`src/content/news/`) |
| `src/plugins/adhesion/pages/adherer.astro` | `/adherer` | applicative | Adhésion à l'association |
| `src/pages/contact.astro` | `/contact` | applicative | Coordonnées + formulaire de contact |
| `src/pages/[...slug].astro` | (voir ci-dessous) | applicative | **Route attrape-tout** qui rend les pages de contenu |
| `src/pages/404.astro` | (toute URL inconnue) | applicative | Page « en construction » |
| `src/pages/rss.xml.js` | `/rss.xml` | applicative | Flux RSS des actualités |
| `src/content/pages/statuts/index.md` | `/statuts` | contenu | Statuts (lien de pied de page) |
| `src/content/pages/reglement-interieur/index.md` | `/reglement-interieur` | contenu | Règlement intérieur (lien de pied de page) |
| `src/content/pages/mentions-legales/index.md` | `/mentions-legales` | contenu | Mentions légales (lien de pied de page), variables `{{association.…}}` |
| `src/content/pages/association/adhesion-associations/index.md` | `/association/adhesion-associations` | contenu (blocs) | Adhésion des associations : cartes, tarif, bouton |
| `src/content/pages/association/_group.md` | — | contenu | Décrit le menu déroulant « Association » |
| `src/content/pages/association/notre-histoire/index.md` | `/association/notre-histoire` | contenu | Histoire de l'association |
| `src/content/pages/association/ethique-du-logiciel-libre/index.md` | `/association/ethique-du-logiciel-libre` | contenu | Éthique du logiciel libre |
| `src/content/pages/association/conseiller-numerique/index.md` | `/association/conseiller-numerique` | contenu | Conseiller·ère numérique |

## Ajouter une page de contenu (cas courant)

1. Créer `src/content/pages/<slug>/index.md` (le chemin du dossier = l'URL) :

   ```
   src/content/pages/notre-projet/index.md        -> /notre-projet
   src/content/pages/association/partenaires/index.md  -> /association/partenaires (dans le dropdown)
   ```

2. Frontmatter :

   ```md
   ---
   title: "Notre projet"
   description: "Résumé affiché sous le titre et en méta description SEO."
   menu:
     show: true      # true = visible dans la barre de navigation
     order: 15        # position (petit = plus à gauche / plus haut)
     label: "Projet"  # facultatif : texte du menu si différent du titre
   ---

   Contenu en **Markdown**…
   ```

3. `npm run build` (ou dev) : la route `/notre-projet` et l'entrée de menu
   existent. Aucun `.astro` à créer.

### Détails

- **Brouillon** : `isPublish: false` = page absente du site (404, menu, pied
  de page, plan du site, pages réservées), filtrée en un seul endroit,
  `getContentPages()` ; défaut : publiée. Toujours visible dans le module.
- **Hors menu mais accessible** : omettre le bloc `menu:` ou mettre
  `show: false`.
- **Pied de page** (liens du bas : mentions légales, CGV, statuts…) :
  `pied: { show: true, order: <n> }`, page à la racine ; libellé =
  `menu.label`, sinon le titre. Règle partagée `src/lib/pied-pages.ts`
  (`piedDeLaPage()`) : une page de `PIED_HISTORIQUES` (`mentions-legales`,
  `statuts`, `reglement-interieur`) sans `pied:` et hors du menu y figure
  d'office (affichage figé d'avant ce réglage) ; la retirer du pied écrit
  `pied: { show: false }`. Rendu : `Footer.astro`.
- **Menu déroulant** : ranger les pages dans un sous-dossier + y placer un
  `_group.md` (`label`, `order`). Voir [navigation.md](navigation.md).
- **Valeurs de la configuration dans le texte** : variables
  `{{association.nom}}`, `{{association.adresse}}`, `{{hebergeur.nom}}`…
  (`src/lib/page-variables.ts`), remplacées à l'affichage (ex.
  `mentions-legales`) ; aussi dans le texte des actualités et des activités
  (`renderNews()`, `renderActivity()`).
- **Saisie du texte dans l'admin** : `src/components/admin/texte/` —
  `ChampTexte.vue` (libellé + icône d'agrandissement, barre de mise en forme
  `BarreMiseEnForme.vue` / `mise-en-forme.ts` qui écrit le Markdown :
  `##`, `**`, `<u>`, listes, citation, lien, raccourcis Ctrl+B/I/U/K,
  `execCommand('insertText')` pour garder Ctrl+Z ; variables et liens
  insérés au curseur ; `insererBloc(id)` exposé pour `BlocsEditor`), et
  `EditeurPleinEcran.vue` (fenêtre sous la barre d'admin, à gauche
  du panneau du module dès `lg` — blocs réglés à droite —, par-dessus en dessous ;
  champ du formulaire masqué tant qu'il est ouvert, `required` reporté sur lui, dans son DOM comme l'éditeur des RDV : colonne informations du site / liens / blocs, texte,
  aperçu **à la place** du texte, bouton « Aperçu » / « Modifier » (ouverture sur le texte ; la colonne étroite y ramène) `apercu.ts` = CommonMark + `sanitizeNewsHtml` + variables, repères
  de blocs montrés). Le texte reste du Markdown (fichier `.md` inchangé).
- **Blocs et sections** — deux notions distinctes :
  - **blocs** = éléments qui enrichissent un *contenu* (page, actualité,
    activité), placés dans le texte : `blocs:` + marqueurs `[[bloc:<id>]]`
    seuls sur leur ligne (catalogue `src/lib/blocs.ts`, rendu
    `src/components/blocs/BlocView.astro`), **dans toute page** ;
  - **sections** = bandes pleine largeur qui enrichissent une *page* : un
    seul catalogue pour l'accueil et les pages enrichies
    (`src/lib/home-modules.ts`, code : « modules » ; rendu commun
    `src/components/sections/Sections.astro`).
- **Deux types de page** : **simple** (`type` absent ou `classique` : texte
  + blocs) et **enrichie** (`type: enrichie` + `sections:` = liste des
  sections dans l'ordre d'affichage). Section **« Contenu de la page »**
  (`contenu`, pages enrichies seulement : `contexte: 'page'`) = le texte
  et ses blocs, placé où l'on veut ou retiré (texte alors facultatif),
  avec la même colonne de droite qu'une page simple (partage, sommaire :
  `Article.astro`).
  En-tête de page (titre, fil d'Ariane) sauf si la première section en
  tient lieu (Bandeau, Présentation : `h1`). Ancienne page `type: enrichie`
  **sans** `sections:` (blocs seulement, avant 0.5.32) = page simple, à la
  lecture comme à l'enregistrement. Ajouter un type de bloc = une entrée
  dans `BLOC_TYPES` + une branche dans `BlocView.astro` ; une section = une
  entrée dans `MODULES_DU_CMS` de `home-modules.ts` + son composant dans
  `Sections.astro`.
- **Blocs avec médias** : **Photos** (`photos`, 1 à 12, disposition
  automatique / 1 / 2 / 3 colonnes, `legende` générale facultative sous
  la grille, en plus de celle de chaque photo), **Carrousel** (`carrousel`, 2 à 20
  photos, interrupteurs `fleches`, `points`, `auto` + `delai` en secondes,
  `legende` générale facultative ;
  `src/components/blocs/Carrousel.astro`, scroll-snap sans bibliothèque,
  bouton pause si défilement automatique, suspendu au survol / focus /
  « réduire les animations ») et **Vidéo** (`video`, une seule : lien
  YouTube — intégré par youtube-nocookie.com —, Vimeo ou PeerTube
  Framatube / peertube.fr, `videoEmbed()` de `blocs.ts` ; aucun autre site,
  pas de fichier vidéo déposé). Types de champ `photo`, `video`,
  `interrupteur` (`oui` / `non`, `defaut`) et `si` (champ affiché selon un
  interrupteur). Photos = fichiers `photo_<n>.jpg` du **dossier du
  contenu** (à côté de `cover.jpg`, déplacés avec lui) : choisies dans le
  module, réduites à 2 000 px dans le navigateur (`pages/bloc-photos.ts` :
  `fournirBlocPhotos()` / `useBlocPhotos()`, champ `nouvelle:<clé>`), ou
  **déposées avec le `.md`** (citées par leur nom, `.zip` accepté :
  `src/components/admin/depot.ts`), envoyées avec le contenu (`photos`,
  sous la valeur du champ qui les cite), écrites par `src/lib/bloc-writer.ts`
  (sharp, 2 000 px, sans métadonnées ; n = numéro suivant le plus grand déjà
  pris dans le dossier), celles qu'aucun bloc ne cite plus supprimées ; rendu
  par `<Image>` via `src/lib/bloc-images.ts` (`import.meta.glob`), fichier
  manquant ignoré ; vignettes du module : `blocPhotoUrls` des GET.
- **Sections à éléments** (champ `items` d'une section, mêmes règles que
  les éléments des blocs : `validerElements`, éditeur `ElementsEditor.vue`
  partagé avec les blocs, photos dans le dossier de la page — accueil :
  `src/content/pages/` —, `sectionPhotos()`, `preparerBlocs(…, { sections })`) :
  **Grille de tarifs** (`tarifs`, 1 à 6 formules : `titre`, `prix`,
  `periode`, `description`, `details` en Markdown — liste « - » affichée
  cochée —, `bouton` + `lien`, `avant` (interrupteur) + `mention` = pastille
  de la formule mise en avant ; `note` sous la grille), **L'équipe**
  (`equipe`, 1 à 30 personnes : `photo` facultative — initiales sinon —,
  `nom`, `role`, `texte`, `lien`, sans cadre ; `colonnes` 2 / 3 / 4 = nombre par
  ligne, rangées centrées (ligne incomplète au milieu) ; `items.liste: true`
  = liste d'éléments, pas la grille de vignettes) et **Bandeau
  défilant** (`defilement`, 2 à 30 logos : `photo`, `nom` (texte
  alternatif, infobulle), `lien` ; `titre`, `vitesse` lente / normale /
  rapide, `gris` ; boucle CSS sur deux copies de la liste — la seconde
  `aria-hidden` —, pause au survol / focus, immobile et sur plusieurs
  lignes si « réduire les animations »). Composants `TarifsSection`,
  `EquipeSection`, `DefilementSection`, au style des autres sections :
  conteneur `max-w-6xl`, en-tête commun aligné à gauche (`EnTeteSection` :
  surtitre, titre `text-3xl`, texte), grille pleine largeur, champ
  « Couleur du fond » (`champFond()`, teintes de `src/lib/section-fonds.ts`,
  partagées avec Présentation) ; bandeau défilant : logos répétés jusqu'à
  12 par bande pour toujours remplir la largeur (répétitions masquées aux
  lecteurs d'écran et au mouvement réduit).
- **Images transparentes** (logos) : réduites en WebP dans le navigateur
  (`bloc-photos.ts`) puis écrites en `photo_<n>.webp` par `bloc-writer.ts`
  (`stats().isOpaque` de sharp) ; les photos opaques restent en JPEG.
- **SVG** : accepté seulement pour un champ `photo` marqué `svg: true`
  (logos de la section « Bandeau défilant ») — refusé ailleurs par
  `checkBlocField` ; envoyé et écrit tel quel (`photo_<n>.svg`), contenus
  actifs refusés (`svgProblem()` de `src/lib/svg-sur.ts`, partagé avec le
  logo du site). Logos affichés sur 64 px de haut (80 px sur écran large).
- **Blocs et texte** : `BlocView.astro` enveloppe chaque bloc dans `.bloc` ;
  les règles des liens et listes de `.markdown-content` (`global.css`,
  hors couche, donc plus fortes que les utilitaires) l'excluent
  (`:not(.bloc *)`) — sinon un bouton plein prend la couleur des liens.
  La marge des `p` du texte s'applique encore aux blocs.
- **Photos dans le formulaire** (blocs dont les éléments ont un champ
  `photo` : Photos, Carrousel, section Bandeau défilant) : `modules/pages/PhotosGrille.vue` au lieu
  de la liste d'éléments de `BlocsEditor.vue` — grille de 4 vignettes par
  ligne, numéro et pastille orange (champ obligatoire vide) sur chaque
  vignette, corbeille dans un coin (masquée au minimum d'éléments du bloc),
  dernière case « + Ajouter » (une ou plusieurs photos, `ajouterPhotos` de
  `BlocsEditor` : d'abord les éléments sans photo). Clic sur une vignette =
  panneau déroulé sous la grille (remplacer la photo, autres champs de
  l'élément via `BlocFields`) ; l'élément ouvert est suivi par référence,
  il reste ouvert quand l'ordre change. Ordre : glisser-déposer de la
  vignette entière (`vue-draggable-plus`, `draggable: '.tuile'` pour
  laisser la case d'ajout en place, `delay` 250 ms au doigt seulement pour
  garder le défilement), et boutons « Reculer » / « Avancer » du panneau
  pour le clavier. Les autres blocs à éléments (cartes…) gardent la liste
  avec poignée et flèches ↑/↓.
- **Blocs dans les actualités et les activités** : mêmes blocs
  (`blocs:` facultatif dans leur en-tête, éditeur
  dans l'onglet Contenu, rendu `ContenuBlocs.astro` par `renderNews()` /
  `renderActivity()` qui renvoient `parts`). Marqueur sans bloc : refusé à
  l'enregistrement, ignoré au rendu.
- **Fichiers `.md` avec photos** : modèles commentés (`cover:`, `blocs:`),
  dépôt du `.md` avec ses photos ou en `.zip` (« Ajouter un contenu »,
  création d'actualité / de page, « Charger un fichier modifié ») ;
  « Télécharger le fichier » produit un `.zip` (`.md` + `photo_<n>.jpg` +
  `couverture.jpg`) dès que le contenu a des photos (`zip-contenu.ts`,
  `GET /api/admin/photos-contenu`), redéposable tel quel.
- **`.mdx`** : reste lu par la route attrape-tout (composant `Content`),
  pour une page écrite dans le code avec ses propres `import`. Le module
  « Pages » la montre comme **page technique** (lecture seule) : le MDX
  s'exécute sur le serveur, il n'est jamais écrit depuis le site.
- **Sommaire** : `src/pages/[...slug].astro` affiche automatiquement le sommaire
  « Sur cette page » si le contenu a plus d'un titre (`<h2>`/`<h3>`).
- **Partage** : chaque page affiche un bouton de partage Facebook (colonne de
  droite, ou sous le texte sur mobile) ; l'aperçu reprend le titre, la
  `description` et l'image de couverture. Voir [partage.md](partage.md).

### Rendu et sécurité

Une page `.md` est affichée à partir du HTML rendu par le Content Layer,
**nettoyé** comme celui des actualités (`sanitizeNewsHtml()`,
`src/lib/sanitize-news.ts` : `<script>`, `on…=`, `javascript:` retirés,
balisage et classes gardés), variables remplacées, puis découpé aux
marqueurs de blocs (`pageParts()`, `src/lib/content-pages.ts`). Le texte
Markdown des blocs passe par le même nettoyage (`markdown-fragment.ts`).

## Module « Pages » (Espace Admin)

Groupes `redacteur` / `admin` / `superadmin`. Écrit dans les sources puis
reconstruit le site, comme le module « Actualités »
([publication.md](publication.md)) — ou, avec « Enregistrer sans publier »,
ajoute la modification au lot en attente, publié plus tard en une fois :

- `src/components/admin/modules/SitePagesModule.vue` — liste en quatre blocs :
  menu de navigation tel qu'affiché (pages du site actives, liens directs,
  menus déroulants et leurs pages, triés par position), pages libres (racine,
  `menu.show` faux), pages réservées, bibliothèque (pages du site
  désactivées, bouton « Activer ») ; formulaires (`pages/SitePageForm.vue` pour
  une page du site), (`pages/PageForm.vue`,
  `pages/BlocsEditor.vue`, `pages/BlocFields.vue` — champs `markdown` et
  `url` suivis du sélecteur de liens `LinkPicker.vue`) ; création = choix
  **page simple** ou **page enrichie** (onglet « Sections » :
  `HomeModulesEditor.vue` `contexte="page"`), ou dépôt d'un fichier `.md` qui
  pré-remplit le formulaire (`pages/page-markdown.ts` : `parsePageMarkdown()`,
  modèles `downloadPageTemplate()` ; emplacement, adresse, accès et photo
  restent à régler dans le formulaire, le serveur revalide tout).
- `src/lib/page-writer.ts` — validation identique au schéma (adresse libre et
  non prise par une page applicative de `src/pages/` ou un fichier de
  `public/`, liens sûrs, variables connues, blocs valides, marqueurs ↔ blocs),
  position dans le menu calculée (pas de champ dans le formulaire) : gardée
  si la page reste au même niveau, sinon dernière (`menuOrderFor()`, max + 10),
  écriture dans une **transaction** (copie de `src/content/pages/`, remise en
  place si la reconstruction échoue). Déplacer une page (autre menu déroulant,
  hors menu déroulant, réservée) ou changer son adresse **change son URL**.
- Menus déroulants : `_group.md` (libellé, position dans le menu de
  navigation : dernière à la création, puis glisser-déposer ou flèches) ; l'adresse d'un menu déroulant est fixée à sa création ; seul
  un menu déroulant vide se supprime ; sans page, il n'apparaît pas sur le
  site. Un seul niveau. (« Menu » seul = menu de navigation, frontmatter
  `menu:`.)
- **Pages du site** (bibliothèque `src/lib/site-pages.ts`, `SITE_PAGES` :
  Accueil, Activités, Actualités, Contact ; pages `.astro` du code) : par
  page, activation (`canDisable`, l'accueil est toujours actif), lien dans le
  menu (libellé, position, visibilité) et **textes** décrits par sections
  (`{ name, label, default, multiline? }`, variables `{{association.…}}`).
  **L'accueil** (`modules: true`) est une suite de **modules** :
  catalogue `src/lib/home-modules.ts` (`HOME_MODULES` : bandeau, actualites,
  activites, appel, partenaires, texte, plus ceux des extensions installées (ex. `rdv` : `definitions.ts` de l'extension, [extensions.md](extensions.md)) ; champs au format
  des blocs, `default` par champ, `multiple` pour les types répétables),
  liste complète enregistrée dans `pages.accueil.modules` (valeurs
  explicites ; absente = `DEFAULT_HOME`, identique à `DEFAULT_HOME` = non
  écrite), validée par `validateHomeModules()` (build et écriture), éditée
  par `HomeModulesEditor.vue` (réutilise `BlocFields.vue` ; photo du
  bandeau = `HomePhotoField.vue`, envoyée avec la page — champ `photo` du
  `PUT /api/admin/pages-du-site/accueil`, `src/lib/home-photo.ts` :
  `images/accueil.jpg` réduite à 2 400 px, ou retirée), rendue par
  `src/pages/index.astro`. Nouveau type = entrée `HOME_MODULES` + branche dans
  `index.astro`. Le planning (`WeeklyAgenda`) n'en fait pas partie : il lit
  Grist à chaque requête, l'accueil est prérendu.
  Seuls les écarts aux valeurs par défaut sont écrits dans
  `src/content/pages/_pages-site.md` (collection `sitePages`,
  `pages: { <id>: { active, label, order, show, textes } }` ; fichier
  toujours présent, `pages: {}` sans réglage — une collection vide ferait
  avertir Astro à chaque requête ; page ou texte inconnu, accueil désactivé =
  build en échec). Lecture au build : `getSitePage(id)`
  (`src/lib/site-pages-content.ts`, textes prêts dans `t`), utilisée par les
  pages et `getNavTree()` ; écriture : `saveSitePage()`.
- **Page désactivée = 404** : la page renvoie `new Response(null, { status: 404 })`
  (page 404 du site) ; une page prérendue étant quand même écrite dans
  `dist/client`, l'intégration `src/integrations/site-pages.ts` retire son HTML
  en fin de build. Les liens de l'accueil vers une page désactivée sont
  masqués (`inactiveSiteHrefs()`) ; les autres liens du site vers elle (ex.
  « Nous contacter » de /adherer) mènent à la 404.
- Nouvelle page dans la bibliothèque : une entrée `SITE_PAGES` (textes et
  valeurs par défaut), lecture de ses textes avec `getSitePage()` dans la page
  `.astro`, et `if (!page.active) return new Response(null, { status: 404 })`.
- Emplacement **« Pied de page »** du formulaire (`PageForm.vue`) : page à la
  racine, `menu.show: false`, `pied.show: true`, dernière position à
  l'arrivée (`piedOrderFor()`) ; section « Pied de page » de la liste,
  ordonnable (niveau `pied`, clés `pied:<chemin>`).
- Ordre : glisser-déposer (poignée ⠿) ou flèches ↑/↓ dans le bloc « Menu de navigation » (premier niveau :
  liens du site, liens directs, menus déroulants ; ou pages d'un menu
  déroulant) ou « Pied de page » (`pied.order`), brouillon local puis `PUT /api/admin/ordre-menu`
  (`saveMenuOrder()` : liste complète du niveau exigée, positions
  renumérotées 0, 10, 20… dans `menu.order`, `_group.md` et
  `_pages-site.md`, une seule transaction et une seule publication).
- **Aperçu d'un brouillon** : œil de sa ligne →
  `/espace-benevoles/apercu/<chemin>`
  (`src/pages/espace-benevoles/apercu/[dossier]/[...page].astro`, à la
  demande ; `getPageOuBrouillon()`) : toute personne connectée (brouillon
  d'une page réservée : ses groupes), 401 sans révéler si la page existe,
  redirection si elle est publiée. Montre la dernière version **construite** :
  « Enregistrer sans publier » n'y paraît qu'après la publication (signalé).
- **Publier / Retirer du site** : bouton de chaque ligne (`PageRow.vue`,
  `ConfirmIconButton`, tout de suite ou « Plus tard » = lot) →
  `PATCH /api/admin/pages/<chemin>` `{ isPublish }` (`setPagePublished()` :
  seul `isPublish` change dans l'en-tête, pages `.mdx` comprises ; journal
  `page.publication` / `page.retrait`). Aussi : case « Publiée » du formulaire,
  `isPublish` du fichier `.md`.
- Routes : `GET/POST /api/admin/pages`, `GET/PUT/PATCH/DELETE /api/admin/pages/<chemin>`,
  `POST /api/admin/menus-deroulants`, `PUT/DELETE /api/admin/menus-deroulants/<dossier>`,
  `PUT /api/admin/pages-du-site/<id>`, `PUT /api/admin/ordre-menu` ; chaque
  action est consignée au journal.

### Comment ça marche

Les pages forment la **content collection** `pages` (`src/content.config.ts`,
[doc Astro](https://docs.astro.build/en/guides/content-collections/)) : loader
`glob` sur `src/content/pages/**/index.{md,mdx}`, identifiant = chemin du
dossier (= l'URL), schéma validé au build (`title`, `description`, `menu`,
`cover` via `image()`, `imageCredit`, `access`). Les `_group.md` forment la
collection `pageGroups` (libellé et ordre des menus déroulants) et ne
produisent pas de route.

`src/lib/content-pages.ts` expose `getContentPages()` (async,
`getCollection`), `renderPage()` (`render()`) et `getGroups()` /
`groupMetaOf()`. Le rendu est partagé par `src/components/article/ContentPageView.astro` :

- `src/pages/[...slug].astro` — pages **publiques**, **prérendues** (une page
  HTML par page via `getStaticPaths()`) ;
- `src/pages/espace-benevoles/[...slug].astro` — pages **réservées**
  (`src/content/pages/espace-benevoles/`), rendues **à la demande** avec
  contrôle d'accès ([auth.md](auth.md#réserver-une-page-de-contenu)). Leur
  contenu n'est jamais écrit dans le `dist/` statique.

## Renommer une page de contenu

### Changer seulement le titre affiché (URL inchangée)

Un seul endroit : `title:` dans `src/content/pages/<slug>/index.md`. L'onglet,
le `PageHeader`, le fil d'Ariane et le libellé de menu (s'il n'y a pas de
`menu.label`) se mettent à jour automatiquement.

### Changer le slug (l'URL change)

1. Renommer le dossier : `src/content/pages/historique/` →
   `src/content/pages/notre-histoire/` (ou le déplacer dans un sous-dossier
   pour le faire passer dans un dropdown).
2. `title:` du frontmatter si besoin.
3. Liens entrants : `grep -rn "/historique" src/` — fils d'Ariane d'autres
   pages, liens dans d'autres contenus. Le menu, lui, suit automatiquement.
4. Site en ligne : ajouter une redirection dans `astro.config.mjs` —
   `redirects: { '/association/historique': '/association/notre-histoire' }`.
5. `npm run build` pour vérifier.

Il n'y a plus de fichier `.astro` ni d'appel `getPageBySlug('<slug>')` à tenir
synchronisés : le slug **est** le chemin du dossier.

## Ajouter une page applicative (`.astro`)

Réservé aux pages avec logique propre. Créer `src/pages/ma-page.astro` :

```astro
---
import Layout from '../layouts/Layout.astro';
import PageHeader from '../components/sections/PageHeader.astro';
---

<Layout
	title="Titre · numérik&Co"
	description="Description SEO"
	breadcrumbs={[{ label: 'Accueil', href: '/' }, { label: 'Titre affiché' }]}
>
	<PageHeader slot="page-header" title="Titre affiché" description="Sous-titre" />

	<section class="mx-auto max-w-6xl px-4 py-16 sm:px-6">
		<!-- contenu -->
	</section>
</Layout>
```

Pour qu'elle soit réglable depuis l'Espace Admin (menu, textes,
activation), l'ajouter à la bibliothèque `SITE_PAGES` de
`src/lib/site-pages.ts` (voir plus haut) — le routage par fichiers crée la
route, mais pas l'entrée de menu.

## Lien vers une page inexistante

Tout `href` vers une page pas encore créée retombe sur `src/pages/404.astro`
(statut HTTP 404 réel, présentation soignée). On peut donc poser les liens de
navigation à l'avance.
