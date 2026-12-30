#!/usr/bin/env bash
# Mise à jour d'une image Docker seule par le bouton de l'Espace Admin
# (scripts/versions-image.mjs, miseAJourImage() de scripts/update.mjs).
# Versions fabriquées à partir du code du dossier courant :
#   0.9.1 image de départ    0.9.2 mise à jour réussie
#   0.9.3 ne se construit pas    0.9.4 se construit mais ne démarre pas
#   0.9.5 image plus récente que le volume
# Usage : .github/tests/mise-a-jour-image-seule.sh   (Docker, curl, node, git)
#         RAPIDE=1 … : droits et mise à jour réussie seulement (~1 min)
set -euo pipefail
cd "$(dirname "$0")/../.."

PORT=${PORT:-4399}
NOM=zerucms-test-maj
IMAGE=zerucms-test-maj
BASE=http://localhost:$PORT
T=$(mktemp -d)
nettoyer() {
	code=$?
	[ $code = 0 ] || docker logs --tail 150 $NOM 2>&1 || true
	docker rm -f $NOM >/dev/null 2>&1 || true
	docker volume rm $NOM >/dev/null 2>&1 || true
	docker image rm $IMAGE:0.9.1 $IMAGE:0.9.5 >/dev/null 2>&1 || true
	rm -rf "$T"
}
trap nettoyer EXIT
# GITHUB_ACTIONS : raison affichée dans le résumé de la CI, sans ouvrir le journal.
echec() { echo "✗ $*" >&2; [ -z "${GITHUB_ACTIONS:-}" ] || echo "::error::$*"; exit 1; }
trap 'echec "commande en échec, ligne $LINENO : $BASH_COMMAND"' ERR
# Le texte est lu en entier avant la recherche : avec `pipefail`, `… | grep -q`
# échoue parfois à tort (grep ferme le tube avant la fin de l'écriture).
contient() { local texte; texte=$(cat); [[ "$texte" == *"$1"* ]]; }
ok() { echo "✓ $*"; }

# ── Versions ────────────────────────────────────────────────────────────────
mkdir "$T/archives"
fabriquer() { # version
	local d="$T/zerucms-$1"
	mkdir "$d"
	git ls-files -co --exclude-standard -z | xargs -0 tar -c --ignore-failed-read 2>/dev/null | tar -x -C "$d"
	node -e "for (const f of ['package.json','package-lock.json']) { const p='$d/'+f, j=JSON.parse(require('fs').readFileSync(p)); j.version='$1'; if (j.packages) j.packages[''].version='$1'; require('fs').writeFileSync(p, JSON.stringify(j, null, 2)+'\n'); }"
}
archiver() { tar -czf "$T/archives/v$1.tar.gz" -C "$T" "zerucms-$1"; }
fabriquer 0.9.1
fabriquer 0.9.5
fabriquer 0.9.2; archiver 0.9.2
fabriquer 0.9.3; echo "export const casse = ;" >> "$T/zerucms-0.9.3/src/lib/association.ts"; archiver 0.9.3
fabriquer 0.9.4; sed -i "s/^const root = /throw new Error('version de test qui ne démarre pas');\n&/" "$T/zerucms-0.9.4/scripts/serveur.mjs"; archiver 0.9.4
docker build -q -t $IMAGE:0.9.1 "$T/zerucms-0.9.1"
[ -n "${RAPIDE:-}" ] || docker build -q -t $IMAGE:0.9.5 "$T/zerucms-0.9.5"

# ── Outils ──────────────────────────────────────────────────────────────────
lancer() { # version de l'image
	docker rm -f $NOM >/dev/null 2>&1 || true
	docker run -d --name $NOM -p "$PORT:4321" -v $NOM:/app/data -v "$T/archives:/archives:ro" -e UPDATE_ARCHIVES=/archives $IMAGE:"$1" >/dev/null
}
api() { curl -sS -b "$T/cookies" -c "$T/cookies" -H "Origin: $BASE" -H 'Content-Type: application/json' "$@"; }
champ() { node -e "let s='';process.stdin.on('data',(d)=>s+=d).on('end',()=>{let v;try{v=JSON.parse(s)}catch{};console.log(($1)??'')})"; }
attendre() { # site prêt, hors maintenance
	for _ in $(seq 1 200); do
		[ "$(curl -s "$BASE/__maintenance" | champ v?.etat)" = aucune ] && return 0
		sleep 3
	done
	echec "le site n'est pas revenu"
}
etat() { api "$BASE/api/admin/mise-a-jour"; }
mettre_a_jour() { # version → attend la fin
	local reponse; reponse=$(api -d "{\"version\":\"$1\",\"confirm\":\"$1\"}" "$BASE/api/admin/mise-a-jour")
	[ "$(champ v?.ok <<<"$reponse")" = true ] || echec "mise à jour vers $1 refusée : $reponse"
	sleep 2
	attendre
}
verifier() { # version servie, résultat du dernier essai
	local e; e=$(etat)
	[ "$(champ v?.mode <<<"$e")" = image ] || echec "mode « image » attendu : $e"
	[ "$(champ v?.version?.current <<<"$e")" = "$1" ] || echec "version $1 attendue : $e"
	[ "$(champ v?.dernier?.etat <<<"$e")" = "$2" ] || echec "résultat « $2 » attendu : $e"
	[ "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/")" = 200 ] || echec "l'accueil ne répond pas"
	champ v?.dernier?.message <<<"$e"
}
sauvegardes() { docker exec $NOM sh -c 'ls /app/data/sauvegardes 2>/dev/null | wc -l'; }

# ── Scénario ────────────────────────────────────────────────────────────────
lancer 0.9.1
attendre
api -d '{"fullname":"Test","login":"test","password":"mot-de-passe-de-test-1","confirmation":"mot-de-passe-de-test-1"}' "$BASE/api/auth/premier-compte" >/dev/null
verifier 0.9.1 ""
[ "$(sauvegardes)" = 0 ] || echec "site neuf : aucune sauvegarde attendue"
ok "image 0.9.1 en ligne"

# Droits : refusée à la rédaction, ouverte au bureau (qui fait la suite du test).
MDP=mot-de-passe-de-test-2
connecter() { api -d "{\"login\":\"$1\",\"password\":\"$MDP\"}" "$BASE/api/auth/login" >/dev/null; }
for compte in redaction:redacteur bureau:admin; do
	api -d "{\"login\":\"${compte%:*}\",\"fullname\":\"Compte ${compte%:*}\",\"groups\":[\"${compte#*:}\"],\"password\":\"$MDP\"}" "$BASE/api/admin/comptes" >/dev/null
done
connecter redaction
[ "$(api -o /dev/null -w '%{http_code}' -d '{"version":"0.9.2","confirm":"0.9.2"}' "$BASE/api/admin/mise-a-jour")" = 403 ] || echec "la rédaction ne doit pas pouvoir mettre à jour"
connecter bureau
ok "mise à jour refusée à la rédaction, bureau connecté"

mettre_a_jour 0.9.2
verifier 0.9.2 reussie
[ "$(sauvegardes)" = 1 ] || echec "une sauvegarde (et une seule) attendue"
docker logs $NOM 2>&1 | contient "version déjà construite" || echec "la version aurait dû être déjà construite"
ok "0.9.1 → 0.9.2 par le bouton (compte du bureau), sans recréer le conteneur"
[ -z "${RAPIDE:-}" ] || exit 0

lancer 0.9.1
attendre
verifier 0.9.2 reussie
docker exec $NOM node dist/cli/auth-user.mjs list | contient test || echec "commande des comptes indisponible"
if docker logs $NOM 2>&1 | contient "construction du site"; then echec "reconstruit pour rien"; fi
ok "conteneur recréé sur l'ancienne image : toujours en 0.9.2"

mettre_a_jour 0.9.3
verifier 0.9.2 echec
docker exec $NOM test ! -e /app/data/modele/0.9.3 || echec "restes de la 0.9.3"
ok "0.9.3 ne se construit pas : site inchangé"

mettre_a_jour 0.9.4
verifier 0.9.2 echec
docker exec $NOM test ! -e /app/data/modele/0.9.4 || echec "restes de la 0.9.4"
ok "0.9.4 ne démarre pas : retour automatique à la 0.9.2"

avant=$(sauvegardes)
lancer 0.9.5
attendre
verifier 0.9.5 echec
[ "$(sauvegardes)" = $((avant + 1)) ] || echec "sauvegarde attendue avant la nouvelle image"
# Ménage fait par le superviseur une fois le site en ligne (~500 Mo à effacer).
for _ in $(seq 60); do docker exec $NOM test -e /app/data/modele/0.9.2 || break; sleep 1; done
docker exec $NOM test ! -e /app/data/modele/0.9.2 || echec "0.9.2 aurait dû être supprimée du volume"
ok "image 0.9.5 plus récente : elle reprend la main, contenu sauvegardé avant"
