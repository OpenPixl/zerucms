#!/bin/sh
# Point d'entrée de l'image Docker (avant `CMD`, ou toute commande lancée
# dans le conteneur : `docker compose run web npm run build`…).
#
# Un seul volume suffit : `/app/data` (DATA_DIR). Ce qui doit survivre au
# remplacement du conteneur y est rangé, par des liens symboliques :
#
#   /app/src/content  → /app/data/contenu      (contenu du site)
#   /app/extensions   → /app/data/extensions   (extensions installées)
#   /app/.releases    → /app/data/releases     (versions construites)
#
# Un dossier déjà monté à part (ancien docker-compose.yml : ./src/content,
# ./extensions, ./.releases) est laissé tel quel. Les versions construites
# restent sous /app : `dist/server/entry.mjs` y retrouve `node_modules`.
set -eu

DATA_DIR="${DATA_DIR:-/app/data}"
mkdir -p "$DATA_DIR"

# Dossier monté (volume, dossier de l'hôte) : périphérique différent de son parent.
monte() {
	[ "$(stat -c %d "$1")" != "$(stat -c %d "$(dirname "$1")")" ]
}

# Dossier sans autre fichier que des README (ceux de l'image).
vide() {
	[ -z "$(find "$1" -mindepth 1 ! -name README.md -print -quit)" ]
}

relier() {
	chemin="/app/$1"
	cible="$DATA_DIR/$2"
	if [ -L "$chemin" ]; then
		mkdir -p "$cible"
		return
	fi
	if [ -d "$chemin" ]; then
		if monte "$chemin"; then return; fi
		if ! vide "$chemin"; then
			echo "[conteneur] $chemin contient des fichiers : laissé en place (non conservé si le conteneur est remplacé)." >&2
			return
		fi
		mkdir -p "$cible"
		# Guide des éditeurs (README.md de l'image) : recopié s'il manque.
		if [ -f "$chemin/README.md" ] && [ ! -e "$cible/README.md" ]; then cp "$chemin/README.md" "$cible/"; fi
		rm -rf "$chemin"
	fi
	mkdir -p "$cible"
	ln -s "$cible" "$chemin"
}

relier src/content contenu
relier extensions extensions
relier .releases releases

exec "$@"
