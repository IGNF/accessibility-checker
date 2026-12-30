# rgaa-ci — Tests d’accessibilité web pour votre projet

`rgaa-ci` teste les critères automatisables du **RGAA 4.1** sur les pages web de votre choix. Utilisez-le en local ou dans votre CI/CD pour repérer les régressions et partager des rapports HTML et JSON. Il fonctionne sur tout site web accessible depuis le poste ou le runner, sans compte ni infrastructure IGN.

> Un rapport sans violation ne signifie pas que le site est conforme. Un audit manuel reste indispensable pour établir une déclaration d’accessibilité.

## Prérequis

- **En local ou sur votre runner** : Git, npm et Node.js 22, 24 ou 26 et versions ultérieures (Node 24 recommandé). `npm ci` télécharge Cypress, qui inclut un navigateur. Sous Linux, voir les [dépendances système](GUIDE-UTILISATION-LOCALE.md#1-prérequis).
- **Sur GitHub Actions** : un runner Linux, par exemple `ubuntu-latest`. L’action installe Node.js et Cypress. Pour un runner auto-hébergé, utilisez GitHub Actions Runner 2.327.1 ou ultérieur.
- **Pour l’audit dans les deux cas** : au moins une URL web accessible depuis l’environnement qui exécute l’outil. L’audit de base ne nécessite ni clé API ni service d’IA.

## Première utilisation

1. **Installer et essayer** depuis un terminal :

   ```bash
   git clone https://github.com/IGNF/accessibility-checker.git
   cd accessibility-checker
   npm ci
   node bin/rgaa-ci.js --url https://example.org
   ```

2. **Choisir les pages de votre projet.** Remplacez l’URL d’essai, répétez `--url` pour plusieurs pages ou créez `mon-audit.json` pour rejouer le même périmètre. Commencez par des gabarits différents : accueil, recherche, formulaire.

   ```json
   {
     "urls": ["https://example.org/", "https://example.org/contact"],
     "output": "rapports/rgaa-report",
     "failOn": "serious"
   }
   ```

   Adaptez les deux URL, puis lancez `node bin/rgaa-ci.js --config mon-audit.json`. Seules les URL sont requises dans cet exemple ; le dossier de sortie et le seuil illustrent les valeurs par défaut.

3. **Lire les résultats.** Ouvrez `rapports/rgaa-report/rgaa-report.html` ; vos scripts peuvent lire `rgaa-report.json`. La CLI produit aussi `grille-audit-manuel.csv`, à compléter par critère, page et parcours audité. Le code de sortie vaut `0` si le seuil n’est pas dépassé, `1` s’il est dépassé et `2` en cas d’erreur d’exécution ou d’analyse incomplète.

## Personnalisation

| Votre besoin | Réglage |
|---|---|
| Choisir les pages à partir d’un sitemap | `--sitemap URL --max-pages 25` |
| Adapter le seuil ou ne bloquer que les régressions | `--fail-on`, `--max-violations`, ou `--baseline` avec `--fail-on-new` |
| Tester la mise en page mobile ou un état après une action | `--viewport` et [parcours personnalisés](REFERENCE-TECHNIQUE.md#parcours-états-après-action) |
| Auditer un environnement protégé | [Connexion SSO](REFERENCE-TECHNIQUE.md#pages-protégées-connexion-sso) ou [configuration HTTP](REFERENCE-TECHNIQUE.md#fichier-de-configuration), sans versionner les secrets |
| Préparer la revue manuelle | Générer une synthèse avec les parcours de vérification, un plan d’actions et la grille des 106 critères |

Pour générer cette synthèse après l’audit :

```bash
node scripts/rapport-plateforme.mjs rapports/rgaa-report --sans-pdf
```

Ouvrez `rapport-complet.html` dans le même dossier. La **Vue d’ensemble** précède **À vérifier manuellement**, qui donne accès aux parcours par moyen de vérification dans la grille interactive.

### Intégration CI/CD

**GitHub Actions.** Dans votre dépôt, créez `.github/workflows/rgaa.yml` et remplacez l’URL d’exemple. La référence de l’action est épinglée à un commit pour rendre l’exécution reproductible.

```yaml
name: Accessibilité RGAA
on: [pull_request]

jobs:
  rgaa:
    runs-on: ubuntu-latest
    steps:
      - uses: IGNF/accessibility-checker@c88439e0c942459bd1f0cece4d001e5ed53f6b83
        with:
          urls: https://example.org/
          fail-on: serious
          comment-pr: "false"
```

Les rapports sont publiés en artefact, même si le seuil fait échouer le job. Le [guide développeur](GUIDE-DEVELOPPEUR.md#2-intégrer-à-votre-dépôt-github) montre comment utiliser votre fichier de configuration et activer les commentaires de PR.

**GitLab CI ou autre CI/CD.** Après avoir démarré ou déployé votre application, récupérez une révision épinglée de l’outil, lancez `npm ci` puis `node bin/rgaa-ci.js --config /chemin/vers/mon-audit.json`. Conservez le code de sortie du processus et publiez le dossier de sortie, captures comprises, même si le job échoue. Voir le [guide CI](GUIDE-DEVELOPPEUR.md#intégrer-à-gitlab-ci-ou-à-un-autre-pipeline).

## Aller plus loin

- [Guide local](GUIDE-UTILISATION-LOCALE.md) : installation, dépannage et essais sur une application locale.
- [Limites et recommandations](LIMITES-ET-RECOMMANDATIONS.md) : choisir les pages, interpréter les résultats et protéger les données.
- [Référence technique](REFERENCE-TECHNIQUE.md) : options de la CLI et de l’action, rapports, authentification et IA.
- [Usages à l’IGN](README_IGN.md) : configurations, rapports et choix propres aux plateformes IGN.
