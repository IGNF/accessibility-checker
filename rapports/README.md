# Rapports d'audit

Tous les rapports produits avec rgaa-ci sont regroupés ici. Seul ce fichier est versionné (voir `.gitignore`).

| Dossier | Contenu | Produit par |
| --- | --- | --- |
| `plateformes/<nom>/` | Audit de chaque plateforme IGN et partenaire (`rgaa-report.html` / `.json`, `captures/`) | `scripts/audits-plateformes.sh [nom …]` |
| `synthese/` | Rapports transverses : `rapport-rgaa-global[-critiques\|-ia].html/.pdf`, `comparaison-declarations.html/.pdf`, comparaisons avec des audits manuels | `node scripts/rapport-global.mjs [--critiques \| --ia]`, `node scripts/comparaison-declarations.mjs` |
| `rgaa-report/` | Dernier audit lancé sans `--output` (sortie par défaut de la CLI, de la GitHub Action et des CI du dépôt), écrasé à chaque exécution | `node bin/rgaa-ci.js --url …` |
| `sites/<site>-<date>/` | Audits ponctuels livrés (rapport complet HTML/PDF, captures, configuration, journal, archive ZIP) | `node bin/rgaa-ci.js … --output rapports/sites/<site>-<date>` puis `node scripts/rapport-plateforme.mjs` |
| `archives/` | Anciennes exécutions conservées pour comparaison | — |

Pour conserver un audit ponctuel, passer `--output rapports/sites/<site>-<date>` plutôt que de laisser `rgaa-report/` être écrasé à l'exécution suivante.
