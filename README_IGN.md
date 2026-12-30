# rgaa-ci — Usages à l’IGN

La [prise en main générale](README.md) ne dépend pas de l’IGN. Cette page regroupe les exemples, les audits et les réglages propres aux plateformes de l’institut et de ses partenaires.

## Configurations et rapports

- [Configurations par plateforme](configs/plateformes/) : périmètres et réglages par site.
- [Index des rapports et des grilles](rapports/README.md) : audits ponctuels, synthèses et archives.
- Cartes.gouv.fr : [exemple de parcours](exemples/parcours-cartesgouv.json) et [classement des contrôles manuels assistés par IA](docs/classement-controles-manuels-ia.md). Le livrable pour l’équipe de développement reste en local dans `dev-cartes.gouv/`.
- [Présentation (source Markdown)](presentation/slides-simple.md) ; les exports HTML et PowerPoint restent en local.

Pour relancer un audit sur une plateforme configurée :

```bash
scripts/audits-plateformes.sh cartesgouv
```

Le [script d’audit](scripts/audits-plateformes.sh) charge `configs/plateformes/<nom>.json` et impose le dossier `rapports/plateformes/<nom>/`. Les options passées par le script à la CLI priment sur le fichier. Consultez la [référence technique](REFERENCE-TECHNIQUE.md#fichier-de-configuration) pour adapter les réglages ; ne placez aucun secret dans les fichiers versionnés.

## Exceptions de sévérité métier

Sur `catalogue-archivage.ign.fr` et `prod-si-patrimoine-app.ign.fr`, les violations `color-contrast` et `html-has-lang` de sévérité axe `serious` sont reclassées en `moderate`. Cette exception s’applique aux pages et aux parcours, dans les rapports et pour le seuil CI. Le JSON conserve la sévérité d’origine dans `impactOriginal`. Les violations restent présentes : elles ne bloquent plus au seuil `serious`, mais bloquent toujours au seuil `moderate`. Les autres hôtes et règles ne sont pas concernés.

## Lire le rapport global des plateformes

Le [script de synthèse globale](scripts/rapport-global.mjs) compare les audits des plateformes. Ses indicateurs aident à prioriser la revue ; **ils ne mesurent pas la conformité**.

- **Résultat des tests automatiques** : la cellule est verte au-dessus de 70 % de critères sans violation détectée, rouge sinon. Les critères en échec et les occurrences par sévérité sont détaillés à part.
- **Critères à vérifier humainement** : compte les critères hors tests automatiques qui font l’objet d’au moins un signalement. Les teintes indiquent un volume de revue : aucun, faible (1–8), moyen (9–17) ou élevé (18–26). Les signalements sur des critères déjà couverts sont présentés séparément.
- **Critères bloquants** : certains défauts peuvent empêcher l’accès au contenu ou à une fonction. Le [script de synthèse](scripts/synthese-plateformes.mjs) liste les critères concernés (`CRITERES_BLOQUANTS`) lorsqu’une heuristique, axe-core ou un signalement IA d’au moins 80 % de confiance les indique. Ces signalements restent à confirmer manuellement.
