# Défauts d'accessibilité relevés sur cartes.gouv.fr — rapport pour l'équipe de développement

Rapport du 11/12/2026, produit par `rgaa-ci` (axe-core piloté par Cypress, référentiel RGAA 4.1) à partir des
parcours [exemples/parcours-cartesgouv.json](../exemples/parcours-cartesgouv.json), joués en **bureau (1280×720)** et
en **mobile (390×844)**. Ce dossier est séparé des autres audits : les rapports bruts (HTML, JSON, captures) sont dans
[rapports-bruts/](./rapports-bruts/).

## À lire avant

- Il s'agit de **tests automatiques** : ils prouvent un échec, pas la conformité. Une page sans défaut relevé n'est pas
  « conforme RGAA ».
- Les défauts viennent de **trois composants réutilisés**, donc quelques corrections suffisent :
  **SDK Géoportail** (classes `GP…`, `fr-tabs`), **geonetwork-ui** (`gn-ui-…`, `mat-…`, Angular Material) et
  **Notivue** (notifications). Corrigés une fois, ils disparaissent de plusieurs pages.
- Les chiffres sont des **occurrences** (éléments fautifs). Quand bureau et mobile diffèrent, les deux sont donnés.
- Les captures citées (`captures/…`) sont dans `rapports-bruts/bureau/` (sauf mention « mobile »).

## Synthèse

| Priorité | Défaut | RGAA | Occurrences | Composant |
|---|---|---|---|---|
| 1 | Rôles ARIA invalides / onglets mal construits (catalogue) | 8.2 | 21 | SDK Géoportail |
| 2 | Boutons sans nom accessible | 7.1 | 2 à 20 | geonetwork-ui |
| 3 | Champs sans étiquette (cases du catalogue, zones de texte des fiches) | 11.1 | 5 à 8 | SDK Géoportail, geonetwork-ui |
| 4 | Contraste de couleurs insuffisant | 3.2 | 4 à 20 | geonetwork-ui, Notivue |
| 5 | Attributs ARIA invalides (`aria-owns`, onglet sans nom) | 8.2, 7.1 | 3 | geonetwork-ui |
| 6 | Identifiant dupliqué | 8.2 | 2 | SDK Géoportail |
| 7 | Structure des titres (`h1` absent, ordre, titre vide) | 9.1 | 1 par page | divers |

## 1. Catalogue de cartes — onglets et rôles ARIA invalides (critique, RGAA 8.2)

Parcours : visualiseur → « Catalogue de cartes » → onglet « Toutes les cartes ». Même résultat en bureau et en mobile.

| Règle axe | Occ. | Élément | Problème |
|---|---|---|---|
| `aria-roles` | 18 | `<input type="radio" role="radio-inline-section" …>` (ex. `#radio-inline_80900460`) | `role="radio-inline-section"` n'existe pas dans WAI-ARIA |
| `aria-allowed-attr` | 2 | `<button id="tabbutton-0_base" role="tabbutton" aria-selected="true" …>` | `role="tabbutton"` n'existe pas ; `aria-selected` n'y est pas autorisé |
| `aria-required-children` | 1 | `<ul class="GPtabsList fr-tabs__list" role="tablist" aria-label="presentation">` | un `tablist` doit contenir des éléments `role="tab"` |

Pistes : utiliser `role="tab"` sur les boutons d'onglets et retirer les rôles inventés sur les `input` radio (le rôle
natif suffit). Le libellé `aria-label="presentation"` n'est pas un nom utile pour la liste d'onglets.

Captures : [019-aria-allowed-attr](rapports-bruts/bureau/captures/019-aria-allowed-attr.png),
[021-aria-required-children](rapports-bruts/bureau/captures/021-aria-required-children.png),
[042-aria-roles](rapports-bruts/bureau/captures/042-aria-roles.png).

## 2. Boutons sans nom accessible (critique, RGAA 7.1)

| Où | Occ. | Élément |
|---|---|---|
| Recherche de données (champ de recherche) | 4 en bureau, 2 en mobile | `<button class="-translate-y-1/2 absolute … gn-ui-btn-primary h-8 … w-8">` (bouton à icône) |
| Fiches BD ORTHO / BD TOPO (barre `.nav-hub-top`) | 20 (BD ORTHO), 12 à 20 (BD TOPO) | `<button type="button" class="gn-ui-btn-outline">` sans texte |

Piste : ajouter un `aria-label` (ou un texte masqué visuellement) à chaque bouton d'icône. Un seul correctif dans le
composant `gn-ui-btn-*` traiterait toutes les occurrences.

Captures : [001-button-name](rapports-bruts/bureau/captures/001-button-name.png),
[046-button-name](rapports-bruts/bureau/captures/046-button-name.png),
[069-button-name](rapports-bruts/bureau/captures/069-button-name.png).

## 3. Champs sans étiquette (critique, RGAA 11.1)

| Où | Occ. | Élément |
|---|---|---|
| Catalogue de cartes | 7 en bureau, 8 en mobile | cases à cocher `<input class="fr-input" name="checkboxes-base" id="checkboxes-base-0_…" type="checkbox">` |
| Fiches BD ORTHO / BD TOPO | 5 par fiche | `<textarea readonly class="… opacity-50 …">` |

Piste : associer un `<label for>` ou un `aria-label` à chaque champ, y compris ceux en lecture seule.

Capture : [064-label](rapports-bruts/bureau/captures/064-label.png) (zone de texte des fiches).

## 4. Contraste de couleurs insuffisant (sérieux, RGAA 3.2)

| Où | Occ. | Mesure |
|---|---|---|
| Fiche BD ORTHO, `<textarea readonly … opacity-50>` | 20 | 2,93:1 (texte `#8d8c91` sur `#f1f0f2`, attendu 4,5:1) |
| Fiche BD TOPO (ex. libellé du bouton « Style ») | 9 en bureau, 20 en mobile | 1,63:1 (texte `#c9c9c9` sur `#fefdff`) |
| Carte intégrée, notification « Gestionnaire de couche » | 4 (mobile) | 1,38:1 (texte `#dbdbdb` sur `#ffffff`) |

Remarques :
- Les zones de texte sont en **lecture seule**, pas désactivées : l'exemption des composants inactifs ne s'applique pas.
  L'`opacity-50` suffit à faire passer le contraste sous 4,5:1.
- La notification de l'embed est transitoire : elle n'apparaît pas à chaque exécution (4 occurrences en mobile, aucune en
  bureau lors de cette exécution). Le défaut n'en est pas moins réel.

Captures : [066-color-contrast](rapports-bruts/bureau/captures/066-color-contrast.png),
[092-color-contrast (mobile)](rapports-bruts/mobile/captures/092-color-contrast.png).

## 5. Attributs ARIA invalides sur les fiches (RGAA 8.2 et 7.1)

| Règle axe | Occ. | Élément | Problème |
|---|---|---|---|
| `aria-valid-attr-value` (critique) | 2 | `<gn-ui-button title="Source de données" aria-owns="source-de-donn-es">` | `aria-owns` référence un identifiant qui n'existe pas dans la page |
| `aria-tab-name` (sérieux) | 1 | `<div role="tab" id="mat-tab-group-0-label-0" …>` | onglet sans nom accessible |

Captures : [044-aria-valid-attr-value](rapports-bruts/bureau/captures/044-aria-valid-attr-value.png),
[065-aria-tab-name](rapports-bruts/bureau/captures/065-aria-tab-name.png).

## 6. Identifiant dupliqué — outil de mesure (modéré, RGAA 8.2)

`<input id="GPopacityValueDiv_ID_1-2" type="range" aria-label="Opacité">` : l'identifiant apparaît 2 fois dans la page
(2 occurrences). Des identifiants uniques sont nécessaires pour que les étiquettes et références ARIA pointent le bon
élément.

## 7. Structure des titres (RGAA 9.1)

| Règle axe | Gravité | Où | Constat |
|---|---|---|---|
| `page-has-heading-one` | modéré | visualiseur (page carte) | aucun `<h1>` dans la page |
| `heading-order` | modéré | recherche de données, fiches | niveau de titre sauté (ex. `<h4 class="record-card__title">`, `<h4 class="geosdk--legend-layer-label">`) |
| `empty-heading` | mineur | catalogue de cartes | `<h5 style="margin:unset"></h5>` vide |

Capture : [005-heading-order](rapports-bruts/bureau/captures/005-heading-order.png).

## Signalements à confirmer (non retenus comme défauts)

- **Landmarks (règle `region`, RGAA 12.6)** : 13 occurrences sur la recherche de données, issues de la liste de
  suggestions (`#mat-option-0 …`) rendue hors de `main`. C'est une règle de bonne pratique ; le risque de faux positif est
  réel pour une liste de suggestions flottante. À vérifier manuellement avant d'agir.
  Capture : [006-region](rapports-bruts/bureau/captures/006-region.png).
- **`page-has-heading-one`** (§7) : bonne pratique plutôt qu'échec prouvé d'un critère.

## Limites de ce rapport

- Parcours automatisés uniquement : pas de test au clavier, avec lecteur d'écran, ni sur appareil mobile réel (le mobile est
  simulé par la taille de la fenêtre).
- Résultats **légèrement variables d'une exécution à l'autre** sur les fiches de données (contenu chargé tardivement) :
  BD TOPO en bureau a donné entre 30 et 49 occurrences au total selon l'exécution. Les ordres de grandeur ci-dessus sont
  stables ; les chiffres exacts peuvent bouger.
- Les permaliens (ortho + parcellaire, drones, SCAN25), le parcours connecté et la carte intégrée ne révèlent aucun autre
  défaut, hormis la notification de l'embed (§4).
- Seuls les états joués sont analysés : outils de la carte autres que la mesure de distance, annotation, itinéraire,
  isochrone, légende, etc. n'ont pas été explorés.

## Reproduire

```bash
node --env-file=.env bin/rgaa-ci.js --parcours exemples/parcours-cartesgouv.json \
  --viewport 1280x720 --output dev-cartes.gouv/rapports-bruts/bureau
node --env-file=.env bin/rgaa-ci.js --parcours exemples/parcours-cartesgouv.json \
  --viewport 390x844 --output dev-cartes.gouv/rapports-bruts/mobile
```

Les rapports HTML détaillés (règle par règle, avec captures) :
[bureau](rapports-bruts/bureau/rgaa-report.html) · [mobile](rapports-bruts/mobile/rgaa-report.html).
