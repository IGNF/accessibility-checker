# Difficulté des contrôles manuels RGAA pour une IA

Ce classement part de la grille `grille-audit-rgaa.csv` de l'échantillon public
de Cartes.gouv.fr du 16 décembre 2026 (voir l'[index des rapports](../rapports/README.md)).
Il couvre 79 critères de la grille locale : 58 non couverts, 20 à vérifier
manuellement et le critère 3.2, testé automatiquement mais signalé à confirmer.

La difficulté est estimée pour une IA disposant d'un navigateur et des éléments
de preuve nécessaires. Ce n'est ni une mesure de performance ni la liste des
contrôles pris en charge par `--ai`. Le CSV aide à cibler la revue, mais ne
permet pas à lui seul de conclure à la conformité ni de déterminer si chaque
critère s'applique à l'échantillon.

## Classement du plus simple au plus difficile

| Niveau | Vérification nécessaire | Critères RGAA |
|---|---|---|
| **1 — Vérification technique (7)** | Inspecter le HTML, le CSS ou l'arbre d'accessibilité. Pour le contraste, calculer le ratio plutôt que demander à l'IA de l'estimer ; les fonds complexes peuvent exiger une mesure supplémentaire. | Association image–légende **1.9** ; titre et en-têtes de tableau **5.4, 5.6** ; usage des styles et des couleurs CSS **10.1, 10.5** ; lien d'évitement **12.7** ; contraste du texte **3.2**. |
| **2 — Compréhension du texte et du contexte (20)** | Comparer un intitulé ou une alternative au contenu et à la fonction de l'élément. Citer les preuves et s'abstenir si le contexte ne suffit pas. | Titres de page, de cadre et de tableau **8.6, 2.2, 5.5** ; étiquettes, boutons, légendes de groupes et liens **11.2, 11.9, 11.7, 6.1** ; alternative d'un CAPTCHA ou d'une image-test **1.4** ; citations, langue et sens de lecture **9.4, 8.7, 8.10** ; résumé, balisage et linéarisation des tableaux **5.1, 5.2, 5.8, 5.3** ; cohérence et regroupement des champs ou choix **11.3, 11.5, 11.8** ; alternatives aux contenus cryptiques **13.5, 13.6**. |
| **3 — Analyse visuelle ou comparaison de pages (19)** | Croiser les captures et le HTML, comparer plusieurs pages ou observer ce qui change sans CSS ou dans une autre orientation. | Images décoratives, alternatives, descriptions et images de texte **1.2, 1.3, 1.6, 1.7, 1.8** ; contraste graphique, visibilité des liens et proximité des étiquettes **3.3, 10.6, 11.4** ; contenu sans CSS, contenu caché, information donnée par la forme, la taille ou la position **10.2, 10.3, 10.8, 10.9, 10.10** ; systèmes de navigation, placement des menus, plan du site et accès à la recherche **12.1, 12.2, 12.3, 12.4, 12.5** ; orientation **13.9**. |
| **4 — Parcours interactifs (19)** | Rejouer les actions au clavier, à la souris ou au tactile et vérifier leur effet dans plusieurs états. La principale difficulté est de couvrir les scénarios pertinents. | Focus visible, ordre et pièges de tabulation, raccourcis **10.7, 12.8, 12.9, 12.10** ; fenêtres et changements de contexte **13.2, 7.4** ; contenus au survol ou au focus **10.13, 10.14, 12.11** ; erreurs et suggestions de saisie **11.10, 11.11** ; accès alternatif au CAPTCHA **1.5** ; identification et contrôle des médias **4.7, 4.10, 4.11, 4.12** ; gestes, annulation et mouvements de l'appareil **13.10, 13.11, 13.12**. |
| **5 — Expertise ou environnement spécialisé (14)** | Vérifier la restitution par une technologie d'assistance, comparer deux supports, mesurer un phénomène temporel ou tester un parcours à conséquences. L'IA peut préparer les preuves ; une validation humaine reste préférable. | Annonce des messages de statut et compatibilité des médias **7.5, 4.13** ; transcriptions, sous-titres, audiodescriptions et alternatives multimédias **4.1, 4.2, 4.4, 4.5, 4.6, 4.8, 4.9** ; pertinence des alternatives aux scripts **7.2** ; accessibilité et équivalence des documents téléchargeables **13.3, 13.4** ; flashs et variations de luminosité **13.7** ; correction ou récupération de données dans les formulaires à conséquences **11.12**. |

## Priorités pour l'échantillon public

1. **3.2 — Contraste du texte** : mesurer le ratio sur les éléments signalés.
2. **11.2 — Pertinence des étiquettes** : comparer le nom accessible du champ à sa fonction et à son contexte.
3. **10.7 — Focus visible** : rejouer la navigation au clavier et comparer les captures avant et après la prise de focus.
4. **13.3 — Documents téléchargeables** : examiner les fichiers et leurs éventuelles versions accessibles, pas seulement les liens.

Sur la carte, le navigateur peut tester un zoom au clavier ou une alternative
à un geste complexe. La réussite du parcours ne prouve pas que l'information
cartographique est restituée de façon équivalente.
