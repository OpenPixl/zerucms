# syntax=docker/dockerfile:1

# Image complète du site : `docker run -p 8080:4321 -v zerucms:/app/data
# ghcr.io/openpixl/zerucms` suffit (serveur, NAS…). Au premier démarrage, le
# site de démonstration est construit, puis l'adresse du site ouvre l'écran
# « Bienvenue » (création du compte) et l'assistant d'installation.
# Tout ce qui est propre au site vit dans le volume /app/data (contenu,
# extensions, comptes, sauvegardes, versions construites) : cf.
# scripts/docker-entrypoint.sh et docs/deploiement.md (partie F).

# ─────────────────────────────────────────────────────────────
# Étape 1 — dépendances (dont les outils de build) + sources
# ─────────────────────────────────────────────────────────────
FROM node:22-slim AS build
WORKDIR /app

# Couche cachée tant que package*.json ne change pas
COPY package.json package-lock.json ./
RUN npm ci

# Sources. Pas de `npm run build` ici : l'image est la même pour toutes les
# associations, le site est construit AU DÉMARRAGE par scripts/start.mjs avec
# le contenu (volume) et l'adresse (SITE_URL) du déploiement, puis seulement
# quand l'un d'eux ou la version change (cf. docs/mise-a-jour.md).
COPY . .
# Contenu de démonstration copié par `npm ci` (postinstall) : jamais dans l'image,
# il est installé dans le volume au premier démarrage.
RUN find src/content -mindepth 1 ! -name README.md -exec rm -rf {} + \
 && chmod +x scripts/docker-entrypoint.sh

# ─────────────────────────────────────────────────────────────
# Étape 2 — runtime : n'embarque que ce qu'il faut pour servir
# ─────────────────────────────────────────────────────────────
FROM node:22-slim AS runtime
WORKDIR /app

# tini en PID 1 : relaie les signaux d'arrêt à Node et ramasse les processus
# orphelins (builds de publication), même lancé sans `--init` (NAS, Portainer…).
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini \
 && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
# Indispensable en conteneur : écouter sur toutes les interfaces
ENV HOST=0.0.0.0
ENV PORT=4321
# Données du site (un seul volume, cf. scripts/docker-entrypoint.sh)
ENV DATA_DIR=/app/data
# tini : pas d'avertissement quand `--init` / `init: true` en ajoute un autre devant
ENV TINI_SUBREAPER=1
# Pas de télémétrie Astro pendant les constructions sur le serveur
ENV ASTRO_TELEMETRY_DISABLED=1

# Tout le projet : les sources ET les outils de build (node_modules complet).
# Indispensable pour publier depuis l'Espace Admin : le conteneur reconstruit
# lui-même le site (cf. docs/publication.md).
COPY --from=build /app ./

# Sans `-v`, Docker crée quand même un volume : rien n'est perdu au
# remplacement du conteneur tant que ce volume est gardé.
VOLUME ["/app/data"]

EXPOSE 4321

# Serveur à l'écoute (y compris pendant la première construction : page
# « Préparation du site »). Premier démarrage long sur un petit NAS / Raspberry Pi.
HEALTHCHECK --interval=30s --timeout=5s --start-period=2m --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4321)+'/__maintenance').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

LABEL org.opencontainers.image.title="ZeruCMS" \
      org.opencontainers.image.description="Site et Espace Admin pour associations et indépendants (Astro + Node), prêt à l'emploi" \
      org.opencontainers.image.source="https://github.com/OpenPixl/zerucms"

ENTRYPOINT ["/usr/bin/tini", "--", "/app/scripts/docker-entrypoint.sh"]

# Construit le site si besoin, puis lance le serveur @astrojs/node (standalone :
# il sert AUSSI les fichiers statiques de dist/client).
CMD ["node", "scripts/start.mjs"]
