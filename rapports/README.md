# Rapports d'audit

Ce dossier regroupe les sorties d'audit locales. Seul cet index est versionné.
Ne forcez pas l’ajout des rapports, des grilles remplies ou des captures à Git.

## Cartes.gouv.fr

- **16 décembre 2026 — échantillon public** : rapport brut, synthèse et grilles dans `sites/cartesgouv-2026-12-16-echantillon-public/`.
- **11 décembre 2026 — parcours archivés** : résultats publics et connectés (bureau et mobile) dans `archives/cartesgouv-2026-12-11-parcours/`.
- **Constats pour l'équipe de développement** : livrable et rapports bruts dans `dev-cartes.gouv/`, à la racine du dépôt local.

## Où ranger un rapport

| Dossier | Contenu | Produit par |
| --- | --- | --- |
| `plateformes/<nom>/` | Audit de chaque plateforme IGN et partenaire (`rgaa-report.html` / `.json`, `captures/`) | `scripts/audits-plateformes.sh [nom …]` |
| `synthese/` | Rapports transverses : `rapport-rgaa-global[-critiques\|-ia].html/.pdf`, `comparaison-declarations.html/.pdf`, comparaisons avec des audits manuels | `node scripts/rapport-global.mjs [--critiques \| --ia]`, `node scripts/comparaison-declarations.mjs` |
| `rgaa-report/` | Dernier audit lancé sans `--output` (sortie par défaut de la CLI, de la GitHub Action et des CI du dépôt), écrasé à chaque exécution | `node bin/rgaa-ci.js --url …` |
| `sites/<site>-<date>/` | Audits ponctuels : rapport brut, synthèse HTML/PDF, captures, plan d'actions et grille d'audit CSV et HTML, selon les sorties générées | `node bin/rgaa-ci.js … --output rapports/sites/<site>-<date>` puis `node scripts/rapport-plateforme.mjs rapports/sites/<site>-<date>` |
| `archives/` | Anciennes exécutions conservées pour comparaison | — |

Pour conserver un audit ponctuel, passer `--output rapports/sites/<site>-<date>` plutôt que de laisser `rgaa-report/` être écrasé à l'exécution suivante.
