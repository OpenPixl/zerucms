# Mettre le site en ligne

Ce guide accompagne pas à pas l'installation du site sur un serveur, **sans
connaissances techniques poussées**. Chaque étape dit ce que l'on fait,
pourquoi, et comment vérifier que ça a marché.

Deux méthodes sont possibles ; choisissez-en **une seule** :

- **[Avec Node.js](#partie-b--installer-avec-nodejs)** : le plus simple,
  `git clone`, `npm install`, `npm start`, et c'est tout ;
- **[Avec Docker](#partie-a--installer-avec-docker)** : si vous utilisez
  déjà Docker (retour automatique en arrière si une mise à jour échoue) ;
- **[Sur un hébergement mutualisé cPanel](#partie-e--hébergement-mutualisé-avec-nodejs-o2switch-cpanel)**
  (O2Switch…) : sans VPS, l'hébergeur gère le domaine et le HTTPS ;
- **[Image Docker seule](#partie-f--image-docker-seule-nas-serveur-docker)**
  (NAS Synology / QNAP, Raspberry Pi, serveur où Docker tourne déjà) :
  on lance l'image, c'est tout — aucun fichier à écrire.

Les étapes communes (nom de domaine, HTTPS, première connexion) sont
décrites une seule fois, [à la fin](#partie-c--nom-de-domaine-et-https).

---

## Avant de commencer

### Ce qu'il vous faut

| Quoi | Détail |
| :--- | :--- |
| **Un serveur** | Un VPS sous Linux (Ubuntu ou Debian), **2 Go de mémoire** au moins (la construction du site en consomme jusqu'à 1,5 Go), **10 Go de disque** libres. Exemples : OVH « VPS », Scaleway, Hetzner… |
| **Un accès au serveur** | L'adresse IP du serveur et un compte qui peut devenir administrateur (`root`, ou un compte avec `sudo`). L'hébergeur vous les envoie à la création du serveur. |
| **Un nom de domaine** | Par exemple `www.mon-asso.fr`, acheté chez un registraire (OVH, Gandi…). |
| **Un peu de temps** | Compter une heure la première fois. |

### Quelques mots de vocabulaire

- **Terminal** : la fenêtre où l'on tape des commandes. Sur votre ordinateur :
  « Terminal » (Mac, Linux) ou « PowerShell » (Windows).
- **SSH** : la façon de se connecter au serveur depuis votre terminal. Une
  fois connecté·e, les commandes tapées s'exécutent **sur le serveur**.
- **Commande** : une ligne à copier-coller dans le terminal, puis Entrée.
  Dans ce guide, les commandes sont dans des cadres gris ; les lignes qui
  commencent par `#` sont des commentaires, inutile de les taper.
- **`.env`** : un petit fichier texte qui contient les réglages secrets du
  site (adresse, mots de passe des services…). Il reste sur le serveur et
  n'est jamais partagé.
- **Reverse proxy** : un programme (ici **nginx**) qui reçoit les visiteurs
  sur votre nom de domaine, gère le cadenas HTTPS, et leur transmet le site.

### Ce qui vous appartient

Quelle que soit la méthode, **trois choses** sont propres à votre site et ne
sont jamais remplacées par une mise à jour :

| Dossier ou fichier | Contenu | À sauvegarder ? |
| :--- | :--- | :--- |
| `src/content/` | Le contenu du site : pages, actualités, activités, logo, réglages | Oui (automatique, voir [Sauvegarder](#sauvegarder)) |
| `src/private/` | Données privées : comptes de l'Espace Admin, connexions, journal, sauvegardes (`data/` avant la 0.5.41) | Oui |
| `.env` | Les réglages secrets | Oui, **à part** : il n'est jamais dans les sauvegardes du site |

Tout le reste (le « modèle » : le code du site) est remplacé à chaque mise à
jour.

### Docker ou Node.js ?

| | Node.js | Docker |
| :--- | :--- | :--- |
| **À installer sur le serveur** | Node.js 22 et git | Docker seulement |
| **Installer** | `git clone` puis `npm install` | Quelques fichiers à télécharger |
| **Démarrer** | `npm start` | `docker compose up -d` |
| **Mettre à jour** | Bouton **« Mettre à jour »** de l'Espace Admin, ou `./update.sh` | `./update.sh`, avec **retour automatique** à la version précédente si le site ne répond plus |
| **Quand la choisir** | Dans la plupart des cas : rien d'autre à apprendre | Si vous utilisez déjà Docker |

---

## Se connecter au serveur

Dans le terminal de votre ordinateur (remplacez l'adresse par celle de
votre serveur) :

```bash
ssh root@203.0.113.10
```

La première fois, le terminal demande de confirmer : tapez `yes` puis
Entrée. Saisissez ensuite le mot de passe (rien ne s'affiche pendant la
frappe, c'est normal).

✅ **Ça a marché si** l'invite change et montre le nom du serveur (par
exemple `root@vps-1234:~#`).

> Si votre compte n'est pas `root`, ajoutez `sudo ` devant les commandes
> d'installation (`apt`, `docker`…) : il vous sera demandé votre mot de
> passe.

---

## Partie A — Installer avec Docker

Docker fait tourner le site dans une « boîte » (un **conteneur**) préparée à
l'avance (une **image**), qui contient déjà tout le nécessaire. Vous ne
gardez sur le serveur que vos données et quelques fichiers de réglage.

### A1. Installer Docker

```bash
curl -fsSL https://get.docker.com | sh
```

Ce script officiel installe Docker et son outil `docker compose`. Compter
une à deux minutes.

✅ **Vérifier :**

```bash
docker compose version
```

doit afficher une ligne du type `Docker Compose version v2.x.x`.

### A2. Créer le dossier du site et y déposer les fichiers

On crée un dossier pour le site, puis on y télécharge les six fichiers
utiles, dans la version voulue - la dernière est indiquée sur
(<https://github.com/OpenPixl/zerucms/releases>) :

```bash
mkdir -p /opt/monsite && cd /opt/monsite

VERSION=v0.5.10   # ← remplacer par la dernière version publiée
for f in docker-compose.yml .env.example update.sh auth-user.sh sauvegarde.sh restauration.sh; do
  curl -fsSLO "https://raw.githubusercontent.com/OpenPixl/zerucms/$VERSION/$f"
done
chmod +x *.sh
```

| Fichier | À quoi il sert |
| :--- | :--- |
| `docker-compose.yml` | Décrit le conteneur du site : quelle image, quels dossiers garder, quel port |
| `.env.example` | Modèle commenté du fichier de réglages `.env` |
| `update.sh` | Mettre le site à jour |
| `auth-user.sh` | Créer ou dépanner des comptes de l'Espace Admin |
| `sauvegarde.sh`, `restauration.sh` | Sauvegarder et restaurer le contenu |

✅ **Vérifier :** `ls -a` liste bien ces six fichiers.

> Plus tard, `update.sh` tient lui-même ces fichiers à jour : vous n'aurez
> plus à les télécharger.

### A3. Écrire le fichier de réglages `.env`

```bash
cd /opt/monsite
cp .env.example .env
nano .env
```

`nano` est un éditeur de texte simple dans le terminal. Une seule ligne est
**obligatoire** : l'adresse publique du site, sans `/` à la fin.

```dotenv
SITE_URL=https://www.mon-asso.fr
```

Laissez le reste vide : l'**assistant d'installation** demandera dans le
navigateur ce qui est utile (clés Grist, etc.).

Pour enregistrer et quitter `nano` : **Ctrl+O**, Entrée, puis **Ctrl+X**.

### A4. Démarrer le site

```bash
docker compose up -d
```

Docker télécharge l'image (environ 1 Go, quelques minutes), puis démarre le
conteneur. Au premier démarrage, le site **se construit** : compter encore
une à trois minutes. Pour suivre ce qui se passe :

```bash
docker compose logs -f web
```

Attendez la ligne `[démarrage] serveur à l'écoute sur http://0.0.0.0:4321`,
puis quittez l'affichage avec **Ctrl+C** (le site continue de tourner).

✅ **Vérifier :**

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4321/
```

doit afficher `200`.

Le site tourne, mais il n'est joignable **que depuis le serveur lui-même**
(c'est voulu). Pour l'ouvrir au public : [Partie C](#partie-c--nom-de-domaine-et-https).

> Les dossiers `src/content/` (rempli avec un **contenu de démonstration**
> au premier démarrage) et `src/private/` (données privées) sont apparus dans `/opt/monsite` : ce sont
> vos données.

### A5. Au quotidien (Docker)

Toujours depuis le dossier du site (`cd /opt/monsite`) :

| Je veux… | Je tape… |
| :--- | :--- |
| Voir si le site tourne | `docker compose ps` |
| Lire le journal du site | `docker compose logs --tail 50 web` |
| Prendre en compte un `.env` modifié | `docker compose up -d --force-recreate` |
| Redémarrer le site | `docker compose restart web` |
| Mettre à jour le site | le bouton de l'Espace Admin, ou `./update.sh` ([détails](#mettre-à-jour)) |
| Faire une sauvegarde | `./sauvegarde.sh` |
| Créer un compte | `./auth-user.sh add prenom.nom "Prénom Nom" admin` |

> ⚠️ `docker compose restart` **ne relit pas** le `.env` : après l'avoir
> modifié, utilisez `docker compose up -d --force-recreate`.

---

## Partie B — Installer avec Node.js

Le code du site est copié sur le serveur avec **git**, puis lancé par
**Node.js**. Trois commandes : `git clone`, `npm install`, `npm start`.

### B1. Installer Node.js 22 et git

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs git
```

✅ **Vérifier :** `node --version` affiche `v22.12.0` ou plus récent.

### B2. Copier le site sur le serveur

```bash
git clone https://github.com/OpenPixl/zerucms.git /srv/monsite
cd /srv/monsite
npm install
```

`npm install` télécharge les bibliothèques du site (quelques minutes) et
installe le **contenu de démonstration** dans `src/content/`.

> Votre contenu (`src/content/`), vos comptes (`src/private/`) et vos réglages
> (`.env`) ne sont **jamais** dans git : un `git pull` ne les touche pas.

### B3. Indiquer l'adresse du site

Créez le fichier `.env` avec l'adresse publique du site, sans `/` à la fin :

```bash
echo "SITE_URL=https://www.mon-asso.fr" > .env
```

Rien d'autre : l'**assistant d'installation** demandera dans le navigateur
ce qui est utile. Pour un simple essai sur votre ordinateur :
`SITE_URL=http://localhost:4321`.

### B4. Démarrer le site

```bash
npm start
```

Au premier démarrage, le site **se construit** (une à trois minutes), puis
affiche `[démarrage] serveur à l'écoute sur http://localhost:4321`.

C'est tout : le site tourne. Quand vous publiez depuis l'Espace Admin, il se
reconstruit et **redémarre tout seul**. **Ctrl+C** l'arrête.

✅ **Vérifier :** dans un autre terminal,
`curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4321/` affiche `200`.

Le site n'est joignable que depuis le serveur lui-même (c'est voulu). Pour
l'ouvrir au public : [Partie C](#partie-c--nom-de-domaine-et-https).

### B5. Garder le site allumé (serveur en ligne)

`npm start` s'arrête quand vous fermez le terminal. Sur un vrai serveur,
arrêtez-le (**Ctrl+C**) puis, depuis le dossier du site :

```bash
sudo npm run service
```

Le site tourne alors en permanence et redémarre tout seul avec le serveur.
La commande affiche le nom du service (celui du dossier : `/srv/monsite` →
`monsite`) et les commandes utiles :

| Je veux… | Je tape… |
| :--- | :--- |
| Voir si le site tourne | `systemctl status monsite` |
| Lire le journal du site | `journalctl -u monsite -n 50` |
| Redémarrer (après un `.env` modifié, une mise à jour) | `sudo systemctl restart monsite` |
| Ne plus faire tourner le site en permanence | `sudo npm run service -- retirer` |

> Sans cette étape, lancez simplement `npm start` dans le terminal : tout
> fonctionne pareil tant qu'il reste ouvert.

### B6. Mettre à jour (Node.js)

Le plus simple : connecté·e en **super admin**, cliquez sur le badge
**« Mise à jour X.Y.Z »** de la barre, puis **Mettre à jour**. Le site
sauvegarde le contenu, passe en maintenance quelques minutes, puis revient
seul dans sa nouvelle version (ou reste tel quel si quelque chose échoue).

En SSH, la même chose :

```bash
cd /srv/monsite
./update.sh            # dernière version (./update.sh v0.5.30 : une version précise)
```

puis redémarrez le site si le script vous le demande (Ctrl+C et `npm start`,
ou `sudo systemctl restart monsite`, ou `UPDATE_RESTART` dans le `.env`).
Fichiers du modèle modifiés sur le serveur : mis de côté (`git stash list`),
jamais bloquant.

À la main, toujours possible : `git pull`, `npm install`, puis redémarrer.
La branche `master` ne contient que les versions publiées. En cas de
souci, `git checkout v0.5.11` (une version précise) revient en arrière,
suivi de `npm install` et d'un redémarrage ; `git checkout master` puis
`git pull` ramènent ensuite à la dernière version.

---

## Partie C — Nom de domaine et HTTPS

Cette partie est la même pour les deux méthodes. Le site tourne sur le
serveur (port 4321) ; il reste à le rendre visible sur votre nom de domaine,
avec le cadenas HTTPS.

### C1. Faire pointer le domaine vers le serveur

Dans l'espace client de votre registraire (OVH, Gandi…), zone DNS du
domaine, créez (ou modifiez) deux enregistrements de type **A** vers
l'adresse IP du serveur :

| Type | Nom | Valeur |
| :--- | :--- | :--- |
| A | `mon-asso.fr` (parfois noté `@`) | `203.0.113.10` |
| A | `www` | `203.0.113.10` |

La prise en compte peut prendre de quelques minutes à quelques heures.

✅ **Vérifier** (depuis votre ordinateur) : `ping www.mon-asso.fr` affiche
l'adresse IP du serveur.

### C2. Installer nginx et l'outil des certificats

```bash
apt install -y nginx certbot python3-certbot-nginx
```

### C3. Configurer nginx

Créez le fichier de configuration du site :

```bash
nano /etc/nginx/sites-available/monsite.conf
```

et collez-y (en remplaçant le domaine) :

```nginx
server {
    listen 80;
    server_name www.mon-asso.fr mon-asso.fr;

    # Photos envoyées depuis l'Espace Admin (jusqu'à 10 Mo) :
    # sans cette ligne, nginx les refuse (erreur 413).
    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host  $host;
    }
}
```

Activez-le, vérifiez la configuration et rechargez nginx :

```bash
ln -s /etc/nginx/sites-available/monsite.conf /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

✅ **Vérifier :** `nginx -t` affiche `syntax is ok` et `test is successful`,
et `http://www.mon-asso.fr` (sans « s ») affiche le site dans votre
navigateur.

### C4. Activer HTTPS (le cadenas)

```bash
certbot --nginx -d www.mon-asso.fr -d mon-asso.fr
```

Certbot pose quelques questions (email pour les alertes, acceptation des
conditions), obtient un certificat gratuit Let's Encrypt, l'installe dans
nginx et le renouvelle tout seul. Acceptez la **redirection** de HTTP vers
HTTPS si elle est proposée.

✅ **Vérifier :** `https://www.mon-asso.fr` s'ouvre avec le cadenas.

> **Une seule adresse officielle.** Seule l'adresse de `SITE_URL` accepte
> la connexion à l'Espace Admin, et les moteurs de recherche n'aiment pas
> le même site sous deux adresses. Si `SITE_URL` est `https://www.mon-asso.fr`,
> redirigez `mon-asso.fr` vers `www.mon-asso.fr` dans nginx (ou l'inverse).

### C5. Pare-feu (si activé)

Si le pare-feu `ufw` est actif sur le serveur, ouvrez le web et gardez SSH :

```bash
ufw allow OpenSSH
ufw allow 'Nginx Full'
```

---

## Partie E — Hébergement mutualisé avec Node.js (O2Switch, cPanel)

Certains hébergements mutualisés font tourner des applications Node.js
depuis cPanel (menu **« Setup Node.js App »**) : c'est le cas d'**O2Switch**.
Pas de VPS, pas de nginx ni de Docker : l'hébergeur s'occupe du domaine, du
HTTPS et du lancement du site (avec un outil appelé **Passenger**). Cette
partie **remplace les parties A, B et C** ; la [partie D](#partie-d--paramétrer-le-site-dans-le-navigateur)
(premier compte, assistant) reste la même.

> ⚠️ **Trois pièges à éviter**, source de la plupart des blocages :
>
> 1. **Jamais dans `public_html`.** Le dossier du site contient le `.env`
>    et `src/private/` (comptes, clé de session) : placé dans `public_html`, il
>    peut être **téléchargeable par n'importe qui**. Installez-le à côté,
>    par exemple dans `~/zerucms`.
> 2. **Jamais dans un sous-dossier d'adresse** (`https://mon-asso.fr/site`
>    ou `http://xxxx.odns.fr/zerucms`) : le site doit être à la **racine**
>    d'un domaine ou d'un sous-domaine (`https://www.mon-asso.fr`,
>    `https://site.mon-asso.fr`). Sinon les styles, les liens et l'Espace
>    Admin ne fonctionnent pas (« Création du compte impossible »).
> 3. **`SITE_URL` = l'adresse exacte** ouverte dans le navigateur (même
>    `https`, même `www`) : l'Espace Admin refuse les requêtes venant d'une
>    autre adresse.

### E1. Faire pointer le domaine vers l'hébergement

Si le domaine est géré ailleurs (OVH, Gandi…), dans sa **zone DNS**, créez
deux enregistrements **A** vers l'adresse IP de votre hébergement (indiquée
dans cPanel, colonne de droite « Adresse IP partagée » chez O2Switch) :
voir le tableau de l'[étape C1](#c1-faire-pointer-le-domaine-vers-le-serveur).

> N'utilisez **pas** le service « Redirection » (web) du registraire : il
> renvoie vers une adresse ou affiche le site dans un cadre, ce n'est pas
> la même chose qu'un enregistrement A.

### E2. Déclarer le domaine dans cPanel

cPanel → **Domaines** → **Créer un domaine** : `www.mon-asso.fr` (ou
`mon-asso.fr`). Donnez-lui son **propre dossier racine** (par exemple
`~/mon-asso.fr`), décochez « Partager la racine du document » avec le
domaine principal.

> ⚠️ Ce dossier racine reste **vide** (cPanel y crée `cgi-bin`,
> `.well-known` et, à l'étape E3, un `.htaccess`) : il doit être
> **différent du dossier de l'application** (`~/zerucms`) et **hors de
> `public_html`**. Si la racine du domaine est le dossier de l'application,
> le site affiche la liste de ses fichiers, `.env` et `src/private/` compris.

> Tant que le domaine n'est pas déclaré, l'hébergement affiche une liste de
> dossiers (`cgi-bin`…) au lieu du site : c'est le signe de cette étape
> manquante.

Une fois le DNS pris en compte, activez le HTTPS : cPanel → **SSL/TLS
Status** → **Run AutoSSL** (ou l'outil Let's Encrypt de l'hébergeur), pour
`mon-asso.fr` et `www.mon-asso.fr`.

### E3. Créer l'application Node.js

cPanel → **Setup Node.js App** → **Create Application** :

| Champ | Valeur |
| :--- | :--- |
| Node.js version | **22** (22.12 ou plus récent) |
| Application mode | Production |
| Application root | `zerucms` (le dossier, hors `public_html`) |
| Application URL | `www.mon-asso.fr`, chemin **vide** |
| Application startup file | `app.cjs` |

Enregistrez. En haut de la page de l'application, cPanel affiche une
commande du type
`source /home/<compte>/nodevenv/zerucms/22/bin/activate && cd /home/<compte>/zerucms` :
copiez-la, elle sert à chaque connexion SSH (elle choisit la bonne version
de Node).

✅ **Vérifier :** en enregistrant, cPanel écrit le lien vers l'application
dans le `.htaccess` de la racine du domaine (étape E2) :

```bash
cat ~/mon-asso.fr/.htaccess
```

doit montrer, entre les lignes `CLOUDLINUX PASSENGER CONFIGURATION` :

```
PassengerAppRoot "/home/<compte>/zerucms"
PassengerBaseURI "/"
```

- `PassengerBaseURI` autre que `"/"` (par exemple `"/zerucms"`) : le site
  est dans un sous-dossier d'adresse (piège 2) ; corrigez l'*Application
  URL* (chemin vide), puis **Save**.
- Fichier absent, ou bloc trouvé ailleurs (le chercher :
  `grep -rl --include=.htaccess PassengerAppRoot ~`) : l'application est
  rattachée à un autre domaine ; choisissez le bon dans *Application URL*,
  puis **Save**. Supprimez l'ancien `.htaccess` s'il reste.

### E4. Copier le site et installer

Connectez-vous en SSH (cPanel → **Terminal**, ou depuis votre ordinateur),
puis :

```bash
# dans votre dossier personnel, pas dans public_html
cd ~
git clone https://github.com/OpenPixl/zerucms.git zerucms
# la commande copiée à l'étape E3 :
source ~/nodevenv/zerucms/22/bin/activate && cd ~/zerucms
npm install
```

✅ **Vérifier :** `node --version` affiche `v22.12.0` ou plus récent, et
`npm install` se termine sans `ERR!` (les lignes « vulnerabilities » ne
sont qu'un avertissement).

> Si cPanel a créé le dossier `zerucms` à l'étape E3, videz-le avant le
> `git clone` (ou clonez ailleurs puis déplacez le contenu).

### E5. Le fichier de réglages et le fichier de démarrage

Le fichier `.env`, avec l'adresse exacte du site :

```bash
echo "SITE_URL=https://www.mon-asso.fr" > .env
```

Le fichier de démarrage `app.cjs`, que Passenger lance à la place de
`npm start` :

```bash
cat > app.cjs <<'EOF'
// Point d'entrée Passenger (cPanel « Setup Node.js App », O2Switch…)
process.chdir(__dirname);
try { process.loadEnvFile('.env'); } catch {}
// Après une publication, le serveur s'arrête : Passenger le relance
// à la visite suivante, sur la nouvelle version.
process.env.ZERUCMS_SUPERVISE = '1';
import('./scripts/serveur.mjs');
EOF
```

`app.cjs` et `.env` ne font pas partie du dépôt : une mise à jour ne les
touche pas.

### E6. Construire le site, puis le démarrer

La première construction prend quelques minutes, plus que Passenger n'en
accorde à un démarrage : faites-la **à la main**, en SSH (environnement
activé, dans `~/zerucms`) :

```bash
PORT=3999 node --env-file-if-exists=.env scripts/serveur.mjs
```

Attendez la ligne `[démarrage] site prêt.`, puis **Ctrl+C**.
(Si le port `3999` est déjà pris, choisissez-en un autre, par exemple `4777`.)

Puis cPanel → **Setup Node.js App** → **Restart** sur l'application.

✅ **Vérifier :** `https://www.mon-asso.fr` affiche l'écran « Bienvenue » :
passez à la [partie D](#partie-d--paramétrer-le-site-dans-le-navigateur).

> **À refaire** (construction en SSH, puis Restart) après tout changement de
> `SITE_URL` ou une mise à jour. Les publications depuis l'Espace Admin,
> elles, reconstruisent seules.

### E7. Mettre à jour

Depuis l'Espace Admin (bureau ou super admin) : badge **« Mise à jour X.Y.Z »** →
**Mettre à jour**. Passenger relance l'application tout seul à la fin.

Ou en SSH :

```bash
source ~/nodevenv/zerucms/22/bin/activate && cd ~/zerucms
./update.sh
```

puis **Restart** dans cPanel. Un `package.json` réécrit par cPanel (bouton
« Run NPM Install ») est mis de côté automatiquement (`git stash list`).

> Site en 0.5.30 ou avant : la première fois, une mise à jour à la main
> (`git checkout -- package.json`, `git pull`, `npm install`, **Restart**)
> pour obtenir le bouton.

### En cas de problème (cPanel)

| Ce que je vois | Cause probable | Que faire |
| :--- | :--- | :--- |
| Une liste de dossiers (`cgi-bin`…) | Domaine non déclaré dans cPanel, ou application pas rattachée à ce domaine | Étapes E2 et E3 (vérification du `.htaccess`) |
| La liste des **fichiers du site** (`src`, `scripts`, `.env`…) | La racine du domaine est le dossier de l'application : **`.env` et `src/private/` lisibles par tous** | Tout de suite `echo "Require all denied" > ~/zerucms/.htaccess`, puis donner au domaine un dossier vide (E2), refaire **Save** (E3) et, par prudence, retirer `AUTH_SECRET` de `src/private/installation/secrets.env` (une nouvelle clé est créée au redémarrage) |
| « Création du compte impossible » | Site dans un sous-dossier d'adresse, ou ouvert sous une autre adresse que `SITE_URL` | Pièges 2 et 3 en tête de cette partie |
| Erreur Passenger « Web application could not be started » | Site pas encore construit, ou erreur au démarrage | Étape E6, puis lire `stderr.log` dans `~/zerucms` |
| `Killed` ou `heap out of memory` pendant la construction | Limite de mémoire de l'hébergement mutualisé | Relancer la construction ; si ça persiste, demander à l'hébergeur ou passer sur un VPS |

---

## Partie F — Image Docker seule (NAS, serveur Docker)

L'image du site est **complète** : elle contient tout ce qu'il faut pour
construire et servir le site. Pas de `.env` à écrire, pas de fichier à
télécharger : on crée un conteneur à partir de l'image, avec **un seul
volume** pour les données, et on ouvre son adresse dans le navigateur.

Image : `ghcr.io/openpixl/zerucms` (étiquette `latest`, ou une version
précise comme `0.5.34`), pour processeurs Intel/AMD (`amd64`) et ARM
(`arm64` : Raspberry Pi 4/5, la plupart des NAS ARM récents).

### F1. Lancer le conteneur

En ligne de commande :

```bash
docker run -d --name zerucms --restart unless-stopped \
  -p 8080:4321 \
  -v zerucms:/app/data \
  ghcr.io/openpixl/zerucms:latest
```

Ou en `docker compose` (aussi utilisable comme « stack » dans Portainer,
ou « Projet » dans Container Manager de Synology) :

```yaml
services:
  zerucms:
    image: ghcr.io/openpixl/zerucms:latest
    restart: unless-stopped
    ports:
      - "8080:4321"
    volumes:
      - ./donnees:/app/data
```

Interfaces graphiques des NAS : choisir l'image
`ghcr.io/openpixl/zerucms`, port du conteneur **4321** (le port local est
libre : 8080, 4321…), et un dossier du NAS monté sur **`/app/data`**.

| Réglage | Valeur |
| :--- | :--- |
| Port du conteneur | `4321` |
| Volume (le seul) | `/app/data` |
| Variables d'environnement | aucune obligatoire (voir F4) |

### F2. Premier démarrage

Ouvrez `http://<adresse du NAS ou du serveur>:8080`. Le premier démarrage
**construit le site** (de quelques secondes à quelques minutes sur un petit
NAS) : la page « Le site est en cours de préparation » suit l'avancement et
se recharge toute seule. Viennent ensuite l'écran **« Bienvenue »**
(création de votre compte) et l'**assistant d'installation** : suivez la
[partie D](#partie-d--paramétrer-le-site-dans-le-navigateur).

L'assistant demande l'**adresse du site** (celle de la page ouverte est
proposée) : c'est l'adresse publique, qui sert aux liens complets (partage
sur les réseaux sociaux, flux RSS, plan du site, e-mails). Elle se change
plus tard dans **Paramètres → Site → Adresse** (le site est alors
reconstruit, en maintenance quelques instants) — par exemple le jour où le
site passe de l'adresse du NAS à un vrai nom de domaine.

### F3. Ce que contient le volume

Tout ce qui est propre à votre site est dans `/app/data` : **gardez ce
volume** (ou ce dossier), et sauvegardez-le.

| Dossier | Contenu |
| :--- | :--- |
| `contenu/` | pages, actualités, réglages, images (le `src/content/` du site) |
| `extensions/` | extensions installées |
| `accounts/`, `journal/` | comptes de l'Espace Admin, journal des modifications |
| `sauvegardes/` | archives du module « Sauvegardes » |
| `installation/` | adresse du site et clés saisies dans l'assistant, `AUTH_SECRET` généré |
| `releases/` | versions construites du site (rien à y faire) |
| `modele/` | versions installées par le bouton « Mettre à jour », deux au plus, environ 500 Mo chacune (rien à y faire) |

Remplacer le conteneur (nouvelle image, réglage changé) avec le même volume
ne perd rien et ne reconstruit pas le site si rien n'a changé.

> Sans `-v`, Docker crée quand même un volume anonyme pour `/app/data` :
> les données survivent à un redémarrage, mais un `docker rm` suivi d'un
> nouveau `docker run` repart d'un site vide. Nommez toujours le volume.

### F4. Réglages facultatifs (variables d'environnement)

Tout se règle dans l'Espace Admin. Les variables d'environnement du
conteneur restent possibles, et **l'emportent** sur ce qui est saisi dans
l'admin (le champ correspondant est alors affiché sans pouvoir être
modifié) :

| Variable | Rôle |
| :--- | :--- |
| `SITE_URL` | adresse publique du site (sinon : assistant d'installation) |
| `GRIST_API_KEY`, `GRIST_DOC_ID`… | clés des plugins (sinon : assistant d'installation) |
| `PORT` | port d'écoute dans le conteneur (défaut `4321`) |

### F5. Nom de domaine et HTTPS

Le conteneur sert le site en HTTP. Pour un vrai domaine en HTTPS, placez
devant lui le reverse proxy de votre NAS (Synology : *Panneau de
configuration → Portail de connexion → Avancé → Proxy inversé*), Nginx
Proxy Manager, Traefik, ou nginx ([partie C](#partie-c--nom-de-domaine-et-https)),
puis indiquez l'adresse `https://…` dans **Paramètres → Site → Adresse**.

### F6. Mettre à jour

**Depuis le site, sans aucune commande** : connecté·e avec un compte du
bureau (ou le compte super admin de l'installation), cliquez sur le badge **« Mise à jour
X.Y.Z »** de la barre, puis sur **Mettre à jour**. Votre contenu est
sauvegardé, le site affiche une page de maintenance quelques minutes, puis
revient dans sa nouvelle version. En cas de problème, il reste (ou
revient) tout seul dans la version précédente.

À prévoir : 1,5 Go libres sur le disque et une connexion à Internet. Le
conteneur n'est ni arrêté ni recréé, il n'y a rien à toucher dans
l'interface du NAS.

> **Conteneur créé avec la 0.5.36 ou une version plus ancienne** : le bouton
> n'y est pas encore. Remplacez l'image **une dernière fois** à la main,
> comme ci-dessous.

**En remplaçant l'image** : téléchargez la nouvelle image et recréez le
conteneur **avec le même volume** (`docker compose pull && docker compose up
-d`, ou « Recréer » / « Mettre à jour » dans l'interface du NAS). Le contenu
est sauvegardé au démarrage, puis le site est reconstruit. À faire de temps
en temps (une ou deux fois par an) pour les correctifs du système contenu
dans l'image, ou quand le bouton le demande (nouvelle version de Node.js).

Le conteneur lance toujours la version **la plus récente** entre celle de
l'image et celle installée par le bouton. Pour revenir volontairement à une
version plus ancienne : supprimez le dossier `modele/` du volume, puis
recréez le conteneur avec l'image voulue.

### En cas de problème (image seule)

- **Le journal du conteneur** dit tout : `docker logs --tail 50 zerucms`
  (ou l'onglet « Journal » de l'interface du NAS). Les lignes
  `[démarrage]` décrivent chaque étape.
- **Le conteneur est « unhealthy »** : le serveur ne répond pas ; lisez le
  journal (construction en échec, port déjà pris…).
- **Droits sur un dossier du NAS** : le conteneur écrit en `root` dans le
  dossier monté ; un dossier en lecture seule pour Docker empêche le
  démarrage.

---

## Partie D — Paramétrer le site dans le navigateur

Ouvrez l'adresse du site dans votre navigateur. Sur un site neuf, aucune
commande n'est à taper : tout se fait en deux écrans.

> ⚠️ Comme pour WordPress, **la première personne qui ouvre le site
> l'installe**. Faites-le dès que le site répond.

### D1. Créer votre compte

L'écran **« Bienvenue sur votre nouveau site »** s'affiche à la place du
site. Indiquez votre nom, l'identifiant et le mot de passe de votre choix
(10 caractères au moins), et éventuellement votre e-mail, puis **« Créer mon
compte et continuer »**.

Ce compte d'administration (« super admin ») a tous les droits : c'est le
vôtre, en tant que personne qui installe et entretient le site.

### D2. Suivre l'assistant d'installation

Vous êtes connecté·e et l'**assistant d'installation** s'ouvre de lui-même :

1. **Structure** : association ou auto-entrepreneur.
2. **Compte** : le compte de la personne qui gérera le site au quotidien
   (bureau de l'association, entrepreneur·e).
3. **Identité** : nom, coordonnées, logo.
4. **Fonctions** à activer (adhésion, inscriptions, rendez-vous,
   facturation…) et leurs réglages.
5. **Exemples** : garder ou retirer le contenu de démonstration.
6. **Installer le site** : une page « en cours d'installation » s'affiche
   avec une barre de progression, puis le site revient tout seul.

« Plus tard » referme l'assistant ; vous le retrouvez dans **Paramètres →
Site**.

Détail de chaque étape : [installation.md](installation.md). Utiliser
l'Espace Admin au quotidien : [guide-espace-benevoles.md](guide-espace-benevoles.md).

🎉 **Le site est en ligne.**

---

## Mettre à jour

Quand une nouvelle version est publiée, un badge **« Mise à jour X.Y.Z »**
apparaît dans la barre de l'Espace Admin.

**Avec Node.js** : connecté·e avec un compte du bureau, cliquez sur le badge puis
**Mettre à jour** — ou `./update.sh` dans le dossier du site
([B6](#b6-mettre-à-jour-nodejs)).

**Avec l'image Docker seule** (NAS, un seul volume) : le même bouton
**Mettre à jour** ([F6](#f6-mettre-à-jour)).

**Avec Docker et le `docker-compose.yml` du modèle** (partie A) : le même
bouton **Mettre à jour** (depuis la 0.5.41), sans rien déplacer sur le
serveur. Ou, depuis le dossier du site (utile aussi une ou deux fois par an,
pour les correctifs du système contenu dans l'image) :

```bash
./update.sh             # dernière version
./update.sh v0.5.10     # une version précise (sert aussi à revenir en arrière)
```

Le script, dans l'ordre :

1. **sauvegarde** votre contenu, vos comptes et le journal (s'il n'y arrive
   pas, il s'arrête sans rien changer) ;
2. **construit la nouvelle version à côté**, pendant que le site continue de
   tourner (s'il y a un problème, rien ne change et le message dit pourquoi) ;
3. **bascule** sur la nouvelle version (quelques secondes de coupure) ;
4. **vérifie** que le site répond, et revient tout seul à l'ancienne
   version sinon.

Il se termine par `✓ Site en version X.Y.Z.`

> ⚠️ Un site installé avec Docker ne se met pas à jour par `git pull` :
> passez toujours par `./update.sh`.

Détails : [mise-a-jour.md](mise-a-jour.md).

## Sauvegarder

- **Automatique** : avant chaque mise à jour (les 5 dernières sont gardées).
- **À la demande** : `./sauvegarde.sh`, ou le module **« Sauvegardes »** de
  l'Espace Admin.
- Les archives sont rangées dans `src/private/sauvegardes/`. Copiez-les de temps
  en temps **hors du serveur**, avec votre fichier `.env`.

Restaurer, déménager sur un autre serveur : [sauvegarde.md](sauvegarde.md).

---

## En cas de problème

| Ce que je vois | Cause probable | Que faire |
| :--- | :--- | :--- |
| `SITE_URL manquant dans .env` | Ligne absente ou mal écrite | Ajouter `SITE_URL=https://…` au `.env` (sans espace autour du `=`), puis redémarrer |
| Le navigateur affiche **502 Bad Gateway** | nginx fonctionne, mais le site ne répond pas (encore en construction, ou arrêté) | Patienter 2 ou 3 minutes, puis lire le journal (A5 ou B5) |
| **413** en envoyant une photo | Limite de taille de nginx | Vérifier `client_max_body_size 20m;` (C3), puis `systemctl reload nginx` |
| Impossible de se connecter à l'Espace Admin, sans message clair | Le site est ouvert sous une autre adresse que `SITE_URL` | Utiliser l'adresse exacte de `SITE_URL`, et rediriger l'autre dans nginx (C4) |
| Mot de passe de votre compte oublié | — | Depuis le dossier du site : `./auth-user.sh reset <identifiant>` (Docker) ou `npm run auth:user -- reset <identifiant>` (Node.js) affiche un mot de passe provisoire |
| Quelqu'un d'autre a créé le premier compte avant vous | Le site est resté ouvert sans installation | Arrêter le site, vider `src/private/accounts/`, redémarrer : l'écran « Bienvenue » revient |
| `no space left on device` | Disque plein | `df -h /` pour voir la place ; avec Docker : `docker system prune` |
| Docker : erreur de **permission** ou de dossier **en lecture seule** sur `/root/.docker` | Certains hébergeurs protègent `/root` | Taper `export DOCKER_CONFIG=$PWD/.dockercfg` avant les commandes `docker` (les scripts `*.sh` le font déjà) |
| Le journal montre une **erreur de construction** | Un fichier du contenu est invalide (souvent après une modification à la main) | Le message indique le fichier et le champ : le corriger, ou restaurer une sauvegarde |

---

## Pour aller plus loin

### Imprimer des PDF (bulletin d'adhésion, planning des rendez-vous)

Ces fonctions utilisent **Gotenberg**, un petit service qui transforme des
pages en PDF. Deux possibilités :

- **une instance existante** : renseignez son adresse dans l'assistant
  d'installation, ou `GOTENBERG_URL=` dans le `.env` ;
- **avec Docker, sur le même serveur** : ajoutez ce service à la fin de
  `docker-compose.yml`, au même niveau que `web:` :

  ```yaml
    gotenberg:
      image: gotenberg/gotenberg:8
      restart: unless-stopped
  ```

  puis `GOTENBERG_URL=http://gotenberg:3000` dans le `.env` et
  `docker compose up -d --force-recreate`.

Sans Gotenberg, les boutons d'impression n'apparaissent simplement pas.
Détails : [bulletin-pdf.md](bulletin-pdf.md).

### Plusieurs sites sur le même serveur

Un dossier par site, chacun avec son `.env`. Chaque site doit avoir son
propre port : avec Docker, changer dans `docker-compose.yml` le
`container_name` et le premier nombre de `127.0.0.1:4321:4321` (par exemple
`4322`) ; avec Node.js, ajouter `PORT=4322` au `.env`. Dans nginx,
`proxy_pass` vise alors ce port.

### Servir le site depuis un autre hébergement

Les pages du site sont des fichiers statiques : on peut les recopier
ailleurs après chaque publication (`PUBLISH_HOOK`), voir
[publication.md](publication.md#site-statique-sur-un-autre-hébergement-publish_hook).

### Détails techniques

- Construction du site au démarrage, versions et mises à jour : [mise-a-jour.md](mise-a-jour.md).
- Publication depuis l'Espace Admin : [publication.md](publication.md).
- Variables du `.env` : `.env.example` (commenté) et [api.md](api.md#variables-denvironnement).
- Construction de l'image et publication des versions (mainteneur) : [ci.md](ci.md).
- Ce que contient l'image Docker : tout le code et ses dépendances, **sans
  site construit** (il dépend de votre contenu et de votre `SITE_URL`) ;
  les volumes `./src/private`, `./src/content` et `./.releases` (versions
  construites, pour une bascule rapide) sont gardés d'une version à l'autre.
