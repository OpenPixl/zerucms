## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

**Branches** ([docs/developpement.md](docs/developpement.md#branches-et-versions-flux-git)) :
tout le travail se commite sur `DEV` ; `master` ne reçoit que
`git merge --no-ff DEV` (« Merge branch 'DEV' ») et les commits « Version
X.Y.Z » (`npm version … -m "Version %s"`, tag) ; DEV rattrape ensuite master
(`git merge --ff-only master`). Jamais de développement ni de fusion en
avance rapide sur `master`. Le flux git (fusions, réécriture d'historique,
force-push) est décidé par le mainteneur : ne pas le changer sans accord.

Sauvegarde / restauration d'un site (façon Grav) : `./sauvegarde.sh`,
`./restauration.sh <zip>` ou module « Sauvegardes » — ZIP (`fflate`) de
`src/content/` + `extensions/` (hors README et dossiers « . » ; restaurée
seulement si le manifeste porte `extensions: true`, archives ≥ 0.5.22) +
`src/private/accounts` + `src/private/journal` dans
`src/private/sauvegardes/`, logique unique `scripts/sauvegarde.mjs` ; restaurer =
synchroniser en place (fichiers différents réécrits, en trop supprimés,
jamais de dossier vidé : volumes, surveillance du dev), état courant sauvegardé avant. `update.sh` /
`update.mjs` sauvegardent automatiquement avant de mettre à jour (motif
« avant mise à jour », `--garder 5`, échec = mise à jour annulée,
`--sans-sauvegarde`) ; Docker : par le conteneur en ligne s'il a l'outil,
sinon par l'image visée. Restauration depuis l'admin = **mode maintenance**
(`scripts/maintenance.mjs` : `maintenance.json` dans
`<DATA_DIR>/publication/`, page 503 + barre de progression, état sur
`/__maintenance` ; porte posée par `scripts/serveur.mjs` (lancé par `npm start`), qui lance lui-même
le serveur HTTP — `ASTRO_NODE_AUTOSTART=disabled` + `handler` de
l'adaptateur — et lève la maintenance une fois à l'écoute ; progression =
`publish({ maintenance: true })` qui lit la sortie du build). Maintenance
**manuelle** : module « Site » (`SiteModule.vue`, bureau, menu
« Paramètres »), route `/api/admin/maintenance`, `manuel: true` + message
dans `maintenance.json`, membres connectés admis (cookie
`numerik_connecte`), formulaire de connexion sur la page, aperçu
`/__maintenance/apercu`, gardée au redémarrage et après une mise à jour,
restauration… (`horsLigne` : mise de côté par `ouvrirMaintenance`, remise par
`fermerMaintenance`), pastille « Maintenance »
de la barre (`src/components/admin/maintenance.ts`) ; en dev, porte posée
sur le serveur Vite par `src/integrations/maintenance.ts` (le middleware ne
voit pas les cookies des pages prérendues). Sauvegarde de
sécurité sautée si l'état est déjà dans une archive (`empreinte` du
manifeste) ou si c'est le contenu de démonstration ; état précédent gardé en
mémoire pour le retour arrière. Super admin : archive déposée = restaurée
aussitôt (case cochée par défaut). Détail :
[docs/sauvegarde.md](docs/sauvegarde.md).

Mise à jour d'un site : `./update.sh [vX.Y.Z]` (Docker : `NUMERIK_VERSION`
dans `.env`, construction à côté par `docker compose run` dans le volume
`.releases`, bascule, vérification, retour arrière ; Node seul :
`scripts/update.mjs`, sauvegarde `.update/`, code du modèle remplacé hors
`src/content/`, `src/private/`, `.env`). `serveur.mjs` réutilise une version de
`.releases/` déjà construite avec la même empreinte (`findRelease`) ;
`pruneReleases` ne supprime jamais la version active. Docker : avant le
`docker pull`, `nettoyer_images` d'`update.sh` supprime les images du modèle
autres que la version en ligne et la version visée (+ `image prune`), sauf
`--no-pull` ; disque plein au pull = message dédié. Dépôt transféré de
`Numerik-Co/numerik2026` à `OpenPixl/zerucms` (0.5.8 = transition) :
`migrer_image` d'`update.sh` passe le `docker-compose.yml` du serveur de
`ghcr.io/numerik-co/numerik2026` à la nouvelle image (copie
`docker-compose.yml.avant-<version>`, image en ligne ré-étiquetée).
Production sans Docker = **`git clone` + `npm install` + `npm start`**
(souhait explicite : rien d'exotique, pas de PM2 ; mise à jour = bouton
**« Mettre à jour »** (module « Mise à jour », bureau et super admin, menu Paramètres, badge de la
barre : `MiseAJourModule.vue`, route `/api/admin/mise-a-jour`,
`src/lib/mise-a-jour.ts` → `scripts/update.mjs --suivi` en maintenance
nature `mise-a-jour`, progression `@@<n>|<étape>`, relance `restartServer`,
`lancerTacheExclusive` de `site-build.ts` ; image Docker seule : même
bouton, voir plus bas ; `docker-compose.yml` du modèle : même bouton
depuis la 0.5.41, dossiers du serveur à leur place) ou
`./update.sh` (même script) : installation git reconnue, fichiers du modèle
modifiés sur le serveur mis de côté (`git stash`), avance rapide sinon
`checkout --detach`, `npm install`, construction à côté, retour exact en cas
d'échec ; `git pull` + `npm install` reste possible ; en
continu : `sudo npm run service` = `scripts/service.mjs`, unité systemd
`<dossier>.service` au nom du compte propriétaire du dossier, `-- retirer` ;
docs/deploiement.md partie B).
`npm start` = superviseur `scripts/start.mjs`, qui lance et relance
`scripts/serveur.mjs` (`node --env-file-if-exists=.env` : construit le site si
l'empreinte version + `SITE_URL` + `src/content/` diffère de
`dist/build-info.json`, puis lance le serveur HTTP de `dist/server/entry.mjs`
derrière la porte du mode maintenance ; serveur à l'écoute **avant** la
construction : page « en cours de préparation » avec progression, nature
`preparation`). Docker : même script (`CMD`), image sans site construit,
**complète et autonome** (« image seule », NAS : `docker run -p 8080:4321 -v
zerucms:/app/data ghcr.io/openpixl/zerucms`, docs/deploiement.md partie F) :
`ENTRYPOINT` tini + `scripts/docker-entrypoint.sh`, qui range tout dans le
**seul volume `/app/data`** par liens (`src/content` → `data/contenu`,
`extensions` → `data/extensions`, `.releases` → `data/releases` ; dossier
déjà monté à part = ancien `docker-compose.yml`, laissé tel quel) ; `VOLUME`,
`HEALTHCHECK` (`/__maintenance`) ; **mise à jour de l'image seule** par le
bouton, sans `docker.sock` ni recréer le conteneur (`ZERUCMS_IMAGE_SEULE`
posée par l'entrypoint) : `miseAJourImage()` d'`update.mjs` installe la
version dans `<DATA_DIR>/modele/<X.Y.Z>/` (code, `node_modules`,
`.releases/`, `.pret` en dernier), `start.mjs` + `scripts/versions-image.mjs`
lancent la plus récente entre image et volume, écartent une version arrêtée
avant le message `pret` de `serveur.mjs`, sauvegardent le contenu quand
l'image a été remplacée (`en-ligne.json`), gardent deux versions ;
superviseur = celui de l'image (rester compatible), ne pas augmenter
`engines.node` sans nécessité ; test
`.github/tests/mise-a-jour-image-seule.sh`), images `amd64` + `arm64` (`release.yml`,
QEMU). Sans `SITE_URL` nulle part : adresse **provisoire**
`http://localhost:<port>` (`ZERUCMS_ADRESSE_PROVISOIRE`), demandée par
l'assistant d'installation (champ « Adresse du site ») puis modifiable dans
le module « Site », onglet Adresse (`/api/admin/adresse-site`, garde
`admin`, reconstruction en maintenance, journal `site.adresse`) ; gardée
dans `<DATA_DIR>/installation/secrets.env` (`ecrireAdresse()` de
`src/lib/installation.ts`), le `.env` l'emporte. Versions publiées et mises à jour :
[docs/mise-a-jour.md](docs/mise-a-jour.md).

### Variables d'environnement

Déclarées dans `astro.config.mjs` (`env.schema`, `astro:env`), **toutes en
`access: 'secret'`** : lues au démarrage du serveur, jamais recopiées dans
`dist/` (vérifié : aucun secret dans le build). Lire via
`import { X } from 'astro:env/server'` — **jamais `import.meta.env.X`** pour
un secret (Vite le figerait dans le build). Toutes facultatives : une fonction
non configurée se désactive. Changer le `.env` = redémarrer, pas rebuild.
⚠️ Dans un module chargé par le **middleware** (ex. `src/lib/auth/session.ts`),
lire le secret à l'usage avec `getSecret('X')`, pas par import nommé : en
dev, le middleware est chargé avant le `.env` et l'import vaudrait `undefined`.
Exception : `DATA_DIR` (`process.env`, `src/lib/data-dir.ts`, partagé avec le
CLI). Autre exception, **`SITE_URL`** (domaine public, sinon provisoire, cf. image seule ; obligatoire pour
`build`, sinon `http://localhost:4321`) : lu **à la construction** par
`astro.config.mjs` (`loadEnv`) pour `site` et `security.allowedDomains` ;
le changer puis redémarrer suffit (`scripts/start.mjs` reconstruit). Détail : [docs/api.md](docs/api.md#variables-denvironnement).

**Données privées = `src/private/`** (0.5.41 ; comptes, connexions,
journal, sauvegardes, secrets, état des publications), à côté de
`src/content/` (publié) : emplacement décidé par le seul
`scripts/donnees.mjs` (`dossierDonnees()`, `preparerDonnees()` : droits 700 ;
`dataDir()` côté TypeScript) : `DATA_DIR`, sinon `src/private/`, sinon l'ancien
`data/` s'il contient les données. Ignoré par git, Docker, Tailwind et Vite.
**Jamais `join(root, 'data')` en dur.** Docker : `./src/private` monté sur
`/app/data` ; `migrer_donnees` d'`update.sh` y déplace `./data` une fois. Dans les
archives de sauvegarde, les noms restent `data/accounts`, `data/journal`.
**Bouton « Mettre à jour » sous Docker** : actif dès que contenu et
extensions sont hors du conteneur (volume unique ou dossiers montés à part),
versions dans `/app/data/modele` ; `relierDonnees(root, imageRoot)` suit
l'emplacement réel du contenu ; `update.sh` lit la version servie
(`en-ligne.json`). Test `.github/tests/mise-a-jour-compose.sh`.

## Contenu & navigation

Ce projet est un template déployé pour plusieurs structures. Les pages
éditoriales et le menu se pilotent **uniquement** depuis `src/content/` — voir
`src/content/README.md` (guide destiné aux éditeurs).

Fonctionnement technique :

- `src/pages/[...slug].astro` — route attrape-tout **prérendue** ; rend toute
  page publique `src/content/pages/<...>/index.{md,mdx}`. Aucun wrapper
  `.astro` par page. Rendu partagé : `src/components/article/ContentPageView.astro`.
- `src/pages/espace-benevoles/[...slug].astro` — pages réservées
  (`src/content/pages/espace-benevoles/`), seules rendues à la demande.
- `src/lib/content-pages.ts` — collections `pages` / `pageGroups`
  (`getContentPages()`, `pageParts()`, `renderPage()`, `getGroups()`),
  frontmatter `menu:` et fichiers `_group.md`. Page `.md` : HTML nettoyé
  (`sanitizeNewsHtml`), variables `{{association.…}}`
  (`src/lib/page-variables.ts`) et **blocs** dans toute page (`blocs:`
  + marqueurs `[[bloc:<id>]]` seuls sur leur ligne ; catalogue
  `src/lib/blocs.ts`, rendu `src/components/blocs/BlocView.astro` ; nouveau
  bloc = entrée `BLOC_TYPES` + branche `BlocView` ; blocs **Photos**,
  **Carrousel** (`Carrousel.astro`) et **Vidéo** (`videoEmbed()` : YouTube
  nocookie, Vimeo, Framatube / peertube.fr) : photos `photo_<n>.jpg` (n = numéro suivant le plus grand)
  dans le dossier du contenu, choisies et réduites dans le module
  (`pages/bloc-photos.ts`) ; **blocs communs aux pages enrichies,
  actualités et activités** (`blocs:` des trois collections,
  `blocsSchema()` de `content.config.ts`) : écriture `src/lib/bloc-writer.ts`
  (`preparerBlocs` : validation + photos fournies sous la valeur du champ —
  `nouvelle:<clé>`, nom de fichier déposé, copie —, `ecrireBlocPhotos` ;
  image transparente = `photo_<n>.webp`, sinon `.jpg`,
  `marqueursSansBloc`), découpage `src/lib/bloc-parts.ts`, rendu
  `ContenuBlocs.astro` (prop `dossier` relatif à `src/content/` ; chaque bloc
  dans `.bloc`, exclu des règles liens / listes de `.markdown-content`), photos
  `src/lib/bloc-images.ts` (`blocImage`, `blocPhotoUrls`), éditeur
  `BlocsEditor.vue` dans l'onglet Contenu des trois formulaires (photos des blocs en grille de 4 vignettes : `PhotosGrille.vue`, glisser pour l'ordre, clic = description)
  ; champ du texte `src/components/admin/texte/ChampTexte.vue` (barre de
  mise en forme Markdown `mise-en-forme.ts`, icône d'agrandissement →
  `EditeurPleinEcran.vue` : la fenêtre à gauche du panneau du module (resté accessible dès `lg`), colonne
  variables / liens / blocs + texte, ou à sa place l'aperçu `apercu.ts` (bouton « Aperçu » / « Modifier ») ; repère d'un bloc
  au curseur : `insererBloc(id)`) ; variables `{{association.…}}` aussi
  dans les actualités et activités) ; l'onglet « Partage » d'une activité copie ses
  blocs et leurs photos ; détail [docs/pages.md](docs/pages.md)). `.mdx` = page
  « technique » écrite dans le code, jamais produite par l'admin (le MDX
  s'exécute sur le serveur).
- **Module « Pages »** (`redacteur`) : `SitePagesModule.vue` +
  `modules/pages/*`, `src/lib/page-writer.ts` (validation = schéma,
  transaction sur tout `src/content/pages/`, puis `admin-publish.ts` →
  `site-build.ts`), routes `/api/admin/pages*` et
  `/api/admin/menus-deroulants*`. **Blocs ≠ sections** : un bloc enrichit
  un *contenu* (dans son texte), une **section** enrichit une *page* (bande
  pleine largeur). Deux types de page : **simple** (texte + blocs) et
  **enrichie** (`type: enrichie` + `sections:`, onglet « Sections » du
  formulaire ; ancienne page `enrichie` sans `sections:` = simple). Un seul
  catalogue de sections pour l'accueil et les pages enrichies :
  `src/lib/home-modules.ts` (code : « modules » ; `items` = éléments répétés,
  `contexte: 'page'` = section « Contenu de la page » (`contenu`), pages
  seulement ; sections **Grille de tarifs** `tarifs`, **L'équipe** `equipe`
  (`items.liste`), **Bandeau défilant** `defilement`), rendu commun
  `src/components/sections/Sections.astro` (accueil + `ContentPageView`),
  éditeur `HomeModulesEditor.vue` (prop `contexte`) + `ElementsEditor.vue`
  (éléments, partagé avec les blocs), photos des sections dans le dossier de
  la page (accueil : `src/content/pages/`, `preparerBlocs(…, { sections })`,
  `sectionPhotos()`). Création : page simple ou enrichie,
  ou fichier `.md` déposé qui pré-remplit le formulaire (modèles
  téléchargeables, `modules/pages/page-markdown.ts`) ; **brouillon** =
  `isPublish: false` (écarté par `getContentPages()`, donc absent partout),
  bouton « Publier » / « Retirer du site » de `PageRow.vue` → `PATCH
  /api/admin/pages/<chemin>` (`setPagePublished()`), case « Publiée » du
  formulaire, aperçu pour les personnes connectées
  `/espace-benevoles/apercu/<chemin>` (`getPageOuBrouillon()`, dernière
  version construite) ; emplacement racine / menu déroulant / réservée ; menus déroulants =
  `_group.md`, un seul niveau, suppression si vide. Vocabulaire : « menu »
  = menu de navigation (frontmatter `menu:`), « menu déroulant » = groupe
  type « Association » (code : `dropdown`). **Pages du site** :
  bibliothèque `src/lib/site-pages.ts` (`SITE_PAGES` : Accueil, Activités,
  Actualités, Contact), activables (désactivée = 404, HTML prérendu retiré par
  `src/integrations/site-pages.ts` ; accueil toujours actif, composé de
  **modules** : `src/lib/home-modules.ts`, `HomeModulesEditor.vue`, rendu
  `src/pages/index.astro` ; photo du bandeau réglée dans le module
  « Bandeau » : `HomePhotoField.vue` → champ `photo` du PUT de l'accueil,
  `src/lib/home-photo.ts`, fichier `images/accueil.jpg` ; accroche du bandeau et des pages du site : `**gras**` / `*italique*` (`inlineMarkdownHtml()` de `src/lib/inline-markdown.ts`, `Hero.astro`, prop `markdown` de `PageHeader.astro` ; aussi pour les avantages des partenaires) ; `<title>`/description de l'accueil = textes `titre`/`description` de sa section « Référencement »), lien et
  **textes** réglables (`SitePageForm.vue`, `PUT /api/admin/pages-du-site/<id>`,
  `saveSitePage()`), écarts écrits dans `src/content/pages/_pages-site.md`
  (collection `sitePages`) ; lecture au build `getSitePage(id)`
  (`src/lib/site-pages-content.ts`). Nouvelle page de bibliothèque = entrée
  `SITE_PAGES` + `getSitePage()` dans la page `.astro`. Ordre : glisser-déposer
  ou flèches ↑/↓ du module → `PUT /api/admin/ordre-menu` (`saveMenuOrder()`) ; une nouvelle
  page se place en dernier (`menuOrderFor()`). Emplacement **« Pied de
  page »** (liens du bas : mentions légales, CGV…) : `pied: { show, order }`
  du frontmatter, `src/lib/pied-pages.ts` (`piedDeLaPage()`, anciennes pages
  affichées d'office : `PIED_HISTORIQUES`), section ordonnable du module
  (niveau `pied` de `saveMenuOrder()`), rendu `Footer.astro`.
- **Module « Activités »** (`redacteur`) : `ActivitiesModule.vue` +
  `modules/activites/ActivityForm.vue`, `src/lib/activity-writer.ts`
  (validation = schéma `activites`, frontmatter modifié en place via `yaml`
  Document — commentaires gardés —, transaction sur tout
  `src/content/activites/` : `src/lib/content-transaction.ts`, partagée avec
  `page-writer.ts`), routes `/api/admin/activites*` (`ordre` = glisser-déposer
  ou flèches ↑/↓ par catégorie, `order` renuméroté 1, 2, 3…). Adresse (dossier) fixée à la
  création ; changer de catégorie change l'URL et place la fiche en dernier.
  Onglet **Partage** (modification) : actualité dédiée créée depuis la fiche
  enregistrée (`src/lib/activity-news.ts`, `POST /api/admin/activites/<slug>/actualite`,
  `activite: <slug>` dans son en-tête, lien gardé par `updateNews`) ; la page
  de l'actualité se termine par « Voir l'activité » + « S'inscrire »
  (`lienInscription()` de `src/plugins/activites/index.ts`, fiche publiée seulement).
  Onglet **Créneaux** (plugin `activites`, `admin/CreneauxActivite.vue`,
  `lib/creneau.ts` règles communes, `lib/creneaux-grist.ts`, route
  `/api/admin/creneaux`, garde `redacteur`, journal `activite.creneau`) :
  « Créer le créneau dans Grist » = ajoute une ligne `Activite`, jamais de
  modification ni suppression ; colonnes calculées non écrites
  (`listColumns()`), `Tarif_non_adherent` vide = `null` écrit (sinon Grist met 0) ;
  lu à 0 = non renseigné (`toActiviteOption()`).
  **Catégories** gérées dans le même module (`CategoryForm.vue`,
  `src/lib/category-writer.ts`, routes `/api/admin/activites/categories*`,
  ordre avec celui des fiches dans `ordre`) : fichier de l'asso
  `src/content/activites/_categories.yaml` (lu par `src/lib/categories.ts`,
  `?raw` + zod via `import.meta.glob` ; absent = `DEFAULT_CATEGORIES`),
  adresse fixée à la création, suppression d'une catégorie vide seulement,
  icônes proposées : `src/lib/category-icons.ts`.
- **Services** (entreprise, `structure: entreprise`) : même moteur que les
  activités, **dossier à part `src/content/services/`** (`OFFRE_DOSSIER`
  d'`offre.ts` ; chaque type ne lit que le sien ; collection Astro `activites`
  dans les deux cas), module (mêmes routes
  `/api/admin/activites*`, page du site d'id `activites`), autre vocabulaire et
  autres adresses : `src/lib/offre.ts` (`SERVICES`, `OFFRE`, `ficheHref()`,
  `categorieHref()` — **jamais `/activites/…` en dur**). `/services/<slug>`
  sans catégorie ; catégories facultatives = groupes de `/services`
  (`#<slug>`) ; champs `tarif` / `prix` / `unite` / `duree`
  (`src/lib/tarif.ts`) et `devis: false` ; bouton « Demander un devis »
  `lienDevis()` (`src/lib/lien-devis.ts` : plugin facturation
  `?service=<slug>`, sinon `/contact?sujet=…`). Pages `src/services/pages/`,
  routes ajoutées par `src/integrations/services.ts` **seulement si la page
  « Services » est active** (sinon `/services` libre pour une page de contenu,
  et `getAllActivities()` vide). Demande de devis : services du site, prix de
  la fiche (référence) ; sans service = table Grist `Services`.
  Textes visibles et valeurs par défaut : toujours une version entreprise
  (`SERVICES ? … : …`, `VOC` d'`offre.ts`, groupes `src/components/admin/groupes.ts`) ;
  jamais « adhérer », « bénévoles » ou « activités » sur un site d'entreprise.
- `src/lib/navigation.ts` — `getNavTree()` fusionne les pages du site actives et les
  pages `menu.show: true`, l'arborescence de dossiers produisant les menus
  déroulants (libellé de dropdown non cliquable, enfants seuls cliquables).
- `src/config/site.ts` — réglages du site (couleurs `colors` → `themeCss`
  injecté dans `<head>` par les deux layouts, remplace les `--color-*` de
  `@theme` ; jamais de couleur du thème en hexadécimal dans le code :
  `var(--color-primary)` ou classe Tailwind ; l'Espace Admin ne suit pas
  la charte : couleurs propres redéfinies sur `#espace-benevoles` et
  `.theme-admin` dans `global.css` ; **mode sombre** visiteur (`sombre:`
  de `reglages.yaml`, désactivé par défaut, réglé dans la charte
  graphique : palettes `src/lib/mode-sombre.ts`, couleurs de marque
  automatiques, logo `images/logo-sombre.*` ; `ModeSombre.astro` en tête
  + `ModeSombreBouton.astro` dans l'en-tête, `data-theme="dark"` sur
  `<html>`, échelle des gris recalculée dans `global.css`, admin toujours
  clair) : fonds publics en `bg-fond` / `bg-surface`, **jamais `bg-white`**
  ; détail [docs/theme.md](docs/theme.md#mode-sombre) ; bouton CTA « Adhérer », « Je
  participe », outils de partage, ouverture/fermeture des formulaires
  `site.forms`) : `DEFAULTS` du modèle **fusionnés** avec
  `src/content/reglages.yaml` (propre à l'asso, tout facultatif, clé inconnue
  = build en échec ; `?raw` + zod, lecture synchrone comme
  `association.ts`). Nouveau formulaire / outil = une entrée dans `DEFAULTS`
  (fonctionne sans toucher au YAML des assos). Les pages du site se règlent
  dans l'Espace Admin.
- `src/components/layout/Header.astro` — consomme `getNavTree()` ; markup
  inchangé, structure `{ label, href, children }`.

Le menu est calculé au `build` (`getNavTree()` est async). Tout le contenu est
**prérendu** : `npm run build` produit le site complet. Seules exceptions,
qui exigent Node : les pages réservées (`/espace-benevoles/*`), les routes
`/api/*` et les pages applicatives dynamiques (`/activites`, formulaires
Grist…).

### Formulaires

- `site.forms.<clé>` (`enabled`, `closedTitle`, `closedMessage`) décrit l'état
  de chaque formulaire.
- `src/components/forms/FormGate.astro` — `<FormGate form="<clé>">…</FormGate>`
  rend le formulaire si `enabled`, sinon un encart informatif ; slot nommé
  `fallback` pour un bouton d'alternative.
- `src/lib/forms.ts` — `isFormOpen(name)` / `getFormToggle(name)` pour la
  logique `.astro` (ex. masquer le bouton « Adhérer en ligne » dans
  `src/plugins/adhesion/pages/adherer.astro`).
- Câblé sur `src/plugins/adhesion/pages/formulaire.astro` (`adhesion`) et
  `src/pages/contact.astro` (`contact`). Nouveau formulaire : ajouter une clé
  dans `site.forms` puis l'entourer d'un `<FormGate>`.
- Formulaire de **contact** : `POST /api/contact` (`src/pages/api/contact.ts`)
  → e-mail à `association.email` (saisi à l'installation / module
  « Association ») par `envoyerEmail()`, `repondreA` = la personne ; piège
  `site`, 5 messages / 15 min / IP, compte e-mail non configuré = 503 avec
  l'adresse à utiliser. Script d'envoi en bas de `contact.astro`.
- **Jetons signés** `src/lib/jeton.ts` (`signerJeton(objet, valeur, durée)`,
  `lireJeton(objet, jeton, { unique })`, `consommerJeton()`, HMAC
  `AUTH_SECRET`) : une route publique autorise une action précise plus tard
  sans qu'on puisse la détourner (ex. extension RDV : envoyer le détail d'un
  RDV à l'adresse saisie, une fois). Type de réglage `email` dans
  `src/plugins/champs.ts` (plugins et extensions).

## Espace Admin (authentification à plat)

Connexion du bureau, des rédacteur·rice·s et des animateur·rice·s **sans
base de données**, façon Grav : un YAML par compte dans
`src/private/accounts/<login>.yaml` (`DATA_DIR`, volume Docker `./src/private`), cookie de
session signé HMAC (`AUTH_SECRET`), groupes `admin` / `animateur` /
`redacteur`, plus `superadmin` (`src/lib/auth/groups.ts`) : compte technique
créé à la première visite d'un site neuf — écran « Bienvenue » servi par
la porte de `scripts/maintenance.mjs` tant que `src/private/accounts/` est vide
(`scripts/bienvenue.mjs`, `POST /api/auth/premier-compte`, mot de passe
choisi, session ouverte, refusé dès qu'un compte existe) — ou par
`auth-user init` (mot de passe provisoire imposé —
`must_change_password`, modale non refermable, `/api/admin/*` bloqué sauf
`mot-de-passe`), tous les droits + seul à voir le **journal**, invisible et
intouchable depuis le module « Comptes ».

**Assistant d'installation** (site neuf : `installation.json` absent et
aucun compte hors super admin, ou installation inachevée) : ouvert au super
admin après le changement de mot de passe, sur une **page à part**
`/installation` (`src/pages/installation.astro`, mise en page
`src/layouts/InstallationLayout.astro` : fond gris, ni en-tête, ni pied, ni
barre d'admin ; monte `InstallationWizard.vue`, ou l'écran de fin « Votre
site est prêt » : se déconnecter / voir le site ; échec de construction =
message dans l'assistant) ; l'écran « Bienvenue » y mène, `AdminRoot` y
renvoie (`verifierInstallation`, `apresConnexion`, barre masquée d'ici là :
`barreVisible`) ; « Plus tard » = `sessionStorage` puis accueil, effacé par
l'écran « Bienvenue » à la création du premier compte ; reprise depuis le
module Site) — **type de structure** (association ou auto-entrepreneur :
`src/lib/structure.ts`, `structure:` de `reglages.yaml` → `site.structure` ;
plugins filtrés par `structures` du catalogue, `proposePour()`,
`resoudrePlugins(lus, structure)` ; vocabulaire de l'admin et des variables
de page ; entreprise = exemples de `src/modeles/entreprise/` appliqués
là où le fichier est encore celui de démonstration, exemples d'association
retirés), compte `admin`, identité (nom, coordonnées, logo), plugins tous
décochés (état écrit pour **tous** dans `reglages.yaml`, fichier `modele`
du catalogue copié s'il manque), réglages + `secrets` du catalogue,
exemples gardés ou retirés (ceux encore identiques à `src/modeles/association/`,
hors socle), puis reconstruction en maintenance. Logique
`src/lib/installation.ts`, route `/api/admin/installation` (super admin),
secrets dans `<DATA_DIR>/installation/secrets.env` (`scripts/installation.mjs` :
chargés par `start.mjs` et en dev par `src/integrations/installation.ts`,
le `.env` l'emporte ; `AUTH_SECRET` généré s'il manque).

**Pas de pages d'administration** : tout se superpose au site. Lien
« Espace Admin » du pied de page (`[data-auth-open]`) → modale de
connexion ; connecté·e → barre fixe en haut + **modules en panneau
latéral**. Toute nouvelle fonction d'admin = un module (registre
`src/components/admin/modules.ts`, composant dans `modules/`, routes JSON
sous `/api/admin/`).

Listes ordonnables (menu, activités et catégories, modules de l'accueil,
éléments d'un bloc) : glisser-déposer `vue-draggable-plus` (SortableJS ;
`<VueDraggable v-bind="sortableProps" :model-value @update:model-value>`,
réglages dans `src/components/admin/context.ts`, saisie par la poignée
`modules/pages/DragHandle.vue` seulement) **et** flèches
`modules/pages/OrderArrows.vue` (masquées ≥ `lg`, réapparaissent au focus
clavier) : les deux modifient le même brouillon d'ordre, enregistré à part.

Sous le texte Markdown des actualités, pages et activités : bloc « Insérer
un lien vers une page du site » (`src/components/admin/LinkPicker.vue`,
`v-model` = texte + `field` = zone de saisie ; liste `GET /api/admin/liens`
← `src/lib/site-links.ts`, lue dans les sources : pages du site actives +
pages applicatives `SERVICE_PAGES`, pages de contenu, catégories et fiches,
actualités ; brouillons / réservées / à paraître signalés par `note`).
Aussi sous les champs `markdown` (insertion) et `url` (`mode="url"` :
remplace l'adresse) des blocs et modules de l'accueil (`BlocFields.vue`) ;
liste partagée entre instances (cache module, 1 min).

En tête de ces formulaires (et de celui du module Comptes), `FormHeader.vue` : bouton de retour à la liste
(couleur accent) puis pastille ronde (icône modifier / créer) + titre suivant la saisie (vide :
titre enregistré ou « Nouvelle … »).
Formulaires d'actualité, de page et d'activité **en onglets** Informations /
Contenu / Image (`FormTabs.vue` + `form-tabs.ts` : `EDIT_TABS`,
`useFormTabs()` dont `onInvalid` en `@invalid.capture` ramène sur l'onglet
d'un champ requis vide ; aussi utilisé par la Charte graphique et la Facturation). `FormTabs` = **barre d'onglets réutilisable** de toute l'admin : une seule ligne, défilement sans ascenseur (`scrollbar-aucune`) et chevrons ‹ › quand elle déborde, onglet actif ramené dans la vue, `icon` facultative, `marks` (pastille) et `counts` (compteur). En
modification, `EditFileBar.vue` au-dessus, dans un **encadré gris** entre
le titre (`FormHeader`, sans encadré) et les onglets — slot par défaut en
tête, ex. adresse de l'actualité : télécharger le `.md` construit
depuis le formulaire / charger un `.md` modifié qui remplit le formulaire
(sans publier). **Principe : tout contenu se fait aussi par fichier `.md`**
(membres de l'association qui contribuent sans accès à l'admin) — toute
nouveauté d'un contenu doit pouvoir s'écrire dans son `.md`. Photos (blocs,
`cover:`) citées par leur nom de fichier et déposées **avec** le `.md`
(sélection multiple ou `.zip`, `src/components/admin/depot.ts` : `lireDepot`,
`trouverPhoto`, `photosDuDepot` ; lecture des blocs `blocs-fichier.ts` :
`lireBlocsFichier`, `transformerPhotos`) ; « Télécharger le fichier » =
`.zip` (`.md` + photos) dès qu'il y a des photos (`zip-contenu.ts`, photos
sources via `GET /api/admin/photos-contenu`, garde `redacteur`) ;
`src/components/admin/markdown-file.ts` +
`modules/actualites/news-markdown.ts`, `modules/activites/activity-markdown.ts`,
`modules/pages/page-markdown.ts` (`pageMarkdownFile`, `parsePageMarkdown`),
`modules/annonces/annonce-markdown.ts` (en-tête = champs d'une entrée d'`annonces.yaml` sans `id`, texte = message).
En tête de chaque fichier `.md` d'échange (modèles, téléchargement) :
`contenu: actualite | page | activite | annonce | membre` (`buildMarkdownFile(kind, …)`,
`src/components/admin/content-import.ts`, jamais écrit dans `src/content/`) ;
fichier d'un autre type refusé au chargement (`contentKindProblem`).
**Ajouter un contenu** = premier bouton du menu « Contenus »
(`AdminRoot.vue`) → modale `ContentImportModal.vue` (type lu, sinon choisi ;
modèles ; `.md` seul, avec ses photos ou en `.zip`) → `setPendingImport(kind,
depot)` puis ouverture du module, dont le formulaire de création se remplit
(`takePendingImport()` au montage, prop `initialFile` = `Depot` de
`PageForm` / `ActivityForm` / `AnnonceForm`).

- `src/components/admin/AdminLoader.astro` (dans les deux layouts) ne
  charge l'îlot Vue (`mount.ts` → `AdminRoot.vue`) que si le cookie
  indicateur `numerik_connecte` existe ou au clic : rien pour un visiteur.
- `src/middleware.ts` — `Astro.locals.user` ; `/api/auth/*` et
  `/api/admin/*` : requêtes du site seulement ; `/api/admin/*` exige une
  connexion ; `GUARDS` réserve des préfixes à des groupes
  (`/api/admin/comptes`, `/api/admin/sauvegardes`, `/api/admin/maintenance`, `/api/admin/version`, `/api/admin/association` et `/api/admin/charte` → `admin`, `/api/admin/actualites`,
  `/api/admin/publication`, `/api/admin/activites`, `/api/admin/annonces`, `/api/admin/pages`, `/api/admin/menus-deroulants`,
  `/api/admin/liens`, `/api/admin/pages-du-site`, `/api/admin/photos-contenu` et `/api/admin/ordre-menu` →
  `redacteur`, `/api/admin/facturation` → `admin`, `/api/admin/journal`, `/api/admin/plugins`, `/api/admin/extensions`, `/api/admin/installation` et `/api/admin/sauvegardes/restauration` → `superadmin` seul).
- **Journal des modifications** : `src/lib/journal.ts` (`logEvent()`,
  `<DATA_DIR>/journal/<AAAA>.jsonl`, ajout seul), appelé par chaque route
  d'admin et par `site-build.ts` (résultat des publications).
- **Badge « Mise à jour X.Y.Z »** (barre, bureau seul) : `GET
  /api/admin/version` → `src/lib/model-version.ts` (`package.json` construit
  vs dernière Release GitHub, cache mémoire 6 h, jamais bloquant). Fermer
  l'encadré de publication = `dismissStatus()` (définitif, pour tous, journalisé).
  Nouvelle action d'admin = un `logEvent()` + son libellé dans `JournalModule.vue`.
- **Enregistrer sans publier** (lot) : `PublishButtons.vue` (2 boutons
  d'envoi, `isDeferredSubmit(event)`), `ConfirmIconButton` `deferrable`
  (`confirm(deferred)`) → `?publier=non` (`SaveOptions` de `client.ts`) ;
  serveur : `publishBlocked(request)` ouvre le lot (copie de `src/content/`
  dans `<DATA_DIR>/publication/lot/`) avant écriture, `publishChange({ request, … })`
  l'y ajoute au lieu de reconstruire (`src/lib/publication-lot.ts`, route
  `/api/admin/publication/lot`). Toute reconstruction réussie referme le lot
  (`clearLot()` dans `site-build.ts` ; redémarrage : empreinte comparée dans
  `readLot()`). Client : `lot.ts` (store, badge `isPendingHref`), bouton
  « À publier (N) » de `AdminRoot`, encadré de `PublishStatus`,
  `usePublication().afterSave(label, result)`. Nouvelle route qui modifie le
  contenu = `publishBlocked(request)` + `publishChange`.
- **Fin de publication** (`usePublication`, option `module`) : publication
  suivie réussie → compte à rebours 3 s dans `PublishStatus` (« Ne pas
  actualiser ») puis rechargement de la page, module rouvert
  (`reopenAfterReload` → `takeModuleToReopen` dans `AdminRoot`) ; page en
  404 (supprimée, déplacée) → `status.href` ou l'accueil.
- Modules : Pages réservées (masqué pour qui a « Pages » : `replacedBy`), **Pages**, **Activités**, **Actualités**, **Annonces**, **Association** (bureau), **Charte graphique** (bureau, onglets), **Sauvegardes** (bureau ; restauration super admin : `SauvegardesModule.vue`, `scripts/sauvegarde.mjs`, routes `/api/admin/sauvegardes*`, docs/sauvegarde.md), **Site** (bureau, onglets Maintenance / E-mails / Adresse / Confidentialité : mode maintenance + **compte e-mail** du site : SMTP saisi dans `SiteModule.vue` via `ConnexionPlugin.vue` prop `api` = `emailApi`, écrit dans `<DATA_DIR>/connexions/email.yaml` (mot de passe masqué), vérifié par `nodemailer`, e-mail de test ; `src/lib/email.ts` : `envoyerEmail({ a, sujet, texte, titre?, bouton?, raison?, html?, repondreA? })` pour tout envoi du site (mis en forme par `src/lib/email-modele.ts` : HTML aux couleurs de la charte, logo `images/logo.*` en PNG joint `cid:` (sinon le nom) + version texte, pied de page de la structure, EHLO = domaine du site, `Auto-Submitted` ; expéditeur d'un autre domaine que le compte signalé), `CHAMPS_EMAIL` ; route `/api/admin/email` garde `admin`, journal `email.connexion` / `email.test`), Comptes, Journal et **Plugins** (`exclusive`,
  `superadmin` seul ; Plugins : `PluginsModule.vue`, `src/lib/plugin-writer.ts`
  écrit `plugins.<id>` de `reglages.yaml` en place puis publie, activation
  refusée si un fichier `requis` du catalogue manque, `env` absentes
  signalées ; liste = **interrupteur d'activation** par plugin (enregistré
  et publié aussitôt, `basculer()` : `update(id, actif, {})`, confirmation
  si des `dependants`) → page de configuration (roue dentée), **un seul
  formulaire**, sans case d'activation : réglages `reglages.champs` du
  catalogue (types et formats `src/plugins/champs.ts`, écrits dans le
  fichier du plugin, vide = clé retirée → `.env` ou défaut, repli affiché en
  gris) ; `savePlugin(id, actif, valeurs)` ; champ `type: 'adresse'` refusé
  si pris (`adresseOccupee()` de `page-writer.ts`, qui refuse aussi une page
  à l'adresse d'un plugin ou d'une extension actifs : `src/lib/plugin-adresses.ts`) ;
  clé d'API toujours dans le `.env` (`env[].repli` du catalogue, la page dit
  laquelle est utilisée) ; route `/api/admin/plugins`) ; **Extensions**
  (`exclusive`, `superadmin` seul, même composant `genre="extension"` : voir
  « Extensions » plus bas) ; Mon compte (module Comptes ouvert sur sa
  propre fiche : `AccountsModule.vue` prop `self`, via `props` du registre ;
  nom + email seuls, `GET`/`PUT /api/admin/mon-compte`, `readProfileFields()`,
  plus le changement de mot de passe : `PasswordModule.vue` intégré, aussi
  modale du mot de passe provisoire) est rangé (`placement: 'user'`) avec Déconnexion dans le menu déroulant
  du nom, en fin de barre (pleine largeur, badge serveur juste avant).
  Pages, Activités, Actualités et Annonces (dans cet ordre, celui du registre) sont regroupées sous **Contenus ▾** (`menu: 'contenu'`,
  `ADMIN_MENUS` / `barEntries()` dans `modules.ts`, sous-liens côte à côte ;
  un seul module visible du menu = bouton direct) ; de même Association, Charte graphique, Comptes, Sauvegardes, Site et Mise à jour sous **Paramètres ▾**
  (`menu: 'parametres'`).

### HTML des actualités

Le HTML est **autorisé** dans les actualités (souhait explicite : ne jamais le
bloquer). Il est **nettoyé à l'affichage** par la page d'article
(`renderNews()` → `sanitizeNewsHtml()`, `src/lib/sanitize-news.ts`, sur
`entry.rendered.html`) : balisage, classes, styles, tableaux gardés ; `<script>`,
`<style>`, `on…=`, `javascript:`, svg/math et iframes hors `IFRAME_HOSTS`
(YouTube, Vimeo, PeerTube, OpenStreetMap) retirés. Le moteur Markdown du site
(Satteri, défaut d'Astro 7) n'est PAS modifié. Même nettoyage pour les
pages `.md` (`pageParts()`, publiables depuis le module « Pages ») et le
texte de leurs blocs, et pour les fiches d'activité (`renderActivity()`,
modifiables depuis le module « Activités »).

### Publication (module Actualités)

Le module écrit dans les **sources** (`src/content/news/<date-slug>/`,
`src/lib/news-writer.ts` : validation identique au schéma, liens Markdown
dangereux et images locales refusés, photo nettoyée par sharp) puis `src/lib/site-build.ts`
relance `npm run build` sur le serveur dans `.releases/<horodatage>`
(`ASTRO_OUT_DIR` → `outDir`), fait pointer `dist` dessus, lance
`PUBLISH_HOOK` éventuel et **sort avec le code 75** : le superviseur
`scripts/start.mjs` (= `npm start`, aussi `CMD` Docker) relance
`scripts/serveur.mjs` — aucun PM2 ni outil à installer. Build en échec = contenu retiré, site
intact. Modification (`PUT /api/admin/actualites/<slug>`, formulaire dans le
module) : même dossier donc URL inchangée, sauvegarde restaurée si échec
(`updateNews`). Suppression (`DELETE …/<slug>`) : dossier mis de
côté (`setAsideNews`), effacé après reconstruction réussie (`onSuccess`),
remis en place sinon (`onFailure`). Prérequis : sources + `node_modules` complet + gestionnaire de
process. Docker : l'image embarque tout le projet, `./src/content` monté
depuis le VPS. Détail : [docs/publication.md](docs/publication.md).
- Page de contenu réservée : rangée dans `src/content/pages/espace-benevoles/`
  (défaut : toute personne connectée ; `access: <groupe> | [groupes]` pour
  restreindre — `parseAccess`/`canAccess`, `src/lib/auth/access.ts`) ;
  jamais dans le menu ni dans `dist/client`, 401 + bouton « Se connecter »
  sans session, 403 si mauvais groupe ; groupe inconnu ou `access:` hors de
  ce dossier = build en échec.
- Premier admin : `npm run auth:user -- add <login> "<Nom>" admin` en local ;
  sur le VPS `./auth-user.sh add …` (exécute `dist/cli/auth-user.mjs`,
  compilé par `build:cli`, dans le conteneur avec `DOCKER_CONFIG`).
- `astro.config.mjs` `security.allowedDomains` : indispensable derrière le
  proxy HTTPS ; tiré de `SITE_URL`, comme `site`.

Détail : [docs/auth.md](docs/auth.md) ; guide déploiement + utilisation
(à tenir à jour avec chaque nouveau module) :
[docs/guide-espace-benevoles.md](docs/guide-espace-benevoles.md).

### Contenu = collections Astro

Tout le contenu éditorial vit dans `src/content/` et `npm run build` produit
le site complet (déposable tel quel pour la partie contenu). Les collections
sont déclarées dans `src/content.config.ts` (Content Layer, loader `glob`,
schéma `zod` via `astro/zod`) — suivre la doc Astro
(https://docs.astro.build/en/guides/content-collections/). **Ne pas stocker de
contenu hors de `src/content/`.** `src/content/` n'est **pas suivi par git**
(sauf `README.md`) : chaque site a le sien. Nouveau site / clone / CI :
contenu de démonstration `src/modeles/association/` (même arborescence, neutre)
copié par `scripts/contenu-initial.mjs` si `src/content/association.yaml`
manque (`postinstall`, `npm run contenu:init`, `scripts/start.mjs` ; jamais
d'écrasement). Nouveau fichier de contenu exigé par le code (import direct,
lien en dur) = l'ajouter aussi dans `src/modeles/association/`.

Cache de lecture des contenus (`data-store.json`) vidé au lancement quand
le code des schémas change (`src/integrations/relecture-contenus.ts`,
empreinte de `content.config.ts`, `src/lib/`, `src/plugins/`, `src/config/`,
extensions) : sans cela, un champ ajouté à un bloc restait ignoré dans les
contenus déjà lus. En dev : redémarrer après avoir modifié un schéma.

- `news` — `src/content/news/<AAAA-MM-JJ-slug>/index.md`, id = nom du
  dossier, `cover: ./cover.jpg` validé par `image()`. `src/lib/news.ts` :
  `getAllNews()` (async, `getCollection`), `renderNews()` (`render()`).
  Pages prérendues. Détail : [docs/actualites.md](docs/actualites.md).
- `pages` + `pageGroups` — `src/content/pages/<chemin>/index.{md,mdx}`
  (id = chemin = URL) et `_group.md` ; `cover:` via `image()`, `access:`
  validé par `parseAccess`. `src/lib/content-pages.ts`. Détail :
  [docs/pages.md](docs/pages.md).
- `activites` — `src/content/activites/<slug>/index.md`, `category` limitée
  aux slugs de `_categories.yaml` (`src/lib/categories.ts`), `cover:` via `image()`.
  `src/lib/activites.ts` : `getAllActivities()`, `getActivitiesByCategory()`,
  `renderActivity()` (async). Détail : [docs/activites.md](docs/activites.md).
- `association.yaml` (pas une collection) — nom, coordonnées, mentions
  légales de l'association, fichier propre à chaque déploiement qu'une mise
  à jour du modèle ne remplace pas. Importé en `?raw` et validé (zod) par
  `src/lib/association.ts`, lecture **synchrone** voulue (`association` est
  utilisé partout, jusque dans `content.config.ts` et l'îlot Vue) ; champ
  invalide = build en échec avec le chemin du champ. Modifiable par le
  bureau depuis le module **« Association »**, onglet « Généralités »
  (`AssociationModule.vue` → `association/GeneralForm.vue`,
  `src/lib/association-writer.ts` : valeurs changées en place via `yaml`
  Document — commentaires gardés —, fichier revalidé par
  `parseAssociation()`, restauré si le build échoue ; route
  `/api/admin/association`). Réseaux sociaux reconnus : `SOCIAL_NETWORKS`
  (`association.ts`, partagé avec `Footer.astro`). Module à part
  **« Charte graphique »** (menu Paramètres, `CharteModule.vue` →
  `association/BrandForm.vue` en onglets Couleurs / En-tête (logo, bouton
  `cta:` texte + lien + affiché, `DEFAULT_CTA`, lien vers un plugin inactif
  signalé via `pagesIndisponibles()` de `liens-plugins.ts`, bande) /
  Pied de page (`pied:` de `reglages.yaml`, `src/lib/pied.ts` : fond et
  texte propres, indépendants de la couleur secondaire — absent = elle,
  écrit au premier enregistrement —, mode sombre à part, défaut = surfaces
  et texte de la palette ; `bg-pied` / `text-pied-texte`) /
  Polices / Mode sombre / Icône, aperçu au-dessus (version sombre en tête de l'onglet Mode sombre), sections en encadrés repliables `src/components/admin/Encadre.vue` (repliés par défaut, rouverts sur un champ refusé ; slot `actions` = interrupteur de l'en-tête), une seule
  publication ; `src/lib/brand-writer.ts`, route `/api/admin/charte` :
  `{ source, status, availability }`) : `colors:` de `reglages.yaml` (en place,
  revalidé par `parseReglages()`), `logo.*` et `favicon.*` d'`images/`
  (raster passé par sharp, SVG à contenu actif refusé, SVG d'icône →
  `favicon.png` en plus), aperçu en direct et contraste du texte blanc
  (`association/contrast.ts`). **Polices** (onglet Polices,
  `association/FontsField.vue`, aperçu `font-preview.ts` via `FontFace`) :
  `polices:` de `reglages.yaml` (`titres` / `texte` = police proposée ou
  déposée, `deposees` = fichiers de `src/content/polices/` par graisse ou
  `variable`) ; catalogue `src/lib/font-catalogue.ts` (`FONT_CATALOGUE`,
  `@fontsource-variable/*`, jamais Google Fonts ; défaut Montserrat + Open
  Sans), CSS des seules polices choisies produit au build par
  `src/lib/fonts.ts` (`fontsCss`, `fontPreloads`, injectés par les deux
  layouts ; `@theme` de `global.css` = repli `system-ui`). Fichier déposé
  reconnu à sa signature (WOFF2/WOFF/TTF/OTF, 2 Mo), police retirée
  seulement si inutilisée. Détail : [docs/theme.md](docs/theme.md#polices).
- `partenaires.yaml` (pas une collection, même principe qu'`association.yaml`)
  — `src/lib/partenaires.ts` : `partenaires` (cartes `PartenairesSection`,
  absente si liste vide), `relaisAdhesion` (`relais: true` : cités sur
  `/adherer` et, en prop, dans le récap de `AdhesionForm.vue` — jamais le
  YAML côté visiteur), `avantage` (`**gras**`, `avantageHtml()`).
- `images/` (pas une collection) — logo (obligatoire), photo d'accueil,
  favicon(s) de l'asso, retrouvés par `import.meta.glob` (extension libre)
  dans `src/lib/site-images.ts` (`logo`, `logoWidth()`, `accueilImage`,
  `favicons`) ; `/favicon.ico` servi par `src/pages/favicon.ico.ts`.
  `public/` est vide : n'y rien mettre de propre à une asso.
- `annonces` — `src/content/annonces.yaml` (loader `file()`, liste avec
  `id`) ; `position` ajoutée par le parser du loader pour garder l'ordre du
  fichier. `src/lib/annonces.ts` : `getAnnonces()` (async). Règles
  partagées build / admin : `src/lib/annonce-schema.ts` (zod) et
  `src/lib/annonce-options.ts` (couleurs, icônes, longueurs, sans zod, pour
  l'îlot). **Module « Annonces »** (`redacteur`, menu Contenus) :
  `AnnoncesModule.vue` + `modules/annonces/AnnonceForm.vue` (aperçu de la
  bannière), `src/lib/annonce-writer.ts` (YAML modifié en place, textes entre
  guillemets doubles, liste revalidée, `id` déduit du titre et fixé à la
  création, fichier d'origine réécrit si le build échoue), routes
  `/api/admin/annonces*` (`ordre` = ordre de défilement). Détail :
  [docs/annonces.md](docs/annonces.md).

## Référencement (SEO)

`src/components/layout/SeoHead.astro` (dans les deux layouts) : canonique
sans « / » final (`trailingSlash: 'never'`, `cleanPath()`), Open Graph +
`twitter:card` (image de la page, sinon photo d'accueil, sinon logo), lien
RSS, JSON-LD (`src/lib/seo.ts` : `Organization` + `WebSite` sur l'accueil,
`BreadcrumbList`, `NewsArticle` via la prop `jsonLd`). `src/pages/robots.txt.ts`,
`src/pages/sitemap.xml.ts` (pages publiques seulement ; nouvelle page de
service = l'y ajouter). Détail : [docs/referencement.md](docs/referencement.md).

**E-mails et téléphones masqués aux robots** : `src/lib/coordonnees-masquees.ts`
(`masquerCoordonnees`), appliqué par `src/middleware.ts` à toute réponse HTML
(pages prérendues : au build). `<body>` (hors script, style, textarea,
template) : `href="mailto:…"` / `"tel:…"` → `data-masque` (à l'envers en
base64), adresse ou numéro français du texte → `<span data-masque>` avec
une forme lisible sans JavaScript (`[arobase]`, `[point]`), adresse d'un
`title` / `aria-label` / `alt` → forme lisible ; script en ligne en fin de
page qui remet tout. `<head>` (titre, descriptions, JSON-LD) et flux RSS :
e-mails → forme lisible (`sansCourriels()`) ; le téléphone de la structure
reste dans le JSON-LD (référencement local). Réglage `confidentialite:
{ masquer: true, clic: false }` de `reglages.yaml` (`clic` = « Afficher
l'e-mail » / « le numéro » au clic), module « Site », onglet Confidentialité
(`site/Confidentialite.vue`, `src/lib/confidentialite-writer.ts`, route
`/api/admin/confidentialite`, garde `admin`, publication ou lot, journal
`site.confidentialite`). Rien à faire dans les composants : écrire la
coordonnée normalement ; jamais de coordonnée dans les props d'un îlot
(non masquées).

**Données des adhérent·e·s** (routes publiques `/api/adhesion/*`) :
requêtes du site seulement (`vientDuSite()`, middleware ; sauf `bulletin`),
nombre d'appels limité par visiteur (`limiter()` de `src/lib/limite.ts` :
`membres`, `membre` en renouvellement, `cotisation`, `co-membre` ; adresse
IP = `adresseVisiteur()`, dernière adresse publique de `X-Forwarded-For`,
complété par `scripts/serveur.mjs`). Recherche par nom
(`src/lib/grist-asso/recherche.ts`) : 3 lettres, début des mots, commune
pour les homonymes seulement, jamais d'année de naissance. Nouvelle route
publique qui renvoie des noms = `limiter()`.

## Composants réutilisables

### Champs de formulaire

`src/styles/forms.css` (importé par `global.css`, couche `components`) :
`champ` (input, select, textarea ; hauteur `h-8` fixe, texte centré,
`--champ-hauteur` ; textarea libre), `champ-erreur`, `champ-groupe` (préfixe + champ), `champ-couleur`
(nuancier carré, sans rembourrage du navigateur),
`champ-libelle`, `champ-aide`, `champ-erreur-texte` (sous un champ),
`message-erreur` (groupe, étape), encarts `alerte-erreur` / `alerte-succes` /
`alerte-attention`, boutons `bouton` + `bouton-primaire` / `-accent` /
`-contour` / `-accent-contour` / `-neutre` / `-danger` / `-danger-contour`
(hauteur des champs, `bouton-mini`, `bouton-grand` ; aussi dans
`src/components/ui/Button.astro` : lien = `grand` par défaut). **Jamais de
chaîne de classes de champ ou de bouton recopiée** : `class="champ"`, ou `inputClass` /
`compactInputClass` de `src/components/admin/context.ts` dans l'espace
bénévoles. Formulaires de l'admin : texte `text-sm` hérité (règle `base` de
`forms.css`), zones de texte `rows="6"` partout (sauf ligne de facture).
Détail : [docs/snippets.md](docs/snippets.md#champs-de-formulaire).

### Agenda hebdomadaire

Affiche le planning des séances de la semaine, jour par jour, avec code
couleur par famille d'activité.

- `src/lib/agenda.ts` — types et données de repli. `AgendaSession` (jour,
  horaires, intitulé, `animators` et `location` facultatifs, `kind`, `note`
  facultative). `AGENDA_KIND_META` associe à chaque `kind` (`parcours`,
  `fablab`, `espace-jeune`, `bidouille-repair`, `ateliers`, plus ceux des
  extensions : `agenda` de leur `definitions.ts`, ex. `rdv`) un
  libellé, une icône Font Awesome et des classes / hex de couleur ; ajouter
  un `kind` = ajouter une entrée ici (`legend` d'une séance remplace le
  libellé de la légende). Séances des extensions (ex. permanences de prise
  de RDV, `permanences:` de `src/content/rdv.yaml`) : `agenda()` de leur
  `site.ts`, `seancesExtensions()` de `src/lib/extensions-site.ts` — dispositif
  géré à part de la programmation de l'association, jamais dans Grist. `groupByDay()`
  regroupe et trie les séances selon `AGENDA_DAYS`. Plus de planning figé
  (`weeklyAgenda` supprimé le 2026-10-09) : Grist injoignable = permanences
  seules + avertissement (`notice`).
- **Source du planning affiché sur `/activites`** : la table Grist
  `Activite` elle-même (chaque ligne est déjà un créneau précis : jour,
  horaires, lieu, encadrant·e·s), lue à chaque requête par
  `fetchPlanningAgenda()` (`src/plugins/activites/lib/planning.ts`) et recombinée
  avec `conseillerNumerique`. Seules les lignes `Publiee = true` de la
  saison en cours, avec une `Categorie_agenda` renseignée, et qui ont lieu
  dans la semaine en cours (`Ouverture` = date de 1re séance, puis
  `Nombre_de_seances` semaines ; sans `Ouverture` = chaque semaine) sont
  affichées.
  **Modifier le planning = éditer les lignes `Activite` dans Grist**, pas
  le code. Détail des colonnes et du mapping : [docs/api.md](docs/api.md).
- `src/components/sections/WeeklyAgenda.astro` — le composant.
  props : `sessions` (**obligatoire** — `/activites` passe permanences +
  créneaux venus de Grist), `notice` (avertissement au-dessus de la grille),
  `showHeading`, `title`,
  `description`, `showLegend`, `startHour` / `endHour` (bornes de l'axe
  horaire, défaut 9 → 20), `alwaysShowDays` (jours affichés même vides,
  défaut lundi → samedi), `class` (utilitaires ajoutés au `<section>`).
  Rendu en grille agenda : axe des heures à gauche, une colonne par jour,
  blocs positionnés par `grid-row` calculé depuis les horaires (lignes de
  30 min) ; scroll horizontal sous ~44rem. Les horaires doivent tomber sur
  des multiples de 30 min et tenir dans `[startHour, endHour]`.
  Les créneaux qui se chevauchent un même jour sont décalés en cascade
  (droite + bas, `overlapLanes()`), le survol ramène le bloc au premier plan.
- Consommé par `src/pages/activites.astro` (`prerender = false`, pour lire
  Grist à chaque requête). Réutilisable ailleurs :
  `import WeeklyAgenda from '../components/sections/WeeklyAgenda.astro'` puis
  `<WeeklyAgenda sessions={…} showHeading={false} />`.

### Outils de partage (actualités et pages)

`src/components/article/ShareTools.astro` — encart à bordure complète et
coins arrondis (`rounded-2xl border`), sans titre : icône « partage »
(couleur du texte, `text-gray-700`) à gauche, puis à droite une icône de marque par outil,
sans fond (libellé en `aria-label`/`title`). Placé dans la colonne de droite (slot
`sidebar`) de `src/pages/actualites/[slug].astro` (sous le temps de
lecture) et de `src/pages/[...slug].astro` (au-dessus du sommaire) ; la
colonne étant masquée sous `lg`, une seconde instance `lg:hidden` est
rendue sous le contenu. La colonne de droite est donc toujours présente
sur ces pages. `<ShareTools title={…} />`, prop `url` facultative (défaut =
URL publique de la page). Outils : « Copier le lien » (`site.share.copy`, bouton + script du composant :
contournement de `sharer.php` qui tourne sans fin quand on publie au nom d'une
Page Facebook) et partage Facebook (simple lien `sharer.php`,
aucun SDK ni cookie, ouvert dans un onglet normal — jamais en popup, qui bloquait la publication sur certaines Pages). Activation par outil dans
`site.share` (`src/config/site.ts`) ; nouvel outil = une entrée dans
`tools` du composant + une clé dans `site.share`. L'aperçu Facebook vient
des balises Open Graph ajoutées dans `ArticleLayout.astro` (props `image`
→ `og:image` recadrée 1,91:1, 1200×630 au plus, dimensions réelles déclarées, via `getImage` ; `ogType`) — elles s'appuient sur
`site` d'`astro.config.mjs` pour les URL absolues. L'icône « partage » est
un SVG inline au trait fin (Font Awesome gratuit ne l'a qu'en plein), les
icônes font 24 px et sont centrées verticalement. Détail :
[docs/partage.md](docs/partage.md).

### Inscription en ligne à une activité

Outil `inscription` du plugin `activites` (voir ci-dessous). Page `/inscription`, îlot Vue `src/plugins/activites/formulaire/InscriptionForm.vue`
(`client:load`), gardé par `<FormGate form="inscription">`. 3 étapes :
profil (adhérent·e retrouvé·e par nom + prénom via
`/api/adhesion/membre` `mode:'renouvellement'`, ou extérieur·e → fiche
`Membres` minimale rôle `Contact` via `/api/inscription/participant-exterieur`)
→ activité (`/api/inscription/offre` : saison en cours, type
`Séances`/`Ateliers`/`Atelier CN` — `TYPES_ACTIVITE_INSCRIPTION` ; les
activités de la fiche d'origine si l'une est publiée, sinon tous les
publiés ; si `Activite.Tarif_non_adherent` renseigné : total adhérent·e =
adhésion « Individuelle » de la saison + `Tarif` (détaillé, adhésion comptée
si `Adhesion_requise`) et total non-adhérent·e = `Tarif_non_adherent`, mis
en avant selon `Adhesion_en_cours`) → récap (`/api/adhesion/inscription`,
montant dû = `Tarif_non_adherent` sans adhésion en cours, sinon `Tarif` ;
`Liste d'attente` si complet, règlement sur place). Activités visées **toutes non publiées**
→ « Me préinscrire » (`/api/inscription/preinscription`, ligne ajoutée à
`Membres.Commentaires`, pas d'`Inscription`). Bouton « S'inscrire » dans la
sidebar de `src/pages/activites/[category]/[slug].astro` →
`activity.inscriptionHref` (`src/lib/activites.ts`, depuis le frontmatter
`activiteGrist` = nom(s) Grist, `*` final = préfixe, et/ou `typeGrist` ;
défaut `title`) ; masqué par `inscription: false` dans le frontmatter de la
fiche ou si `site.forms.inscription` est fermé. Inscrit la fiche trouvée
(`ficheId` de `/api/adhesion/membre`), pas `membreId` qui désigne le·la
responsable du foyer pour un membre rattaché. Détail : [docs/inscription.md](docs/inscription.md).

### Présence (« Je participe »)

Plugin `presence` (voir ci-dessous). Page `/je-participe` (lien de menu, `src/config/site.ts`), îlot Vue
`src/plugins/presence/formulaire/PresenceForm.vue`. Sans système de connexion :
un membre se retrouve par recherche de nom (réutilise la route publique
`/api/adhesion/membres`), mémorisé ensuite en `localStorage` sur
l'appareil. La page détecte la (les) séance(s) en cours parmi les lignes
`Activite` publiées (`fetchSeancesCourantes()`,
`src/plugins/presence/lib/presence.ts`) et propose un bouton « Je participe » /
« Je ne pourrai pas venir » par séance candidate — écrit dans la table
Grist `Presence` (une ligne par séance, `Presents` / `Absents` en
RefList:Membres). Détail : [docs/api.md](docs/api.md).

### Plugins (volets activables)

Outils **communs** livrés avec le CMS, proposés selon le type de structure ;
un développement propre à une structure = une **extension** (section
« Extensions » plus bas), jamais un plugin.

`src/plugins/` — un dossier par plugin, `src/plugins/<id>/` (sous-dossiers
`pages/`, `api/`, `formulaire/`, `sections/`, `admin/`, `lib/`, `images/`
selon les besoins ; `plugin.ts` = manifeste, `index.ts` = ce que le reste
du site en utilise). Catalogue `src/plugins/catalogue.ts` (`PLUGINS`, sans
dépendance), réglage `plugins: { <id>: true }` de `reglages.yaml`
(`site.plugins`, **inactif par défaut** sauf `actifParDefaut: true` du
catalogue — `adhesion`, `activites`, `presence` —, pour les sites existants : le
`reglages.yaml` de démonstration les met à `false`, un site neuf démarre
sans aucun plugin ; `requiert: ['<id>']` = inactif si
le plugin requis l'est, et seul dossier d'un autre plugin importable ;
`resoudrePlugins()` du catalogue, lu par `site.ts` et
`src/integrations/plugins.ts` ; module « Plugins » : activation refusée si
un requis est inactif, `requisInactifs` / `dependants` de
`plugin-writer.ts` ; changer = reconstruire). **Outils** d'un plugin
(`outils` du catalogue, `OutilPlugin`) : allumés / éteints un à un, plugin
actif, par les interrupteurs de sa page de configuration
(`src/components/admin/Interrupteur.vue`, `savePlugin(id, actif, valeurs,
outils)`) ; `outils: { <plugin>: { <outil>: false } }` de `reglages.yaml`,
absent = allumé (`resoudreOutils()`, `site.outils`) ; route d'un outil =
`outil` dans le manifeste, non construite s'il est éteint ;
`outilActif(plugin, outil)` (`src/plugins/index.ts`) ailleurs. Ancien
plugin devenu outil : `PLUGINS_DEVENUS_OUTILS` (`plugins.inscription`
reconnu, réécrit sous `outils:` au premier enregistrement) ; plugin issu
d'un autre : `heriteDe` (sans valeur écrite, prend celle de l'autre ;
écrite au premier enregistrement d'un plugin),
`pluginActif(id)` / `disponible(def)` (`src/plugins/index.ts`, aussi dans
le navigateur). Routes d'un plugin **jamais dans `src/pages/`** : ajoutées
par `src/integrations/plugins.ts` (`injectRoute`, d'après
`PLUGIN_MANIFESTS` de `src/plugins/manifests.ts`) pour les seuls plugins
actifs (inactif = 404, rien construit ; `reglages.yaml` surveillé en dev).
Variables d'environnement d'un plugin : `env` de son manifeste, toujours
déclarées dans `astro.config.mjs`. Modules d'accueil / blocs d'un plugin :
`sections/definitions.ts` étalés dans `HOME_MODULES` / `BLOC_TYPES` avec
`plugin: '<id>'`, filtrés par `disponible()` (éditeurs, `index.astro`,
`DEFAULT_HOME`, `BlocView`). Mise à jour d'un site existant vers une
version qui introduit un plugin : ajouter `plugins: <id>: true` à son
`reglages.yaml` **avant** (inutile pour un plugin `actifParDefaut`). Outils
partagés par les plugins, hors de leurs dossiers : `src/lib/http.ts`
(`json`, `normalize`, type `Errors`), `src/lib/grist-error.ts`
(`GristError`), `src/lib/gotenberg.ts` (`htmlToPdf`) — un plugin n'importe
jamais le dossier d'un autre. Détail : [src/plugins/README.md](src/plugins/README.md).

### Adhésion, Activités, Présence (plugins `adhesion`, `activites`, `presence`)

Trois plugins **indépendants**, actifs par défaut (associations), qui lisent
le **document Grist de l'association** (`GRIST_DOC_ID`, tables `Membres`,
`Adhesions`, `Activite`, `Inscription`, `Presence`… : `ENV_GRIST_ASSO`).
Jusqu'à la 0.5.22, un seul plugin `adhesion` (+ `inscription`) : `heriteDe:
'adhesion'` pour `activites` et `presence`, `PLUGINS_DEVENUS_OUTILS` pour
`plugins.inscription`.

- **Code commun** `src/lib/grist-asso/` : client Grist et colonnes
  (`grist.ts`, seul endroit à modifier si le schéma change), `types.ts`,
  `choices.ts`, `membre-fields.ts`, `activite-option.ts`, `format.ts`,
  client navigateur `client.ts` (`get`, `post`, `membresApi`), routes
  communes `api/{membre,membres,inscription}.ts` (adresses historiques
  `/api/adhesion/*`), `manifeste.ts` (`routesGristAsso(...)`,
  `ENV_GRIST_ASSO`) : chaque manifeste déclare les routes communes dont il se
  sert, `src/integrations/plugins.ts` ne les ajoute qu'une fois.
- **`adhesion`** (`src/plugins/adhesion/`, [README](src/plugins/adhesion/README.md)) :
  `/adherer`, `/adherer/formulaire`, bulletin PDF (`BULLETIN_SECRET`),
  routes `/api/adhesion/*` du formulaire (liste `API` de `plugin.ts`), îlot
  `formulaire/adhesion/` ; `index.ts` : `ADHESION_HREF`, `FORMULAIRE_HREF`.
- **`activites`** (`src/plugins/activites/`, [README](src/plugins/activites/README.md)) :
  outils `planning` (calendrier Grist de `/activites`, `lib/planning.ts` ;
  éteint = calendrier masqué sauf séances d'extension) et `inscription`
  (`/inscription`, `/api/inscription/{offre,preinscription,participant-exterieur}`,
  îlot `formulaire/InscriptionForm.vue` + `client.ts` : `inscriptionApi`,
  `membresApi`) ; `index.ts` : `planningActivites()`, `planningAffiche()`,
  `inscriptionEnLigne()` (bouton « S'inscrire »), `INSCRIPTION_HREF` ;
  `outilActif('activites', 'inscription')` pour les réglages d'inscription
  du module « Activités ».
- **`presence`** (`src/plugins/presence/`, [README](src/plugins/presence/README.md)) :
  `/je-participe`, `/api/presence/{seances,inscrire}`, `lib/presence.ts`,
  îlot `formulaire/PresenceForm.vue` ; `index.ts` : `PRESENCE_HREF`.
- Liens vers leurs pages (bouton CTA et « Je participe » du `Header`,
  boutons `Hero` / `CtaSection`) : `lienPluginIndisponible(href)` de
  `src/lib/liens-plugins.ts` (masqués si plugin inactif ou outil éteint) ;
  plan du site et `SERVICE_PAGES` : `pluginActif` / `outilActif`.

### Présentation des membres (plugin `membres`)

`src/plugins/membres/` ([README](src/plugins/membres/README.md)),
`structures: ['association']`, inactif par défaut. Fiches
`src/content/membres/<slug>/index.md` (collection `membres`, champs
`lib/schema.ts` ; vide si plugin inactif), groupes facultatifs
`_groupes.yaml`, adresse de la page dans `src/content/membres.yaml` (défaut
`/membres`, fiches `<adresse>/<slug>`). Page du site `membres` de
`SITE_PAGES` (champ `plugin` : absente si inactif ; textes, menu, activation
dans « Pages »), section `membres` du catalogue commun (`sections/`). Page et
sections ont chacune leurs réglages (`lib/affichage.ts`) : `affichage` (4, 8,
`tous`, `groupes`) et, pour `groupes` seulement (`si` / `siVaut` des champs),
`titres-groupes` (une ligne `<slug>: Titre`, `admin/TitresGroupes.vue`, vide =
nom du groupe) et `intitule-groupe`. Carte `composants/MembreCard.astro` : `cover`, sinon `logo`,
sinon initiales. Module « Membres » (`redacteur`, menu Contenus) :
`admin/MembresModule.vue` + `MembreForm.vue`, routes `/api/admin/membres*`,
`lib/writer.ts`, contenu `.md` de type `membre` (`cover:` + `logo:`).
Création : choix facultatif parmi les adhérent·e·s à jour (`lib/adherents.ts`,
Grist : `Adhesions.Regle` + saison de la cotisation, pas
`Adhesion_en_cours`), numéro de ligne gardé dans `adherent:`.

### Serveur et documents Grist

[docs/grist.md](docs/grist.md). Module « Site », onglet **Grist**
(`site/Grist.vue`, route `/api/admin/grist`, garde `admin`, journal `grist`,
`src/lib/grist-documents.ts`) : serveur + clé vérifiés puis gardés dans
`<DATA_DIR>/installation/secrets.env` (le `.env` l'emporte), document créé par
l'API dans un espace, rattaché, vérifié, complété (**ajoute, ne modifie ni ne
supprime jamais** ; créer = vide, rattaché, puis complété). Documents :
`src/plugins/documents-grist.ts` (`association`, `facturation`), schémas
`src/lib/grist-asso/schema.ts` et `src/plugins/facturation/lib/schema.ts` (types
`src/lib/grist-modele.ts`) : **toute colonne lue ou écrite par le site y
figure**. Accès lu à chaque usage par `secretGrist()` / `serveurGrist()` de
`src/lib/grist-acces.ts`, jamais par import nommé d'`astro:env/server`.

### Devis et facturation (plugin `facturation`, auto-entrepreneur)

`src/plugins/facturation/` (doc et **schéma Grist** : [src/plugins/facturation/README.md](src/plugins/facturation/README.md)),
`structures: ['entreprise']`. Réglages `src/content/facturation.yaml`
(`lib/config.ts`, modèle `facturation.exemple.yaml` : adresse de la page,
textes, validité, délai, conditions, TVA, IBAN, numérotation). Document Grist
(tables `Clients`, `Services`, `Devis`, `Factures`, `Lignes` : `lib/grist.ts`)
via le client générique `src/lib/grist-client.ts` ; secrets
`GRIST_DOC_ID_FACTURATION`, `GRIST_API_KEY_FACTURATION` (repli
`GRIST_API_KEY`). **Table `Services` = copie des fiches de services**
(`lib/catalogue.ts` : colonne `Fiche` = slug, la fiche fait référence, retirée =
`Active` décochée, jamais supprimée ; `Fiche` vide = ligne réservée aux devis,
jamais touchée), synchronisée à l'ouverture du module et après chaque
publication (`src/plugins/demarrage.ts` : tâches d'un plugin au démarrage du
serveur, lancées par le middleware, jamais en dev). Règles `lib/documents.ts` : devis numéroté hors « Demande »,
« Créer la facture » → brouillon, **émission** = numéro continu de l'année
(file en mémoire), date du jour, échéance, plus modifiable ni supprimable ;
montants recalculés serveur (`lib/types.ts`, partagé avec l'îlot). PDF
(`lib/pdf.ts`, Gotenberg) avec les mentions EI / SIRET / TVA. Page publique
`/devis` (`pages/devis.astro`, `formulaire/DemandeDevisForm.vue`, piège
`site`, 5 demandes / 15 min / IP) → devis « Demande ». Module
**Facturation** (`admin/FacturationModule.vue`, `DocumentForm.vue`,
`LignesEditeur.vue`, `ClientForm.vue`, routes `admin/api/` en `POST
{ action }`, garde `admin`, `logEvent('facturation')`).

### Diffusion sur les réseaux sociaux (plugin `diffusion`)

`src/plugins/diffusion/` ([README](src/plugins/diffusion/README.md) : mise en
place de l'application Meta et du jeton), tous types de structure, inactif
par défaut ; un réseau = un **outil** (`facebook` pour l'instant). Onglet
**« Diffusion »** du formulaire de modification des actualités
(`NewsModule.vue`, `outilActif('diffusion', 'facebook')`,
`admin/DiffusionActualite.vue`) : bouton « Diffuser » confirmé en deux clics,
texte relu (titre + résumé), lien vers l'actualité **en ligne** (refus si
brouillon, programmée ou absente de `dist/`). API Graph : `lib/facebook.ts`
(identifiant de Page, jeton, version facultative : **jamais dans le `.env`**,
cf. « Connexions des plugins » ci-dessous ; jeton jamais renvoyé au
navigateur ; vérifié par `debug_token` à l'enregistrement puis une fois par
jour au plus, état `etat.facebook` : Page, échéances du jeton et de l'accès
aux données, erreur ; jeton refusé à la publication = noté aussitôt ;
**rappel de renouvellement** `rappelJeton()` de `lib/regles.ts`, 30 jours
avant l'échéance, dans l'onglet Diffusion, la page du plugin et la barre), routes
`/api/admin/diffusion` (état, Page vérifiée) et
`/api/admin/diffusion/facebook` (garde `redacteur`). Trace `diffusion:` de
l'en-tête de l'actualité (`src/lib/diffusion.ts`, `enregistrerDiffusion()`
de `news-writer.ts`, valeurs entre guillemets ; jamais lue d'un fichier
déposé, gardée par `updateNews`), journal `diffusion.facebook`.

**Connexions des plugins** (identifiants d'un service extérieur : jeton
Facebook…) : `connexion.champs` du catalogue (`ChampConnexion` de
`src/plugins/champs.ts` : `clair` = affiché, sinon masqué ; `outil`,
`obligatoire`), écrits **uniquement** dans `<DATA_DIR>/connexions/<id>.yaml`
(`src/lib/connexions.ts` : droits 600, écriture atomique, rubrique `etat:`
réservée au plugin ; hors `src/content/`, du build et des sauvegardes), lus à
chaque usage (ni reconstruction ni redémarrage). Page de configuration du
module « Plugins » : encart des outils (`outilsTitre` du catalogue, « Réseaux »
pour la diffusion) = interrupteur, icône + nom (`fa-brands …` admis) ; un
outil dont des champs de connexion portent l'`outil` est un **connecteur** :
masqué tant qu'aucun de ses champs n'est renseigné ; encart des outils =
`Encadre.vue` (comme la charte), `repliable: false` quand il y a des
connecteurs : sans chevron, à sa place le bouton
**« + »** (menu des connecteurs restants) qui ouvre une **modale**
(`AdminOverlay` empilé : seul le calque du dessus réagit au clavier), roue
crantée = rouvrir cette modale ; rubrique **Connexion** (`modules/plugins/ConnexionPlugin.vue`,
prop `outil` ; champs sans outil dans la page du plugin),
saisie une fois puis « •••• » — remplacer ou effacer seulement, valeur
jamais renvoyée au navigateur —, enregistrement à part, état vérifié +
« Vérifier maintenant » ; route `/api/admin/plugins/connexion` (GET / PUT
`{ id, valeurs }` vide = inchangé, `null` = effacé / POST = revérifier ;
garde `superadmin`, journal `plugin.connexion` sans les valeurs). État par
plugin : `statut()` / `verifier()` de `src/plugins/connexions.ts` (registre
`CONNEXIONS`, ex. `diffusion/lib/connexion.ts`). **Rappels** :
`GET /api/admin/rappels` (bureau + super admin) → badge « Jeton à
renouveler » / « Connexion à renouveler » de la barre (`AdminRoot.vue`,
ouvre « Plugins » pour le super admin). Nouveau plugin avec connexion =
`connexion` au catalogue + entrée `CONNEXIONS`.

### Extensions (développements propres à une structure)

Un **plugin** (`src/plugins/<id>/`) est un outil commun livré avec le CMS,
proposé selon le type de structure ; un développement **propre à une
structure** est une **extension** : dépôt Git à part (ex.
`OpenPixl/zerucms-rdv`, prise de RDV de numérik&Co), installé dans
`extensions/<id>/` du seul site concerné (ignoré par git sauf
`extensions/README.md`, conservé par `update.mjs` / `update.sh` comme
`src/content/`, volume Docker `./extensions:/app/extensions` ajouté aux
anciens `docker-compose.yml` par `migrer_volume_extensions` d'`update.sh`,
exclu de l'image par `.dockerignore`). **Le cœur n'importe jamais une
extension** : il découvre ses fichiers par `import.meta.glob` —
`extension.json` (fiche au format du catalogue des plugins : `requis`,
`modele` relatif à l'extension, `env`, `reglages`, plus `version`, `cms`
= version minimale du CMS, `gardes` → `GUARDS` du middleware ; lue par
`src/lib/extensions.ts` : `EXTENSIONS`, `extensionActive(id)`,
`DEFINITIONS_EXTENSIONS`), `manifest.ts` (routes relatives à l'extension,
`env`, `surveiller` ; chargé par `astro.config.mjs` via
`chargerExtensions()` de `src/integrations/extensions.ts`, **sans import
`@cms/…`**), `definitions.ts` (modules d'accueil, blocs, `typesRenommes`,
familles d'`agenda`, libellés du `journal` ; navigateur aussi, fusionnés
dans `HOME_MODULES` / `BLOC_TYPES` / `AGENDA_KIND_META` /
`JournalModule.vue`, champ `extension` filtré par `disponible()`),
`site.ts` (`src/lib/extensions-site.ts` : composants rendus par
`index.astro` (prop `champs`) et `BlocView.astro` (prop `bloc`),
`seancesExtensions()` pour `/activites`, `pagesExtensions()` pour le
sitemap et `site-links.ts`), `admin.ts` (modules d'admin, `modules.ts`).
Une extension importe le cœur par l'alias **`@cms/…`** (`vite.resolve.alias`
d'`astro.config.mjs` + `paths` de `tsconfig.json`) ; Tailwind la lit par
`@source "../../extensions"` (`global.css`). Installée = active,
`extensions: { <id>: false }` de `reglages.yaml` la coupe (clé `plugins:
rdv:` des anciens sites ignorée : `PLUGINS_DEVENUS_EXTENSIONS`). Logique
unique d'installation **`scripts/extension.mjs`** (`verifierFiche`,
`lireArchive` : `.zip` à plat ou avec un seul dossier, 20 Mo, chemins
contrôlés ; `installerArchive` / `supprimerExtension` : ancienne version
mise de côté dans `extensions/.ancienne-…`, `restaurer()` / `purger()` ;
**mises à jour depuis GitHub** : `depot` de la fiche → dernière Release
comparée (`src/lib/extension-versions.ts`, cache 6 h, `cms` lu dans son
`extension.json` au tag), « Version X disponible » + « Mettre à jour » du
module, route `/api/admin/extensions/mises-a-jour` (GET, POST `{ id }` :
archive jointe téléchargée puis `installExtension()`, journal
`extension.mise-a-jour`) ;
jamais de suppression du dossier `extensions/` lui-même) : CLI `npm run
extension -- liste | install <zip> | supprimer <id>` et module
**« Extensions »** (super admin, `exclusive` ; `PluginsModule.vue` prop
`genre="extension"` : dépôt de l'archive, version, dossiers invalides,
suppression en deux clics, même page de configuration ;
`src/lib/extension-writer.ts` copie le `modele` s'il manque ; route
`/api/admin/extensions` GET / PUT / POST zip / DELETE, garde
`superadmin`, publication avec retour arrière, journal
`extension.installation|modification|suppression` ; `plugin-writer.ts`
`readExtensionsSource()` / `saveExtension()`, `plugin-adresses.ts` couvre
aussi les adresses des extensions actives). L'empreinte de construction
(`scripts/releases.mjs`) inclut `extensions/` : installer puis redémarrer
reconstruit. Contenu citant une extension absente (module d'accueil, bloc) :
ignoré au build avec un avertissement (`typesInconnus` de
`validateHomeModules` / `validateBloc`, `content.config.ts`), refusé à
l'enregistrement. Extension invalide ou CMS trop ancien = build en échec
avec message. Détail : [docs/extensions.md](docs/extensions.md).

**Extension RDV** (prise de rendez-vous du dispositif conseiller numérique,
ex-plugin `rdv` jusqu'à la 0.5.19) : dépôt `OpenPixl/zerucms-rdv` (local :
`/home/xavier/www/zerucms-rdv`, notes de développement dans son
`AGENTS.md`), copie de travail dans `extensions/rdv/` du site de dev ;
réglages de la structure dans `src/content/rdv.yaml`.

## CI

`.github/workflows/ci.yml` (GitHub Actions, push `master`/`DEV` + PR) :
`npm ci`, `astro check`, `npm run build` avec `SITE_URL` fictif et secrets
« témoins » (`temoin-ci-…`, échec s'ils apparaissent dans `dist/`), puis
`docker build` + démarrage d'un conteneur (site construit au démarrage, doit
répondre). Ne déploie rien. Détail : [docs/ci.md](docs/ci.md).
Job `mise-a-jour-docker` : images locales 0.0.1/0.0.2/0.0.3 (cassée),
`./update.sh` sondé pendant la bascule (0.0.1 sous l'ancienne adresse
d'image, migration vérifiée), version cassée refusée. Job
`mise-a-jour-image-seule` : bouton de l'image seule de bout en bout.
Tag `vX.Y.Z` (créé par `npm version` sur master) →
`.github/workflows/release.yml` : contrôles du tag, CI (`workflow_call`),
image `ghcr.io/<propriétaire>/<dépôt>` en minuscules, soit
`ghcr.io/openpixl/zerucms` (`X.Y.Z`, `X.Y`, `latest`), Release
GitHub avec notes. Détail : [docs/mise-a-jour.md](docs/mise-a-jour.md).

## Documentation

Snippets prêts à copier (frontmatter, blocs de page, variables, FormGate, route API Grist…) :
[docs/snippets.md](docs/snippets.md) — à tenir à jour quand un motif change.

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
