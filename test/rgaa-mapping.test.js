import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  AXE_TO_RGAA,
  AXE_EXPERIMENTAL_RULES,
  AXE_INCOMPLETE_RULES,
  AXE_REVIEW_RULES,
  BEST_PRACTICE_RULES,
  coveredCriteria,
  mapIncompleteRule
} from '../src/rgaa-mapping.js';
import { ACT_TO_AXE } from '../scripts/act-rules.js';

const require = createRequire(import.meta.url);
const axe = require('axe-core');
const axeRules = new Map(axe._audit.rules.map((rule) => [rule.id, rule]));
const RUN_ONLY_TAGS = new Set(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);

test('chaque règle de violation mappée est exécutable et peut produire une violation', () => {
  for (const id of Object.keys(AXE_TO_RGAA)) {
    if (id.startsWith('rgaa-')) continue;
    const rule = axeRules.get(id);
    assert.ok(rule, `${id} n'existe pas dans la version axe-core installée`);
    assert.ok(!rule.tags.includes('deprecated'), `${id} est dépréciée et exclue par axe-core`);
    assert.ok(!rule.reviewOnFail, `${id} produit seulement un résultat incomplete, pas une violation`);

    const explicitementActivee =
      BEST_PRACTICE_RULES.includes(id) || Object.hasOwn(AXE_EXPERIMENTAL_RULES, id);
    const incluseParRunOnly = rule.tags.some((tag) => RUN_ONLY_TAGS.has(tag));
    assert.ok(
      explicitementActivee || incluseParRunOnly,
      `${id} n'est ni incluse dans runOnly ni activée explicitement`
    );
  }
});

test('les règles reviewOnFail sont routées vers « à vérifier », hors couverture automatique', () => {
  for (const id of Object.keys(AXE_REVIEW_RULES)) {
    const rule = axeRules.get(id);
    assert.ok(rule, `${id} n'existe pas dans la version axe-core installée`);
    assert.ok(rule.reviewOnFail, `${id} ne produit pas de résultat incomplete`);
    assert.ok(!Object.hasOwn(AXE_TO_RGAA, id), `${id} ne doit pas compter comme violation automatique`);
  }

  for (const id of Object.keys(AXE_INCOMPLETE_RULES)) {
    assert.ok(axeRules.has(id), `${id} n'existe pas dans la version axe-core installée`);
  }
});

test('les résultats incomplete ARIA sont couverts par des signalements non bloquants', () => {
  assert.deepEqual(AXE_INCOMPLETE_RULES['aria-valid-attr-value'].rgaa, ['8.2']);
  assert.ok(axeRules.has('aria-valid-attr-value'), 'aria-valid-attr-value n’existe pas dans axe-core');
  assert.ok(!Object.hasOwn(AXE_REVIEW_RULES, 'aria-valid-attr-value'));
});

test('les résultats incomplets des règles mappées ou expérimentales sont associés à leurs critères', () => {
  assert.deepEqual(mapIncompleteRule('p-as-heading'), AXE_EXPERIMENTAL_RULES['p-as-heading']);
  assert.deepEqual(mapIncompleteRule('image-alt'), AXE_TO_RGAA['image-alt']);
  assert.deepEqual(mapIncompleteRule('color-contrast'), AXE_INCOMPLETE_RULES['color-contrast']);
  assert.equal(mapIncompleteRule('règle-inconnue'), null);
});

test('le critère 4.10 est signalé à vérifier et non compté comme automatique', () => {
  const { auto, review } = coveredCriteria();
  assert.ok(!auto.includes('4.10'));
  assert.ok(review.includes('4.10'));
});

test('le contraste des composants 3.3 reste un signalement à vérifier', () => {
  const { auto, review } = coveredCriteria();
  assert.ok(!auto.includes('3.3'));
  assert.ok(review.includes('3.3'));
});

test('les correspondances du corpus ACT ciblent des règles axe actives et mappées', () => {
  for (const [actId, { axe: ids }] of Object.entries(ACT_TO_AXE)) {
    assert.match(actId, /^[a-z0-9]{6}$/);
    for (const id of ids) {
      assert.ok(Object.hasOwn(AXE_TO_RGAA, id), `${actId} → ${id} n'est pas mappée au RGAA`);
      const rule = axeRules.get(id);
      assert.ok(rule, `${actId} → ${id} n'existe pas dans axe-core`);
      assert.ok(!rule.tags.includes('deprecated'), `${actId} → ${id} est dépréciée`);
      assert.ok(!rule.reviewOnFail, `${actId} → ${id} ne peut pas produire une violation déterministe`);
    }
  }
});
