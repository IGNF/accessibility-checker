# Pistes d'amélioration issues de la comparaison concurrentielle

État au 3 décembre 2026. Cette liste rassemble les écarts et idées relevés en
comparant rgaa-ci à des outils concurrents. Ce sont des pistes à évaluer, pas
des fonctionnalités promises ni un engagement de livraison. Les estimations
d'effort sont indicatives.

**Avancement : 6 pistes réalisées sur 15** — points **2, 4, 5, 8, 11 et 13**. Les trois
premières sont intégrées dans le commit `9e35845`. Toutes les pistes classées
**Faible** sont traitées. Les 9 autres restent à réaliser ou à évaluer ; parmi
elles, les points **3 et 12** sont classés **Faible à moyen**.

## Les 15 pistes

La colonne « Impact sur l'efficacité » est une estimation qualitative, non une
mesure. Elle distingue le gain de **détection** (défauts trouvés, couverture)
du coût en **durée** d'analyse et des gains d'usage (bruit CI, triage, audit).

| # | État | Piste | Exemples concurrents | Compatibilité avec les tests solides | Impact sur l'efficacité de l'outil (estimé) | Effort indicatif |
|---|---|---|---|---|---|---|
| 1 | À faire | Préparer la prise en charge du RGAA 5 et de WCAG 2.2, en attendant la publication officielle et sa note de correspondance. | [ultra11y](https://github.com/SocialGouv/ultra11y), [AccessiKit](https://github.com/yannabadie/accessikit-eaa-rgaa) | Oui, avec une correspondance critère/règle justifiée et validée. | **Détection : élevée** (nouveaux critères WCAG 2.2, ex. taille des cibles). Durée : négligeable. | Fort |
| 2 | **Réalisé** | `--baseline` compare les occurrences par URL, parcours, règle et cible ; `--fail-on-new` limite l'échec CI aux nouvelles violations au-dessus du seuil. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit), [ultra11y](https://github.com/SocialGouv/ultra11y) | Oui. | Détection : nulle. **Bruit CI : fort gain** (seules les nouvelles violations bloquent). Durée : négligeable. | Faible |
| 3 | À faire | Ajouter des formats de sortie pour l'écosystème CI : SARIF, JUnit, CSV ou Markdown. | [eqo](https://github.com/lbframe/eqo), [BALDR](https://github.com/malakoffhumanis/baldr-accessibility-scan), [pa11y-ci](https://github.com/pa11y/pa11y-ci) | Oui, ce sont des formats de rapport. | Détection : nulle. Triage : gain moyen (annotations dans les MR et le code scanning). Durée : négligeable. | Faible à moyen |
| 4 | **Réalisé** | Les résultats `incomplete` de `aria-valid-attr-value` remontent comme vérifications RGAA 8.2 non bloquantes ; une fixture couvre une référence `aria-labelledby` absente. | axe-core | Oui, uniquement en signalement à vérifier. | Détection : faible (+1 signalement 8.2 à vérifier). Durée : négligeable. | Faible |
| 5 | **Réalisé** | axe-core mis à jour de 4.13.0 à 4.14.1. Tests du mapping et des pages de référence réussis ; aucun écart sur les 5 cas ACT de la règle 674b10 (rôles ARIA). | axe-core | Oui, sans modification du mapping RGAA. | Détection : faible (corrections de règles axe). Durée : négligeable. | Faible |
| 6 | À évaluer | Évaluer un second moteur d'accessibilité et mesurer les résultats différentiels avant d'envisager son intégration. | IBM Equal Access | Oui, si les constats incertains restent non bloquants et sont vérifiés. | **Détection : moyenne à élevée** (IBM : 19/30 contre 16/30 sur le banc d'essai). **Durée : forte** (second moteur sur chaque page). | Moyen |
| 7 | À faire | Générer une grille RGAA des 106 critères préremplie avec les constats, en conservant `NT`/« à vérifier » lorsque les tests ne suffisent pas. Ne jamais déduire `C` de l'absence de violation automatisée. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit), [rgaa-source](https://github.com/oussamaLaribi/RGAA), [ultra11y](https://github.com/SocialGouv/ultra11y) | Oui, sous réserve de ne pas surdéclarer la conformité. | Détection : nulle. **Audit humain : fort gain** (grille préremplie). Durée : négligeable. | Moyen |
| 8 | **Réalisé** | Refuser automatiquement les bandeaux de consentement détectés avant l'audit ; privilégier un refus explicite, sans jamais accepter, et permettre la désactivation. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit), BALDR | Oui : seuls les boutons de refus reconnus sont activés ; l'action est rapportée. | **Détection : élevée sur sites réels** (bandeau qui masque ou fausse l'analyse). Durée : faible (recherche DOM et au plus un clic par page). | Faible à moyen |
| 9 | À faire | Ajouter un crawl interne optionnel, avec limites de profondeur/pages, filtrage de périmètre et respect de `robots.txt`. | [attestable](https://github.com/floperrier/attestable), [nr-analysis-cli](https://github.com/Institut-du-Numerique-Responsable/nr-analysis-cli), [rgaa-audit](https://github.com/Stan69000/rgaa-audit) | Neutre pour la solidité des règles ; nécessite des garde-fous de charge et de périmètre. | **Couverture : élevée** (pages non listées). **Durée : forte**, proportionnelle au nombre de pages. | Moyen |
| 10 | À faire | Étendre les simulations : zoom 200 %, espacement du texte, page sans CSS, thème sombre et mesure visuelle du focus après interaction. Présenter les résultats incertains comme des vérifications humaines. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit) | Oui, si les heuristiques restent non bloquantes tant qu'elles ne prouvent pas l'échec. | Détection : moyenne (zoom, espacement, focus). Durée : moyenne à forte (une réanalyse par simulation). | Moyen à fort |
| 11 | **Réalisé** | Choisir Anthropic ou un endpoint compatible OpenAI via `ai.provider` / `ai.endpoint` ou `--ai-provider` / `--ai-endpoint` ; les clés restent des variables d'environnement. | BALDR | Oui, l'IA reste une aide non bloquante et ses sorties restent à vérifier. | Détection : nulle. Coût et confidentialité de l'IA : gain selon le fournisseur. | Faible à moyen |
| 12 | À faire | Publier le CLI sur npm et/ou proposer une image Docker pour simplifier l'installation et l'exécution en CI. | [ultra11y](https://github.com/SocialGouv/ultra11y), [eqo](https://github.com/lbframe/eqo), [pa11y-ci](https://github.com/pa11y/pa11y-ci), BALDR | Oui. | Détection : nulle. **Durée CI : gain** (installation et binaire Cypress prêts). | Faible à moyen |
| 13 | **Réalisé** | Produire des captures annotées des éléments fautifs dans les rapports, pas uniquement des captures de diagnostic sur échec. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit), [ultra11y](https://github.com/SocialGouv/ultra11y) | Oui, comme éléments de preuve, sans remplacer la validation humaine. Le cadre est tracé autour de l'élément sans en modifier les pixels. | Détection : nulle. Triage : gain moyen. Durée et taille des rapports : hausse moyenne. | Moyen |
| 14 | À évaluer | Étudier une analyse statique du code source, avec localisation des lignes et suggestions de correction. Garder les corrections automatiques limitées aux changements mécaniquement sûrs et afficher un diff avant écriture. | [eqo](https://github.com/lbframe/eqo), [rgaa-source](https://github.com/oussamaLaribi/RGAA) | Oui si les corrections sémantiques (texte alternatif, intitulés, etc.) restent des suggestions humaines. | Détection : moyenne, avant déploiement, avec la ligne fautive. Durée : faible (sans navigateur). | Fort |
| 15 | À évaluer | Explorer une intégration aux agents de code (compétence, MCP, vérification avant commit) et la création optionnelle de tickets. | [ultra11y](https://github.com/SocialGouv/ultra11y), [axara](https://github.com/polo9908/axara) | Oui, en gardant les sorties explicables et sans verdict de conformité automatique. | Détection : nulle. Boucle de correction : gain moyen (vérification avant commit). | Moyen |

### Validation des points réalisés

- 9 tests unitaires réussis (baseline et mapping), ainsi que 45 tests de fixtures.
- Aucun écart sur les 5 cas ACT ciblés de la règle 674b10 ; le corpus complet n'a pas été relancé.
- Essais CLI de la baseline : code 0 pour une page fautive inchangée, code 1 pour de nouvelles violations.
- Les 9 tests du pipeline IA passent, dont ceux du fournisseur compatible OpenAI
  (endpoint, authentification, texte, image et endpoint local sans clé) simulés ;
  aucun appel externe.
- Correctif transversal hors des 15 pistes : une analyse partielle retourne
  désormais le code 2 et n'affiche plus de message de succès. Le test
  d'intégration `test/partial-analysis.test.js` le vérifie.
- Point 8 : le test d'intégration `test/consent-dismissal.test.js` vérifie le
  refus avant analyse, le rapport de l'action et la désactivation par CLI.
- Point 13 : le test d'intégration `test/captures.test.js` vérifie la capture
  d'un contraste insuffisant (PNG aux dimensions de la zone, mesure de contraste),
  celle d'un texte révélé en fondu dans une modale après une première capture,
  l'absence de capture pour `<html>`, la réutilisation d'une capture identique
  entre deux pages, des résultats identiques avec et sans captures, `--no-captures`
  et le refus d'un `--max-captures` négatif. Les captures passent par le protocole
  DevTools : sous Electron, `cy.screenshot` figeait le rendu (transitions,
  `requestAnimationFrame`) et faisait perdre 42 des 90 occurrences sur un site réel.
  Sur ce site (7 pages, 2 parcours), les mêmes 90 occurrences sont trouvées avec et
  sans captures ; les 33 captures ajoutent environ 5 s (45,7 s contre 40,7 s) et 428 Ko.

## À ne pas reprendre tel quel

Éviter un score automatique de conformité qui certifie le site ou bloque la CI
sur un pourcentage global. Un contrôle automatisé ne couvre qu'une partie des
tests RGAA et ne peut pas conclure à lui seul que les critères sont conformes.
Le RGAA 5 annoncé par la DINUM supprime par ailleurs le taux moyen de conformité
des pages. Conserver des indicateurs de couverture et des taux explicitement
indicatifs, sans les présenter comme un taux légal de conformité.

## Contexte de la comparaison

Les chiffres ci-dessous décrivent la comparaison initiale, avant les correctifs.
Ce banc d'essai à 30 défauts n'a pas été relancé depuis ; ses résultats ne
représentent donc pas une nouvelle mesure de la version corrigée.

Le banc d'essai public [« Four accessibility checkers, one page, thirty known
defects »](https://accessibility.build/research/accessibility-testing-tools-benchmark)
a été exécuté avec rgaa-ci sur sa page fixture. En mode par défaut, rgaa-ci a
signalé 16 des 30 défauts comme violations et 3 comme vérifications ; avec
`--ai`, 16 comme violations et 5 comme vérifications. Selon les résultats
publiés, IBM Equal Access en signalait 19 comme violations. Cette mesure sur
une page synthétique sert à repérer des pistes, pas à établir un classement
général des outils.

Suivi des deux constats techniques issus de cette exécution :

- **À examiner** : le mapping axe `region` vers RGAA 12.6 peut être trop catégorique : vérifier
  les autres moyens prévus par le test officiel 12.6.1 avant d'en faire une
  violation bloquante.
- **Corrigé (point 4)** : une référence `aria-labelledby` vers un identifiant absent
  remonte désormais via `aria-valid-attr-value` en signalement « à vérifier ».
  Une fixture ciblée confirme ce comportement sans violation bloquante.

Références de contexte : [publication du RGAA 5 (DINUM)](https://design.numerique.gouv.fr/articles/2026-11-03-rgaa5/)
et [implémentations des règles ACT (W3C)](https://www.w3.org/WAI/standards-guidelines/act/implementations/).
