# Limites et recommandations

> **Un pipeline vert ne signifie pas que le site est accessible.** `rgaa-ci`
> automatise une partie des tests du RGAA 4.1. Il aide à repérer les régressions,
> mais ne remplace pas l’audit manuel nécessaire à la déclaration d’accessibilité.

## Avant l’audit : choisir un échantillon utile

- **Variez les pages** : accueil, recherche, formulaire, page de contenu et espace connecté, selon votre site.
- **Testez les états qui comptent** : menu ou modale ouverts, formulaire en erreur, résultat de recherche. Ajoutez un [parcours personnalisé](REFERENCE-TECHNIQUE.md#parcours-états-après-action) si l’outil n’atteint pas cet état seul.
- **Prévoyez des tests en situation réelle** : clavier seul, lecteur d’écran, souris et tactile selon les critères. Réduire la fenêtre ne remplace pas un test sur un appareil mobile.

## Après l’audit : savoir quoi faire d’un résultat

| Résultat | Action recommandée |
|---|---|
| **Violation détectée** | Corrigez le défaut documenté. La violation peut bloquer la CI selon le seuil choisi. |
| **Signalement « à vérifier »** | Confirmez ou écartez-le dans le contexte indiqué. Une heuristique ou une suggestion IA ne prouve pas une non-conformité et ne bloque pas la CI. |
| **Aucune violation** ou **critère non testé** | Ne concluez pas à la conformité. Complétez les contrôles selon les [tests officiels du RGAA](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/). |
| **« NA probable »** | Confirmez que le critère ne s’applique pas : l’élément peut être absent au chargement mais présent après une interaction ou sur une autre page. |
| **Analyse incomplète** | Reprenez la page ou le parcours avant de tirer des conclusions. |

Utilisez la [grille d’audit](REFERENCE-TECHNIQUE.md#rapports) pour noter les verdicts et les preuves. Le score automatique du rapport **n’est pas** un taux de conformité.

## Avant de partager : protéger les données

- **Rapports et captures** : ils peuvent contenir des URL privées, des extraits de page ou des données personnelles. Limitez l’accès aux artefacts et n’y publiez pas de secrets.
- **Identifiants** : utilisez les secrets de votre CI ou des variables d’environnement ; ne les versionnez pas.
- **IA** : elle est facultative et peut transmettre du texte ou des images au fournisseur configuré. Vérifiez ce que vous pouvez lui envoyer avant de l’activer sur des pages non publiques et validez ses suggestions manuellement.

**Pour aller plus loin :** [première utilisation](README.md#première-utilisation) ·
[référence technique](REFERENCE-TECHNIQUE.md) · [intégration CI/CD](GUIDE-DEVELOPPEUR.md#2-intégrer-à-votre-dépôt-github).
