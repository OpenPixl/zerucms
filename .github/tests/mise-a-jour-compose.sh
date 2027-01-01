#!/usr/bin/env bash
# Site installé avec le docker-compose.yml du modèle (dossiers montés à part),
# comme un serveur d'avant la 0.5.41 : données privées dans ./data.
#   1. ./update.sh range ./data dans ./src/private, comptes et site intacts
#   2. bouton « Mettre à jour » : 0.9.1 → 0.9.2, src/content à sa place
#   3. contenu modifié depuis l'Espace Admin : écrit dans ./src/content du serveur
#   4. conteneur recréé : toujours en 0.9.2
#   5. ./update.sh v0.9.1 : retour à une version plus ancienne que celle du bouton,
#      site hors ligne (maintenance manuelle) compris
# Usage : .github/tests/mise-a-jour-compose.sh   (Docker, curl, node, git)
set -euo pipefail
cd "$(dirname "$0")/../.."

PORT=${PORT:-4398}
NOM=zerucms-test-compose
export UPDATE_REPO=test/zerucms-compose UPDATE_PORT=$PORT
IMAGE=ghcr.io/$UPDATE_REPO
BASE=http://localhost:$PORT
T=$(mktemp -d)
SITE=$T/site
nettoyer() {
	code=$?
	[ $code = 0 ] || docker logs --tail 150 $NOM 2>&1 || true
	docker rm -f $NOM >/dev/null 2>&1 || true
	# Fichiers écrits par le conteneur (root).
	docker run --rm --entrypoint sh -v "$T:/t" $IMAGE:0.9.1 -c 'rm -rf /t/site' >/dev/null 2>&1 || true
	docker network rm site_default >/dev/null 2>&1 || true
	docker image rm $IMAGE:0.9.1 >/dev/null 2>&1 || true
	rm -rf "$T"
}
trap nettoyer EXIT
echec() { echo "✗ $*" >&2; [ -z "${GITHUB_ACTIONS:-}" ] || echo "::error::$*"; exit 1; }
trap 'echec "commande en échec, ligne $LINENO : $BASH_COMMAND"' ERR
ok() { echo "✓ $*"; }

fabriquer() { # version
	local d="$T/zerucms-$1"
	mkdir "$d"
	git ls-files -co --exclude-standard -z | xargs -0 tar -c --ignore-failed-read 2>/dev/null | tar -x -C "$d"
	node -e "for (const f of ['package.json','package-lock.json']) { const p='$d/'+f, j=JSON.parse(require('fs').readFileSync(p)); j.version='$1'; if (j.packages) j.packages[''].version='$1'; require('fs').writeFileSync(p, JSON.stringify(j, null, 2)+'\n'); }"
}
mkdir "$T/archives"
fabriquer 0.9.1
fabriquer 0.9.2
tar -czf "$T/archives/v0.9.2.tar.gz" -C "$T" zerucms-0.9.2
docker build -q -t $IMAGE:0.9.1 "$T/zerucms-0.9.1"

# ── Serveur d'avant la 0.5.41 ───────────────────────────────────────────────
mkdir -p "$SITE/data" "$SITE/src/content" "$SITE/extensions" "$SITE/.releases"
cp update.sh sauvegarde.sh restauration.sh auth-user.sh "$SITE/"
sed -e 's#\./src/private:/app/data#./data:/app/data#' -e "s#127.0.0.1:4321:#127.0.0.1:$PORT:#" \
	-e "s#container_name: .*#container_name: $NOM#" -e "s#image: ghcr.io/openpixl/zerucms:#image: $IMAGE:#" \
	-e "s#^    volumes:#    volumes:\n      - $T/archives:/archives:ro#" docker-compose.yml > "$SITE/docker-compose.yml"
grep -q '\./data:/app/data' "$SITE/docker-compose.yml"
printf 'SITE_URL=%s\nNUMERIK_VERSION=0.9.1\nUPDATE_ARCHIVES=/archives\n' "$BASE" > "$SITE/.env"
cd "$SITE"

api() { curl -sS -b "$T/cookies" -c "$T/cookies" -H "Origin: $BASE" -H 'Content-Type: application/json' "$@"; }
champ() { node -e "let s='';process.stdin.on('data',(d)=>s+=d).on('end',()=>{let v;try{v=JSON.parse(s)}catch{};console.log(($1)??'')})"; }
attendre() { # site prêt, hors maintenance
	for _ in $(seq 1 200); do
		[ "$(curl -s "$BASE/__maintenance" | champ v?.etat)" = aucune ] && return 0
		sleep 2
	done
	echec "le site n'est pas revenu"
}
connecter() { api -d '{"login":"test","password":"mot-de-passe-de-test-1"}' -o /dev/null -w '%{http_code}' "$BASE/api/auth/login"; }
version_servie() {
	local e; e=$(api "$BASE/api/admin/mise-a-jour")
	[ "$(champ v?.mode <<<"$e")" = image ] || echec "bouton attendu : $e"
	[ "$(champ v?.version?.current <<<"$e")" = "$1" ] || echec "version $1 attendue : $e"
	[ "$(curl -s -b numerik_connecte=1 -o /dev/null -w '%{http_code}' "$BASE/")" = 200 ] || echec "l'accueil ne répond pas"
}

docker compose up -d --no-build web
attendre
api -d '{"fullname":"Test","login":"test","password":"mot-de-passe-de-test-1","confirmation":"mot-de-passe-de-test-1"}' "$BASE/api/auth/premier-compte" >/dev/null
[ -d data/accounts ] || echec "compte attendu dans ./data"
version_servie 0.9.1
ok "site en 0.9.1, données dans ./data, bouton proposé"

./update.sh v0.9.1 --docker --no-pull
[ ! -e data ] || echec "./data existe encore"
[ -d src/private/accounts ] || echec "comptes absents de src/private"
[ "$(stat -c %a src/private)" = 700 ] || echec "droits de src/private : $(stat -c %a src/private)"
grep -q '^ *- \./src/private:/app/data$' docker-compose.yml || echec "docker-compose.yml non modifié"
attendre
[ "$(connecter)" = 200 ] || echec "connexion impossible après le déplacement"
version_servie 0.9.1
./update.sh v0.9.1 --docker --no-pull | grep -q "Déjà en version" || echec "seconde fois : rien à faire attendu"
ok "./data rangé dans ./src/private, compte retrouvé"

reponse=$(api -d '{"version":"0.9.2","confirm":"0.9.2"}' "$BASE/api/admin/mise-a-jour")
[ "$(champ v?.ok <<<"$reponse")" = true ] || echec "mise à jour refusée : $reponse"
sleep 2
attendre
version_servie 0.9.2
[ -f src/content/association.yaml ] && [ ! -L src/content ] && [ ! -e data ] || echec "dossiers du serveur déplacés"
ok "0.9.1 → 0.9.2 par le bouton, dossiers du serveur à leur place"

reponse=$(api -d '{"annonce":{"title":"Essai du volume","message":"Texte","startDate":"2020-01-01","endDate":"2099-01-01","tone":"info","icon":"fa-bullhorn"}}' "$BASE/api/admin/annonces")
grep -q "Essai du volume" src/content/annonces.yaml || echec "annonce absente de ./src/content : $reponse"
publication=""
for _ in $(seq 1 120); do
	publication=$(api "$BASE/api/admin/annonces" 2>/dev/null | champ v?.status?.state || true)
	[ "$publication" != succeeded ] || break
	sleep 2
done
[ "$publication" = succeeded ] || echec "publication : « $publication »"
attendre
version_servie 0.9.2
ok "contenu publié par la 0.9.2, écrit dans ./src/content"

docker compose up -d --no-build --force-recreate web
sleep 2
attendre
version_servie 0.9.2
ok "conteneur recréé : toujours en 0.9.2"

reponse=$(api -X PUT -d '{"actif":true,"message":"Fermé"}' "$BASE/api/admin/maintenance")
[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/")" = 503 ] || echec "site hors ligne attendu : $reponse"
./update.sh v0.9.1 --docker --no-pull
version_servie 0.9.1
[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/")" = 503 ] || echec "le site devait rester hors ligne"
docker exec $NOM sh -c 'test ! -e /app/data/modele/0.9.2 && test ! -e /app/data/modele.avant' || echec "version du bouton encore là"
ok "./update.sh v0.9.1 : retour en arrière, site resté hors ligne"
