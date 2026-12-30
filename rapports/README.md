# Rapports d'audit

Ce dossier regroupe les sorties d'audit. Git les ignore par défaut ; seuls l'index
et quelques livrables ajoutés explicitement sont versionnés.

## Cartes.gouv.fr

- **16 décembre 2026 — échantillon public** : [rapport brut](sites/cartesgouv-2026-12-16-echantillon-public/rgaa-report.html),
  [synthèse HTML locale](sites/cartesgouv-2026-12-16-echantillon-public/rapport-complet.html),
  [grille d'audit CSV locale](sites/cartesgouv-2026-12-16-echantillon-public/grille-audit-rgaa.csv),
  [grille d'audit interactive locale](sites/cartesgouv-2026-12-16-echantillon-public/grille-audit-rgaa.html).
- **11 décembre 2026 — parcours archivés** : [public bureau](archives/cartesgouv-2026-12-11-parcours/public-bureau/),
  [public mobile](archives/cartesgouv-2026-12-11-parcours/public-mobile/),
  [connecté bureau](archives/cartesgouv-2026-12-11-parcours/connecte-bureau/),
  [connecté mobile](archives/cartesgouv-2026-12-11-parcours/connecte-mobile/). Ces dossiers sont locaux.
- **Constats pour l'équipe de développement** : [livrable et rapports bruts bureau/mobile](../dev-cartes.gouv/README.md).

## Où ranger un rapport

| Dossier | Contenu | Produit par |
| --- | --- | --- |
| `plateformes/<nom>/` | Audit de chaque plateforme IGN et partenaire (`rgaa-report.html` / `.json`, `captures/`) | `scripts/audits-plateformes.sh [nom …]` |
| `synthese/` | Rapports transverses : `rapport-rgaa-global[-critiques\|-ia].html/.pdf`, `comparaison-declarations.html/.pdf`, comparaisons avec des audits manuels | `node scripts/rapport-global.mjs [--critiques \| --ia]`, `node scripts/comparaison-declarations.mjs` |
| `rgaa-report/` | Dernier audit lancé sans `--output` (sortie par défaut de la CLI, de la GitHub Action et des CI du dépôt), écrasé à chaque exécution | `node bin/rgaa-ci.js --url …` |
| `sites/<site>-<date>/` | Audits ponctuels : rapport brut, synthèse HTML/PDF, captures, plan d'actions et grille d'audit CSV et HTML, selon les sorties générées | `node bin/rgaa-ci.js … --output rapports/sites/<site>-<date>` puis `node scripts/rapport-plateforme.mjs rapports/sites/<site>-<date>` |
| `archives/` | Anciennes exécutions conservées pour comparaison | — |

Pour conserver un audit ponctuel, passer `--output rapports/sites/<site>-<date>` plutôt que de laisser `rgaa-report/` être écrasé à l'exécution suivante.
