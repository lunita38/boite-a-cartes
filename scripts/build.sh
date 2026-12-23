#!/bin/sh
# Chaque carte est isolée dans sa propre fonction (pas de conflit de noms).
# Assemble src/*.js en un seul fichier boite-a-cartes.js (version lue dans package.json).
set -e
cd "$(dirname "$0")/.."
V=$(jq -r .version package.json)
{
  echo "/* boite-a-cartes $V — fichier généré par scripts/build.sh, ne pas modifier à la main */"
  echo "window.BOITE_A_CARTES_VERSION = \"$V\";"
  for f in src/*.js; do
    echo ""
    echo "/* ===== $(basename "$f") ===== */"
    echo "(() => {"
    cat "$f"
    echo ""
    echo "})();"
  done
} > boite-a-cartes.js
echo "boite-a-cartes.js $V généré"
