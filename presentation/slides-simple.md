---
marp: true
theme: default
paginate: true
lang: fr
title: rgaa-ci — Tester ses propres tests
style: |
  section { font-size: 28px; }
  h1 { color: #000091; }
  h2 { color: #000091; border-bottom: 3px solid #e1000f; padding-bottom: 4px; }
  section.lead h1 { font-size: 60px; }
  section.lead p { font-size: 30px; }
  strong { color: #e1000f; }
  table { font-size: 24px; }
  footer { color: #666; font-size: 14px; }
footer: rgaa-ci · IGNF/accessibility-checker · 2026
---

<!-- _class: lead -->
<!-- _paginate: false -->

# rgaa-ci

## Comment faire confiance à un outil qui dit « non conforme » ?

En testant ses propres tests.

---

## Le problème

- axe-core parle **WCAG**, le RGAA parle **critères**
- Le lien entre les deux est fait maison → **source d'erreur**
- Un outil qui bloque une CI n'a pas le droit de se tromper

---

## Les 6 étapes du chemin

1. Une **règle stricte** dès le départ
2. Se confronter aux **audits manuels**
3. Tester les tests : **injection de défauts**
4. **Deux niveaux** de résultat : violation / à vérifier
5. **Re-mesurer** après chaque évolution
6. Valider à **l'échelle**

---

## Étape 1 — Une règle stricte dès le départ

Une règle axe ne devient bloquante que si une violation **prouve** l'échec du critère RGAA.

- Jugement humain (alt pertinent, lien explicite…) → **jamais bloquant**
- Chaque ligne du mapping cite le critère et justifie son choix

---

## Étape 2 — Se confronter aux audits manuels

Comparaison avec de vraies grilles d'audit (cartosp, cartes.gouv) :

- Rappel au départ : **≈ 5 %** des non-conformités détectées
- Faux positifs : **≈ 0**

On a **mesuré** la limite au lieu de la supposer.

---

## Étape 3 — Tester les tests : injection de défauts

- **1 page HTML cassée par critère** + **1 page saine**
- L'outil doit trouver **le bon critère** sur chaque page cassée
- …et **rien** sur la page saine

`npm run test:fixtures` → **37/37**

---

## Étape 4 — Deux niveaux de résultat

| Niveau | Contenu | CI |
|---|---|---|
| **Violation** | 29 critères prouvés | bloque |
| **À vérifier** | heuristiques + IA (25 critères) | n'a jamais bloqué |

L'IA est testée aussi : pipeline mocké + 6 pages « jugement » → **6/6**

---

## Étape 5 — Re-mesurer après chaque évolution

| Site | Avant | Après |
|---|---|---|
| cartes.gouv.fr | 4 % | 20 % |
| cartosp (audit 2026) | ~5 % | **35 %** |

Chaque divergence restante est **expliquée** (site modifié depuis l'audit, hors portée statique…).

---

## Étape 6 — Valider à l'échelle

- **12 plateformes**, 119 pages, coût IA ≈ 1 $
- Comparé aux **déclarations d'accessibilité publiées** : 161 NC citées → 19 % concordantes, 19 % signalées, reste hors portée
- Versions figées : `v1` (sans IA), `v2` (avec IA)

---

## Ce qui rend l'outil « trustable »

1. Une **règle explicite** de ce qui bloque ou non
2. Des **tests qui testent les tests** (pages cassées / page saine)
3. Une **vérité terrain** : audits manuels et déclarations publiées
4. Des **limites mesurées et dites** : ~35 % de rappel, 0 faux positif
5. Tout est **reproductible** : `npm run test:*`, sorties archivées, tags

---

<!-- _class: lead -->
<!-- _paginate: false -->

# Merci

`github.com/IGNF/accessibility-checker`
