# Pistes d'amélioration issues de la comparaison concurrentielle

État au 2 décembre 2026. Cette liste rassemble les écarts et idées relevés en
comparant rgaa-ci à des outils concurrents. Ce sont des pistes à évaluer, pas
des fonctionnalités promises ni un engagement de livraison. Les estimations
d'effort sont indicatives.

## Les 15 pistes

| # | Piste | Exemples concurrents | Compatibilité avec les tests solides | Effort indicatif |
|---|---|---|---|---|
| 1 | Préparer la prise en charge du RGAA 5 et de WCAG 2.2, en attendant la publication officielle et sa note de correspondance. | [ultra11y](https://github.com/SocialGouv/ultra11y), [AccessiKit](https://github.com/yannabadie/accessikit-eaa-rgaa) | Oui, avec une correspondance critère/règle justifiée et validée. | Fort |
| 2 | **Réalisé** : `--baseline` compare les occurrences par URL, parcours, règle et cible ; `--fail-on-new` limite l'échec CI aux nouvelles violations au-dessus du seuil. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit), [ultra11y](https://github.com/SocialGouv/ultra11y) | Oui. | Faible |
| 3 | Ajouter des formats de sortie pour l'écosystème CI : SARIF, JUnit, CSV ou Markdown. | [eqo](https://github.com/lbframe/eqo), [BALDR](https://github.com/malakoffhumanis/baldr-accessibility-scan), [pa11y-ci](https://github.com/pa11y/pa11y-ci) | Oui, ce sont des formats de rapport. | Faible à moyen |
| 4 | **Réalisé** : les résultats `incomplete` de `aria-valid-attr-value` remontent comme vérifications RGAA 8.2 non bloquantes ; une fixture couvre une référence `aria-labelledby` absente. | axe-core | Oui, uniquement en signalement à vérifier. | Faible |
| 5 | **Réalisé** : axe-core mis à jour de 4.13.0 à 4.14.1. Tests du mapping et des pages de référence réussis ; aucun écart sur les 5 cas ACT de la règle 674b10 (rôles ARIA). | axe-core | Oui, sans modification du mapping RGAA. | Faible |
| 6 | Évaluer un second moteur d'accessibilité et mesurer les résultats différentiels avant d'envisager son intégration. | IBM Equal Access | Oui, si les constats incertains restent non bloquants et sont vérifiés. | Moyen |
| 7 | Générer une grille RGAA des 106 critères préremplie avec les constats, en conservant `NT`/« à vérifier » lorsque les tests ne suffisent pas. Ne jamais déduire `C` de l'absence de violation automatisée. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit), [rgaa-source](https://github.com/oussamaLaribi/RGAA), [ultra11y](https://github.com/SocialGouv/ultra11y) | Oui, sous réserve de ne pas surdéclarer la conformité. | Moyen |
| 8 | Ajouter une option de fermeture du bandeau de consentement avant l'audit, avec refus privilégié et possibilité de désactiver la fonction. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit), BALDR | Oui, si le choix utilisateur est explicite et le comportement rapporté. | Faible à moyen |
| 9 | Ajouter un crawl interne optionnel, avec limites de profondeur/pages, filtrage de périmètre et respect de `robots.txt`. | [attestable](https://github.com/floperrier/attestable), [nr-analysis-cli](https://github.com/Institut-du-Numerique-Responsable/nr-analysis-cli), [rgaa-audit](https://github.com/Stan69000/rgaa-audit) | Neutre pour la solidité des règles ; nécessite des garde-fous de charge et de périmètre. | Moyen |
| 10 | Étendre les simulations : zoom 200 %, espacement du texte, page sans CSS, thème sombre et mesure visuelle du focus après interaction. Présenter les résultats incertains comme des vérifications humaines. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit) | Oui, si les heuristiques restent non bloquantes tant qu'elles ne prouvent pas l'échec. | Moyen à fort |
| 11 | Permettre de choisir le fournisseur IA ou un endpoint compatible, au lieu de dépendre uniquement d'Anthropic. | BALDR | Oui, l'IA reste une aide non bloquante et ses sorties restent à vérifier. | Faible à moyen |
| 12 | Publier le CLI sur npm et/ou proposer une image Docker pour simplifier l'installation et l'exécution en CI. | [ultra11y](https://github.com/SocialGouv/ultra11y), [eqo](https://github.com/lbframe/eqo), [pa11y-ci](https://github.com/pa11y/pa11y-ci), BALDR | Oui. | Faible à moyen |
| 13 | Produire des captures annotées des éléments fautifs dans les rapports, pas uniquement des captures de diagnostic sur échec. | [rgaa-audit](https://github.com/Stan69000/rgaa-audit), [ultra11y](https://github.com/SocialGouv/ultra11y) | Oui, comme éléments de preuve, sans remplacer la validation humaine. | Moyen |
| 14 | Étudier une analyse statique du code source, avec localisation des lignes et suggestions de correction. Garder les corrections automatiques limitées aux changements mécaniquement sûrs et afficher un diff avant écriture. | [eqo](https://github.com/lbframe/eqo), [rgaa-source](https://github.com/oussamaLaribi/RGAA) | Oui si les corrections sémantiques (texte alternatif, intitulés, etc.) restent des suggestions humaines. | Fort |
| 15 | Explorer une intégration aux agents de code (compétence, MCP, vérification avant commit) et la création optionnelle de tickets. | [ultra11y](https://github.com/SocialGouv/ultra11y), [axara](https://github.com/polo9908/axara) | Oui, en gardant les sorties explicables et sans verdict de conformité automatique. | Moyen |

## À ne pas reprendre tel quel

Éviter un score automatique de conformité qui certifie le site ou bloque la CI
sur un pourcentage global. Un contrôle automatisé ne couvre qu'une partie des
tests RGAA et ne peut pas conclure à lui seul que les critères sont conformes.
Le RGAA 5 annoncé par la DINUM supprime par ailleurs le taux moyen de conformité
des pages. Conserver des indicateurs de couverture et des taux explicitement
indicatifs, sans les présenter comme un taux légal de conformité.

## Contexte de la comparaison

Le banc d'essai public [« Four accessibility checkers, one page, thirty known
defects »](https://accessibility.build/research/accessibility-testing-tools-benchmark)
a été exécuté avec rgaa-ci sur sa page fixture. En mode par défaut, rgaa-ci a
signalé 16 des 30 défauts comme violations et 3 comme vérifications ; avec
`--ai`, 16 comme violations et 5 comme vérifications. IBM Equal Access en
signalait 19 comme violations. Cette mesure sur une page synthétique sert à
repérer des pistes, pas à établir un classement général des outils.

Deux points techniques ressortis de cette exécution méritent une vérification
indépendante avant toute correction :

- Le mapping axe `region` vers RGAA 12.6 peut être trop catégorique : vérifier
  les autres moyens prévus par le test officiel 12.6.1 avant d'en faire une
  violation bloquante.
- Le résultat `aria-labelledby` vers un identifiant absent était présent dans
  `incomplete` mais absent des signalements. Confirmer le résultat sur une
  fixture ciblée et décider s'il doit être remonté « à vérifier ».

Références de contexte : [publication du RGAA 5 (DINUM)](https://design.numerique.gouv.fr/articles/2026-11-03-rgaa5/)
et [implémentations des règles ACT (W3C)](https://www.w3.org/WAI/standards-guidelines/act/implementations/).
