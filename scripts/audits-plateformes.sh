#!/usr/bin/env bash
# Lance l'audit rgaa-ci (axe + checks maison + IA) sur chaque plateforme, sortie dans rapports/plateformes/<nom>/.
# Pré-requis : .env avec ANTHROPIC_API_KEY. Usage : scripts/audits-plateformes.sh [nom ...]
set -u
cd "$(dirname "$0")/.."
set -a; source .env; set +a
export NODE_USE_ENV_PROXY=1   # le fetch natif Node ignore http_proxy sinon

ORDRE=(geoportail-urbanisme adresse mondiagartif cartesgouv cartosp planification observatoire-foret ign geoportail geodesie remonterletemps geodata-paris boutique macarte validateur-demo validateur-tri api-dscr observatoire-sols cartofob espace-revendeurs edugeo api-carto ovacarte naviforest espace-collaboratif remonterletemps-corse remonterletemps-mayotte)
[[ $# -gt 0 ]] && ORDRE=("$@")

for nom in "${ORDRE[@]}"; do
  config="configs/plateformes/$nom.json"
  if [[ ! -f "$config" ]]; then
    echo "Configuration introuvable pour la plateforme '$nom' : $config" >&2
    exit 2
  fi
  echo "################ $nom → rapports/plateformes/$nom/"
  node bin/rgaa-ci.js --config "$config" --output "rapports/plateformes/$nom"
  echo "→ $nom terminé (code $?)"
done
