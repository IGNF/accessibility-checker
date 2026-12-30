# rgaa-ci — Tests d'accessibilité RGAA automatisés pour CI

Outil en ligne de commande qui exécute les tests d'accessibilité **automatisables du RGAA 4.1**
sur une liste de pages web, et fait échouer le pipeline CI en cas de violations.
En complément des tests déterministes (~30 critères), un tier optionnel de **signalements
« à vérifier »** (heuristiques et IA) étend la couverture à la moitié des critères (56/106
avec l'IA), sans jamais faire échouer la CI.

Il s'appuie sur [axe-core](https://github.com/dequelabs/axe-core) (moteur de référence,
locale française) piloté par **Cypress** (via [cypress-axe](https://github.com/component-driven/cypress-axe)),
avec une **table de correspondance règles axe → critères RGAA** ([src/rgaa-mapping.js](src/rgaa-mapping.js)).

> ⚠️ Les tests automatiques ne couvrent qu'une partie du RGAA. Un audit manuel reste
> indispensable pour établir une déclaration d'accessibilité.

📘 **Vous voulez juste utiliser l'outil sur votre plateforme ?**
Suivez le [guide développeur](GUIDE-DEVELOPPEUR.md) (2 fichiers à créer, 5 minutes).
Pour lancer un audit depuis votre poste : [guide d'utilisation en local](GUIDE-UTILISATION-LOCALE.md).

## Se repérer dans le dépôt

| Si vous cherchez… | Où aller |
|---|---|
| Un audit, une grille CSV ou un rapport archivé | [Index des rapports](rapports/README.md) |
| Les constats destinés à l'équipe Cartes.gouv.fr | [Livrable Cartes.gouv.fr](dev-cartes.gouv/README.md) |
| Les supports de présentation de l'outil | [Présentations](presentation/) |
| Les améliorations envisagées | [Pistes restantes](docs/pistes-amelioration-concurrents.md) |
| Un exemple à adapter | [Configurations par plateforme](configs/plateformes/) et [exemples de parcours](exemples/) |
| Le code et les tests | [CLI](bin/), [moteur et rapports](src/), [scénario Cypress](cypress/e2e/) et [tests](test/) |

## Installation

Node.js 22, 24 ou 26 et versions ultérieures est requis par Cypress 16.
Le fichier `.npmrc` active temporairement `legacy-peer-deps` : la version publiée
de `cypress-axe` ne déclare pas encore sa compatibilité avec Cypress 16. Cette option
désactive la vérification des dépendances pair par npm et devra être retirée dès
qu'une version compatible sera publiée.

```bash
npm install
```

Le binaire Cypress est téléchargé automatiquement à l'installation.
Pour ouvrir l'interface Cypress en local : `npm run cypress:open`.

### Tester le tier IA

`npm run test:ia` lance les tests hors ligne du pipeline ; le test sur fixtures réelles
est ignoré si `ANTHROPIC_API_KEY` n'est pas définie. Pour exécuter aussi ces fixtures,
avec un fichier `.env` contenant cette variable et Node.js 24 ou supérieur :

```bash
NODE_USE_ENV_PROXY=1 node --env-file=.env --test test/ia-pipeline.test.js test/fixtures-ia.test.js
```

Sans proxy, retirez `NODE_USE_ENV_PROXY=1`. Le test réel appelle l'API Anthropic et
engendre un coût ; il vérifie des cas positifs et négatifs sur les critères texte et
sur les images.

### Vérifier le mapping axe-core

`npm run test:mapping` vérifie que les règles annoncées comme violations ne sont ni
dépréciées ni limitées à des résultats `incomplete`, et que les règles « à vérifier »
ne gonflent pas la couverture automatique.

Le benchmark ACT compare rgaa-ci aux cas officiels approuvés du [corpus W3C ACT](https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases.json).
Les correspondances ACT → axe sont volontairement limitées aux règles sélectionnées dans
`scripts/act-rules.js` ; ce n'est pas une équivalence générale entre WCAG et RGAA.
Le lot complet contient actuellement 130 cas approuvés ; il nécessite une connexion réseau
et peut être long. Commencez par une seule règle si vous voulez un contrôle ciblé :

```bash
npm run test:act -- --list
npm run test:act -- --rule 674b10
npm run test:act
```

Le benchmark télécharge les pages dans un répertoire temporaire, les analyse localement
avec rgaa-ci puis supprime les fichiers temporaires. Il ignore les cas `inapplicable`,
affiche les divergences ACT/axe et retourne 1 s'il en trouve, 2 si l'exécution échoue.
Derrière un proxy avec Node.js 24 ou supérieur, préfixez la commande par
`NODE_USE_ENV_PROXY=1`.

## Utilisation

```bash
# URLs en ligne de commande
node bin/rgaa-ci.js --url https://mon-site.fr --url https://mon-site.fr/contact

# Ou via un fichier de configuration
node bin/rgaa-ci.js --config rgaa.config.json
```

### Options

| Option | Description | Défaut |
|---|---|---|
| `--url <url>` | URL à analyser (répétable) | — |
| `--sitemap <url>` | URL d'un sitemap.xml : ses pages sont ajoutées à l'analyse (index de sitemaps supportés) | — |
| `--max-pages <n>` | Nombre max de pages issues du sitemap | `25` |
| `--config <fichier>` | Fichier de configuration JSON | — |
| `--output <dossier>` | Dossier des rapports | `rapports/rgaa-report` |
| `--fail-on <niveau>` | Seuil d'échec : `critical`, `serious`, `moderate`, `minor`, `any` | `serious` |
| `--max-violations <n>` | Tolérance d'occurrences au-dessus du seuil | `0` |
| `--baseline <fichier>` | Compare les violations au rapport JSON précédent | — |
| `--fail-on-new` | Avec une baseline, échoue seulement sur les nouvelles violations au-dessus du seuil | désactivé |
| `--viewport <LxH>` | Taille du viewport | `1280x720` |
| `--timeout <ms>` | Timeout de chargement | `30000` |
| `--ai` | Active les signalements IA « à vérifier » (Anthropic requiert une clé API) | désactivé |
| `--ai-provider <nom>` | Fournisseur IA : `anthropic` ou `openai-compatible` | `anthropic` |
| `--ai-endpoint <url>` | URL complète de l'API Anthropic ou compatible OpenAI | URL du fournisseur |
| `--ai-model <nom>` | Modèle ; requis avec `openai-compatible` | `claude-haiku-4-5` avec Anthropic |
| `--ai-max-items <n>` | Éléments max soumis à l'IA par page | `20` |
| `--dismiss-consent` / `--no-dismiss-consent` | Active / désactive le refus des bandeaux de consentement | activé |
| `--no-interactions` | Désactive les scénarios d'interaction génériques (voir ci-dessous) | activés |
| `--captures` / `--no-captures` | Active / désactive les captures d'écran des éléments fautifs (voir ci-dessous) | activées |
| `--max-captures <n>` | Captures max par page ou par parcours | `50` |
| `--login-origin <url>` | Origine du SSO (Keycloak…) vers lequel redirigent les pages protégées ; identifiants dans `RGAA_LOGIN_USER` / `RGAA_LOGIN_PASSWORD` | — |
| `--login-url <url>` | Page qui déclenche la connexion (ex. `https://site/login`) | première URL |
| `--parcours <fichier>` | Fichier JSON de parcours (actions rejouées avant analyse, voir ci-dessous) | — |
| `--no-html` | Désactive le rapport HTML | — |
| `--quiet` | Sortie console minimale | — |

Depuis le regroupement des rapports dans `rapports/`, la sortie par défaut de la CLI et de la GitHub Action est `rapports/rgaa-report` (auparavant `rgaa-report`). Un `--output` ou une entrée `output:` explicite reste prioritaire : passez `--output rgaa-report` (ou `output: rgaa-report` dans l'action) pour conserver l'ancien chemin.

Avec `--baseline`, le rapport JSON inclut les violations nouvelles et résolues,
comparées par URL, parcours, règle axe et cible CSS. Ajoutez `--fail-on-new`
pour que seules les nouvelles occurrences au-dessus du seuil `--fail-on`
fassent échouer la CI ; `--max-violations` s'applique alors à ces nouvelles
occurrences. Les anciennes violations restent visibles dans le rapport.

```bash
# Produire la baseline une première fois
node bin/rgaa-ci.js --url https://mon-site.fr --output rapport-base

# À l'exécution suivante : signaler les évolutions et bloquer sur les nouvelles
node bin/rgaa-ci.js --url https://mon-site.fr \
  --baseline rapport-base/rgaa-report.json --fail-on-new
```

Les mêmes options sont configurables dans `rgaa.config.json` avec les champs
`baseline` et `failOnNew`.

### Scénarios d'interaction

Avant la première analyse, l'outil cherche un bouton de refus explicite dans une
zone identifiée comme liée aux cookies ou au consentement. Il privilégie « Tout
refuser » et n'active jamais « Accepter » ; sans bouton de refus reconnu, il ne
touche pas au bandeau. Le rapport indique l'action dans
`pages[].interactions.consentDismissal` (`refusal-clicked`, `no-refusal-found` ou
`disabled`) et la configuration dans `config.dismissConsent`. Désactivez ce
comportement avec `--no-dismiss-consent` ou `"dismissConsent": false`.

Une part importante des non-conformités relevées en audit manuel se trouve dans des
contenus masqués au chargement : menus, accordéons, panneaux, modales. Après l'analyse
de la page telle que chargée, l'outil :

1. ouvre les **contenus dépliables** détectés par leur sémantique (`aria-expanded="false"`,
   `<details>` fermé, `aria-controls` vers une cible masquée) puis réanalyse la page ;
2. ouvre **chaque modale** (`aria-haspopup="dialog"`, `data-fr-opened` du DSFR,
   `aria-controls` vers un `role="dialog"`) une à une, l'analyse, puis la ferme ;
3. à 320 px de large, ouvre le **menu** de l'en-tête et ses sous-menus avant de
   revérifier l'absence de défilement horizontal (critère 10.11).

Aucun sélecteur propre à un site n'est utilisé ; les scénarios de menus et de modales
n'activent ni lien ni bouton de soumission, et toute navigation hors de la page interrompt
la passe. Seules les
occurrences **nouvelles** sont ajoutées au rapport, annotées de l'état qui les a révélées
(ex. « après ouverture de la modale « Paramètres d'affichage » »). Limites : 20 dépliables
et 5 modales par page. Désactivable avec `--no-interactions` ou `"interactions": false`
dans la configuration. Cette option ne désactive pas le refus du consentement.

La passe à 320 px vérifie uniquement le défilement horizontal. Pour rejouer aussi
axe-core, les vérifications maison et les interactions à une taille mobile, relancez
l'audit avec `--viewport 390x844 --output rapports/rgaa-report-mobile`. Le navigateur est
redimensionné ; cela ne remplace pas un test tactile ou sur un lecteur d'écran mobile.

### Captures d'écran des éléments fautifs

Chaque occurrence de violation est capturée dans l'état qui l'a révélée (page chargée,
dépliables ouverts, modale ouverte, page à 320 px, étape d'un parcours) : l'outil fait
défiler la page jusqu'à l'élément, trace un cadre rouge **autour** de lui sans toucher à
ses pixels — les couleurs d'un contraste insuffisant restent donc exactes — puis
enregistre la zone dans `<sortie>/captures/NNN-<règle>.png`. Le nœud correspondant du
rapport JSON reçoit un champ `capture` (`file`, `width`, `height`) et, pour un contraste,
la mesure axe-core `contrast` (`ratio`, `expected`, `fg`, `bg`). Les deux rapports HTML
affichent ces images ; pour les contrastes, la légende indique le rapport mesuré et les couleurs.

Ne sont pas capturés : les éléments invisibles ou sans dimension et ceux situés dans un cadre
ou un shadow DOM. Les défauts globaux à la page, qui portent sur `<html>` ou `<body>` (langue,
titre, absence de `<main>`…), sont illustrés par une vue du haut de la page dans l'état
analysé, sans cadre rouge et hors quota. Une occurrence identique sur plusieurs pages (en-tête, pied de page)
réutilise la même image. Les plus graves passent en premier, dans la limite de
`--max-captures` (50 par défaut) par page ou par parcours. Comptez environ 0,15 s et 2 à
100 Ko par capture (13 Ko en moyenne mesurés sur un site réel) ; `--no-captures` ou
`"captures": false` les désactive. Les captures n'influencent pas l'analyse : un audit
donne les mêmes résultats avec ou sans elles.

### Parcours (états après action)

Les scénarios génériques n'activent jamais de lien ni de soumission. Pour auditer un
**état précis** — formulaire soumis vide, recherche effectuée, filtre appliqué — décrivez un
parcours (`--parcours fichier.json` ou champ `parcours` de la configuration) :

```json
{ "parcours": [{
  "nom": "Contact — soumission du formulaire vide",
  "url": "https://cartes.gouv.fr/aide/fr/nous-ecrire/",
  "etapes": [
    { "cliquer": "button[title='Envoyer la demande de contact']" },
    { "attendre": 800 },
    { "analyser": "après soumission du formulaire vide", "formulaire": true }
  ]
}]}
```

Actions : `cliquer` (sélecteur), `saisir` (sélecteur + `valeur`), `soumettre` (sélecteur du
formulaire ou d'un de ses éléments), `attendre` (millisecondes ou sélecteur à attendre),
`analyser` (libellé de l'état). Chaque étape `analyser` relance axe-core et les contrôles
maison ; **seuls les défauts absents de l'état initial** sont rapportés, annotés du libellé.
Avec `"formulaire": true`, l'étape vérifie aussi l'état du formulaire soumis et produit des
signalements « à vérifier » : erreurs non reliées aux champs (**11.10**), focus non déplacé
vers la première erreur (**12.8**), `<title>` inchangé (**8.6**), messages hors zone de
statut (**7.5**). Un parcours apparaît dans le rapport comme une section « Parcours « nom » ».
Exemple complet : [exemples/parcours-cartesgouv.json](exemples/parcours-cartesgouv.json).

### Pages protégées (connexion SSO)

Pour auditer des pages réservées aux utilisateurs connectés (tableau de bord, espace
personnel…), indiquez l'origine du fournisseur d'identité et fournissez les identifiants
**par variables d'environnement**, jamais en ligne de commande ni dans un fichier versionné :

```bash
export RGAA_LOGIN_USER='auditeur@example.org'
export RGAA_LOGIN_PASSWORD='…'
rgaa-ci --login-origin https://sso.geopf.fr --login-url https://cartes.gouv.fr/login \
        --url https://cartes.gouv.fr/tableau-de-bord/ --url https://cartes.gouv.fr/accessibilite/
```

Fonctionnement : un test Cypress dédié visite `--login-url` (redirection HTTP ou côté
client vers le SSO), remplit le formulaire (sélecteurs Keycloak par défaut :
`input[name="username"]`, `input[name="password"]`, `button[type="submit"]`) et attend le
retour sur le site. La session (cookies, stockage) est ensuite **restaurée pour chaque
page** via `cy.session` : une seule authentification par exécution. Si la première URL
analysée est publique, `--login-url` est indispensable. Les sélecteurs se personnalisent
dans la configuration (`login.usernameSelector`, `login.passwordSelector`,
`login.submitSelector`).

### Fichier de configuration

Voir [rgaa.config.json](rgaa.config.json). Champs supplémentaires disponibles :

- `avantAnalyse` : étapes de préparation rejouées sur chaque URL et au début de chaque
  parcours, avant les mesures. Utilisez `{ "cliquer": "sélecteur" }` pour appliquer un
  réglage et `{ "attendre": "sélecteur" }` pour vérifier qu'il est actif (`attendre`
  accepte aussi un délai en millisecondes). Si une étape échoue, l'URL ou le parcours
  est signalé comme non analysé ;
- `parcours` : tableau de parcours (voir ci-dessus) ;
- `captures` (booléen, `true` par défaut) et `maxCaptures` (entier, `50` par défaut) : captures d'écran des éléments fautifs ;
- `ignoreRules` : liste de règles axe à désactiver (ex. `["color-contrast"]`) ;
- `httpHeaders` : en-têtes HTTP à envoyer (ex. jeton d'accès à un environnement de recette) ;
- `basicAuth` : `{ "username": "...", "password": "..." }` ;
- `login` : `{ "origin": "https://sso.example.org", "url": "https://site/login", "usernameSelector": "…", "passwordSelector": "…", "submitSelector": "…" }` — les identifiants restent dans `RGAA_LOGIN_USER` / `RGAA_LOGIN_PASSWORD` ;
- `ai` : `{ "enabled": true, "provider": "anthropic", "endpoint": null, "model": null, "maxItemsPerPage": 20 }` —
  les clés API ne sont **jamais** mises dans ce fichier. Utilisez `RGAA_AI_API_KEY` ;
  `ANTHROPIC_API_KEY` reste accepté pour Anthropic, et `OPENAI_API_KEY` pour
  `openai-compatible`. Une clé est facultative pour un endpoint compatible local sans authentification.

### Configurations par plateforme

Le script `scripts/audits-plateformes.sh` charge une configuration dédiée dans
`configs/plateformes/<nom>.json` pour chacune des plateformes. Chaque fichier contient
les URL auditées et les réglages de lancement communs (`failOn: "any"`, `quiet: true`,
`ai.enabled: true`). Complétez le fichier concerné avec les options adaptées au site :
par exemple `viewport`, `waitAfterLoad`, `avantAnalyse`, `parcours`, `login`,
`httpHeaders` ou `interactions`. Les clés et leur format sont ceux décrits dans cette
section ; les secrets restent dans les variables d'environnement, jamais dans ces JSON.

Pour auditer une seule plateforme, passez son nom au script :

```bash
scripts/audits-plateformes.sh cartesgouv
```

Le chemin de sortie reste imposé par le script (`rapports/plateformes/<nom>/`).
Les options passées par le script à la CLI, notamment `--output`, restent prioritaires
sur les valeurs du fichier.

Exemple avec un endpoint compatible OpenAI :

```bash
RGAA_AI_API_KEY="$SECRET_IA" node bin/rgaa-ci.js --url https://mon-site.fr --ai \
  --ai-provider openai-compatible \
  --ai-endpoint https://api.openai.com/v1/chat/completions \
  --ai-model gpt-4o-mini
```

Le format compatible OpenAI utilise Chat Completions, y compris les images en entrée.
Les signalements restent « à vérifier » et ne font jamais échouer la CI.

### Coût et réseau du mode IA

- La consommation de tokens est affichée dans le résumé console et écrite dans le
  rapport JSON (champ `aiUsage`). Ordre de grandeur avec le modèle par défaut :
  ≈ 4 500 tokens par page, soit moins d'un centime de dollar par page.
- Derrière un proxy d'entreprise, le `fetch` natif de Node ignore `http_proxy`/`https_proxy` :
  lancer la commande avec `NODE_USE_ENV_PROXY=1` (Node ≥ 24), sinon l'appel à l'API
  Anthropic échoue avec « fetch failed ».

### Codes de sortie

| Code | Signification |
|---|---|
| `0` | Aucun dépassement du seuil |
| `1` | Violations au-delà du seuil → le pipeline échoue |
| `2` | Erreur d'exécution (config invalide, analyse partielle ou pages inaccessibles) |

### Exceptions de sévérité métier

Sur les hôtes `catalogue-archivage.ign.fr` (notamment
https://catalogue-archivage.ign.fr) et `prod-si-patrimoine-app.ign.fr`
(notamment http://prod-si-patrimoine-app.ign.fr:8080), les violations `color-contrast`
et `html-has-lang` de sévérité axe `serious` sont reclassées en `moderate`.
Cette politique s'applique aux pages et aux parcours, dans les rapports et le calcul
du seuil CI. La sévérité d'origine est conservée dans le champ JSON `impactOriginal`.
Ces défauts restent présents : le reclassement n'est pas une correction
d'accessibilité. Avec le seuil par défaut `serious`, ils ne sont plus bloquants ;
avec `--fail-on moderate`, ils le restent. Les autres hôtes et règles sont inchangés.

## Rapports

Les fichiers suivants sont produits dans le dossier de sortie :

- `rgaa-report.json` : exploitable en CI (par exemple pour un commentaire de merge request).
  `rgaaVersion` identifie le référentiel utilisé (`"4.1"` aujourd'hui) ; `referential` reste le libellé lisible.
  Chaque page y liste aussi ses liens internes (`links`), utiles pour élargir l'échantillon —
  notamment découvrir les pages d'un espace connecté ;
- `rgaa-report.html` : rapport lisible avec critères RGAA, thématiques, sévérités, extraits HTML
  fautifs et captures d'écran ;
- `grille-audit-manuel.csv` : une ligne par critère, page et parcours, avec les constats
  automatiques et signalements associés. L'auditeur renseigne le verdict (C : conforme,
  NC : non conforme, NA : non applicable, NT : non testé) et les preuves selon les
  [tests officiels du RGAA](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/).
  Un verdict vide signifie non évalué. La grille ne modifie pas le résultat CI ; les
  signalements inter-pages restent consultables dans les rapports HTML et JSON ;
- `captures/` : captures d'écran des éléments fautifs, référencées par les deux rapports (à
  conserver avec eux, par exemple dans le même artefact CI).

Une grille existante n'est jamais écrasée par une nouvelle analyse. Pour obtenir une grille
adaptée à un nouveau périmètre, utilisez un autre dossier de sortie ; vérifiez également les
pages ou parcours en erreur et complétez le périmètre d'audit nécessaire. Un contrôle automatique
d'un critère n'évalue pas nécessairement tous ses tests et ne prouve pas sa conformité.

Pour un **rapport de synthèse autonome** (taux indicatif, synthèse par critère, anomalies
prioritaires avec captures d'écran, pages, parcours, signalements, couverture, annexe) en HTML et PDF,
avec un plan d’actions CSV et une grille d’audit RGAA 4.1 des 106 critères à compléter :
`node scripts/rapport-plateforme.mjs <dossier-de-sortie> --nom "Ma plateforme"` (PDF via google-chrome).
Dans la synthèse HTML, le sommaire mène à « Parcours de vérification » : chaque lien indique le nombre de critères et ouvre directement le parcours correspondant dans la grille interactive.
Le fichier `grille-audit-rgaa.csv` contient une ligne par critère : résultat de l’outil (violation, signalements à trancher, testé en partie sans erreur, à vérifier, non testé) et sa couverture, indice d’applicabilité, méthode de vérification manuelle résumée, violations et signalements détaillés, lien vers les tests officiels, puis le verdict auditeur (C/NC/NA/NT) et les commentaires, laissés vides. « Aucune violation détectée » ne signifie pas « conforme ». La date, le périmètre et le détail des analyses incomplètes ne sont plus répétés à chaque ligne : ils figurent dans la synthèse et la grille HTML.
Ouverte sans lien vers un parcours, la grille `grille-audit-rgaa.html` présente le choix d’un moyen de vérification (clavier seul, souris ou tactile, lecteur d’écran, mesure de contraste, appareil mobile, etc.). Le choix affiche les critères concernés, toujours regroupés par thématique ; « Afficher la grille complète » permet de revenir aux 106 critères. Un critère peut relever de plusieurs parcours : les moyens sont conseillés, les tests officiels font foi et le verdict et les commentaires restent uniques.

Les filtres (résultat, NA probable, thématique, verdict, recherche) s’appliquent à l’affichage courant. Les saisies restent dans le navigateur (`localStorage`), avec la progression globale et un taux de conformité provisoire C / (C + NC) ; « Exporter le CSV complété » exporte les 106 critères, même quand un parcours ou un filtre est actif. « Importer un CSV » recharge un export, éventuellement retouché dans un tableur.
L’indice d’applicabilité s’appuie sur l’inventaire relevé au chargement de chaque page (`pageFeatures.inventaire` du JSON : images, CAPTCHA, cadres, médias, tableaux, liens, champs, documents bureautiques). « NA probable » signifie qu’aucun élément du type n’a été trouvé dans l’échantillon : à confirmer, car des contenus révélés par interaction ou des pages hors échantillon peuvent en contenir. Les méthodes résumées ([src/rgaa-methodes.js](src/rgaa-methodes.js)) orientent la revue ; seuls les tests officiels font foi.
L'option `--note "…"` ajoute au HTML et au PDF une précision sur le périmètre ou un contrôle complémentaire.
La première rubrique, « À vérifier manuellement », sépare les analyses interrompues à reprendre, les signalements à confirmer (destination, cible et état ou parcours) et les contrôles à compléter même sans signalement. Les anomalies automatiques documentées restent dans les rubriques de correction ; le score en tête mesure l’absence de violation détectée, pas la conformité RGAA.
Dans les fiches prioritaires, chaque règle n’affiche son intitulé qu’une fois, suivi des éléments fautifs (trois visibles, les suivants repliés dans le HTML, dépliés dans le PDF). L’annexe résume chaque destination par critère et règle, avec un lien vers la fiche, sans répéter les intitulés.
Chaque constat est illustré par une capture représentative au plus ; pour le contraste, les éléments de même mesure et de même seuil partagent une illustration.
Dans « Autres anomalies », les constats de même règle, sévérité et intitulé partagent une ligne de synthèse avec les totaux ; les éléments, états et pages restent détaillés dans un tableau repliable (déplié dans le PDF). Les débordements horizontaux sont regroupés sous un seul intitulé, leurs différentes mesures étant conservées dans ce tableau.
Une section « Éléments communs » regroupe les constats automatiques identiques relevés sur plusieurs destinations et renvoie vers leur fiche. La mosaïque des 106 critères distingue les non-conformités établies, les critères à vérifier manuellement, ceux sans erreur automatique détectée et ceux non couverts ; « sans erreur détectée » ne signifie pas « conforme ». Les fiches affichent aussi un impact et un effort estimés par règle, à confirmer selon le contexte.
Le fichier `plan-actions.csv` contient une ligne par constat distinct (critère, sélecteurs, destinations, sévérité axe, impact utilisateur estimé, effort estimé et recommandation), pour préparer le suivi des corrections. Les compteurs bruts restent des sommes par URL demandée. Les URL redirigées vers une même destination sont regroupées dans les résultats par destination ; les constats identiques sont présentés une seule fois avec leur nombre d’occurrences et les destinations concernées. Le JSON source reste inchangé.

Les rapports conservés dans le dépôt (audits des plateformes, synthèses globales, audits ponctuels
livrés, archives) sont regroupés dans `rapports/` : voir [rapports/README.md](rapports/README.md).

### Préparer le RGAA 5 web

Le [RGAA 5 web](https://rgaa5.accessibilite.numerique.gouv.fr/rgaa/web/) est en bêta et n'est pas encore
applicable. Il annonce 126 critères et intègre notamment les WCAG 2.2. L'outil continue d'auditer
le RGAA 4.1 : il ne propose pas encore de mode RGAA 5. Les baselines et les scripts de synthèse
RGAA 4.1 acceptent les anciens rapports sans champ `rgaaVersion`, mais refusent un autre référentiel
explicitement indiqué.

Ne pas reporter les constats ou les verdicts de la grille CSV par simple numéro : par exemple,
le critère 1.1 concernait l'alternative des images informatives en 4.1 et concerne les images
décoratives en 5. La suite consiste à créer un catalogue web séparé à partir du référentiel publié,
puis à revalider chaque correspondance axe et chaque contrôle maison contre les tests officiels,
en s'appuyant sur les [notes de révision](https://rgaa5.accessibilite.numerique.gouv.fr/notes/) et
les tables de correspondance quand elles seront disponibles. Les points bloquants du RGAA 5
ne se déduisent ni des sévérités axe ni des listes de priorités internes de l'outil.

### Aide à la revue

Pour prioriser la revue assistée par IA, voir le [classement des contrôles manuels RGAA par difficulté](docs/classement-controles-manuels-ia.md), établi à partir de l'audit public de Cartes.gouv.fr.

En cas d'échec d'analyse inexpliqué (SSO, SPA), `RGAA_DEBUG=1` enregistre une capture d'écran du
navigateur dans `<sortie>/captures-echecs/`.

## Intégration CI

### GitHub Action réutilisable (recommandé pour plusieurs dépôts)

Ce dépôt est aussi une **action composite** ([action.yml](action.yml)) : n'importe quel projet
GitHub peut l'utiliser sans rien installer, en quelques lignes :

Les runners auto-hébergés doivent utiliser GitHub Actions Runner 2.327.1 ou une version
ultérieure pour exécuter les actions basées sur Node.js 24. L'audit utilise toujours Node.js 22.

```yaml
# .github/workflows/rgaa.yml du projet consommateur
name: Accessibilité RGAA
on: [pull_request]

permissions:
  pull-requests: write   # requis pour le commentaire de PR

jobs:
  rgaa:
    runs-on: ubuntu-latest
    steps:
      - uses: IGNF/accessibility-checker@v1
        with:
          urls: https://mon-site.fr https://mon-site.fr/contact
          fail-on: serious
```

Entrées disponibles : `urls`, `sitemap`, `config` (un `rgaa.config.json` du dépôt appelant,
ajouter alors un `actions/checkout` avant), `fail-on`, `max-violations`, `max-pages`,
`output`, `comment-pr`, `artifact-name`, `github-token`, `ai`, `ai-provider`,
`ai-endpoint`, `ai-model`, `ai-api-key` (clé générique à passer via un secret),
`dismiss-consent` (true par défaut, false pour désactiver),
`captures` (true par défaut, false pour désactiver les captures d'écran) et
`anthropic-api-key` (ancienne entrée conservée pour compatibilité).

L'action publie les rapports en artefact, **commente automatiquement la pull request**
avec la synthèse par critère RGAA (commentaire mis à jour à chaque push), et fait échouer
le job selon le seuil. Pensez à créer un tag (`git tag v1 && git push --tags`) pour figer
la version consommée.

### Workflows fournis

- **Exemple prêt à copier** : [.github/workflows/rgaa.yml](.github/workflows/rgaa.yml)
  (utilise l'action sur PR avec commentaire automatique — remplacer `uses: ./` par
  `uses: IGNF/accessibility-checker@v1` dans vos dépôts).
- **GitHub Actions** : [.github/workflows/accessibility.yml](.github/workflows/accessibility.yml)
  (déclenchement sur push/PR, rapports publiés en artefacts).
- **GitLab CI** : [.gitlab-ci.yml](.gitlab-ci.yml) (image Cypress officielle, artefacts 30 jours).

Adaptez `rgaa.config.json` avec les URLs de votre environnement de recette. Pour tester une
application non déployée, démarrez-la dans une étape précédente du pipeline puis pointez
les URLs vers `http://localhost:<port>`.

## Couverture RGAA

Deux niveaux de résultats, pour concilier couverture et fiabilité :

1. **Violations (bloquantes selon `--fail-on`)** — politique « tests solides » : règles axe
   taguées WCAG A/AA, règles « best practice » rendues normatives par le RGAA (hiérarchie de
   titres, landmarks…) et vérifications maison (doctype, id dupliqués, placeholder seul comme
   étiquette, balises de présentation, fieldset sans légende, reflow à 320 px, texte tronqué
   quand les espacements de texte augmentent), dont une
   violation prouve objectivement l'échec du critère.
   Critères concernés : 1.1, 2.1, 2.2, 3.1, 3.2, 4.3, 5.7, 6.2, 7.1, 7.3, 8.1–8.5,
   8.8, 8.9, 9.1–9.3, 10.4, 10.11, 10.12, 11.1, 11.6, 11.13, 12.6, 12.7, 13.1, 13.8.
2. **Signalements « à vérifier » (jamais bloquants)** — détections demandant une confirmation
   humaine :
   - heuristiques : images légendées (1.9), contraste des boutons à icône seule (SVG/masque CSS)
     sur fond uni mesurable (3.3),
     médias temporels (4.1), couleurs de fond (10.5),
     liens signalés par la seule couleur (10.6), focus visible (10.7), champs obligatoires
     non indiqués (11.10), systèmes de navigation (12.1) et cohérence des menus entre pages (12.2), lien
     d'évitement (12.7), tabindex positifs (12.8), piège clavier (12.9), documents
     bureautiques en téléchargement (13.3), contrastes indéterminables par axe — fond
     d'image, dégradé… (3.2) ;
   - règle axe `no-autoplay-audio` (4.10) : vérification non concluante à confirmer
     manuellement ;
   - règles axe expérimentales (titre de tableau 5.4, en-têtes de cellules 5.7, paragraphe
     stylé en titre 9.1, étiquette visible ≠ nom accessible 11.2, orientation
     verrouillée 13.9) ;
   - IA (option `--ai`, API Anthropic) : pertinence des alternatives d'images (1.2, 1.3),
     description détaillée des images complexes (1.6), images-texte (1.8), liens
     explicites (6.1), titre de page (8.6), changements de langue (8.7), pertinence des
     titres (9.1), étiquettes (11.2), regroupements de
     champs (11.5) et intitulés de bouton (11.9). Pour les liens, boutons et champs, l'IA
     juge le nom accessible calculé par axe-core ; les éléments masqués aux technologies
     d'assistance (modale fermée, `visibility: hidden`…) ne lui sont pas soumis.

Le rapport affiche la couverture effective (critères testés / 106). Les signalements IA
peuvent comporter des faux positifs : ils alimentent une revue humaine, pas une déclaration
de conformité. Leur confiance est indiquée par un libellé et une couleur : faible en dessous
de 50 %, moyenne de 50 % à moins de 80 %, élevée à partir de 80 %, ou non renseignée.
Ce niveau ne mesure ni la gravité ni la conformité et tous les signalements restent à vérifier.
Dans le rapport HTML, les signalements IA ayant le même critère et la même cible sur plusieurs
pages sont regroupés ; leurs explications, niveaux de confiance et liens vers les pages restent
accessibles dans les détails du signalement. Les détails propres à chaque page sont préservés
dans le rapport JSON.

Dans le récapitulatif du rapport global, « Résultat des tests automatiques » indique les critères
en échec ; la cellule est verte au-dessus de 70 % de critères sans violation détectée et rouge sinon.
Ce seuil interne indique l'ampleur des corrections, pas la conformité. « Critères à vérifier
humainement » compte les critères hors tests automatiques (chacun compté une fois) ayant au moins
un signalement IA, heuristique ou axe-core. Une teinte bleue croissante indique le volume de revue :
aucun, faible (1–8 critères), moyen (9–17) ou élevé (18–26), sans exprimer leur gravité ni la
conformité. « Critères en échec (tests automatiques) » détaille les critères comptés dans le premier
indicateur ; « Occurrences de violations par gravité » donne les occurrences axe-core critiques,
sérieuses, modérées et mineures ; « Signalements sur critères couverts » regroupe les signalements
IA, heuristiques et axe-core.
La colonne de revue humaine liste aussi les
critères bloquants (1.3, 1.6, 4.1, 6.1, 10.7, 11.2, 11.9, 11.10, 12.9 : défaut pouvant empêcher
l'accès à un contenu ou à une fonction) signalés par une heuristique, par axe-core ou par l'IA
avec une confiance d'au moins 80 %. Ces critères sont définis dans `CRITERES_BLOQUANTS`
([scripts/synthese-plateformes.mjs](scripts/synthese-plateformes.mjs)) et restent à confirmer
par une revue humaine. L'absence de constat ne garantit pas la conformité.

Le détail règle par règle se trouve dans [src/rgaa-mapping.js](src/rgaa-mapping.js).
