import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareReports, validateReport } from '../src/baseline.js';

function report(pages) {
  return { pages };
}

function page(url, violations, parcours) {
  return { url, violations, ...(parcours ? { parcours } : {}) };
}

function violation(rule, target, impact = 'serious') {
  return {
    rule,
    impact,
    rgaaCriteria: ['8.2'],
    nodeCount: 1,
    nodes: [{ target }]
  };
}

test('compare les occurrences par URL, parcours, règle et cible', () => {
  const baseline = report([
    page('https://exemple.fr/', [violation('image-alt', 'img.logo')]),
    page('https://exemple.fr/', [violation('button-name', 'button.submit')], 'formulaire')
  ]);
  const current = report([
    page('https://exemple.fr/', [
      violation('image-alt', 'img.logo'),
      violation('link-name', 'a.nouveau')
    ]),
    page('https://exemple.fr/', [violation('button-name', 'button.submit')], 'formulaire')
  ]);

  const diff = compareReports(current, baseline);
  assert.deepEqual(diff.newViolations.map(({ rule, target }) => ({ rule, target })), [
    { rule: 'link-name', target: 'a.nouveau' }
  ]);
  assert.deepEqual(diff.resolvedViolations, []);
});

test('compare un rapport versionné à un rapport historique RGAA 4.1', () => {
  const pages = [page('https://exemple.fr/', [violation('image-alt', 'img.logo')])];
  const current = { ...report(pages), rgaaVersion: '4.1' };
  const baseline = { ...report(pages), referential: 'RGAA 4.1 (critères automatisables via axe-core/Cypress)' };

  assert.deepEqual(compareReports(current, baseline), { newViolations: [], resolvedViolations: [] });
});

test('rejette une baseline d’un autre référentiel même si les occurrences coïncident', () => {
  const pages = [page('https://exemple.fr/', [violation('image-alt', 'img.logo')])];
  const current = { ...report(pages), rgaaVersion: '4.1' };
  for (const reference of [
    { rgaaVersion: '5.0-beta', referential: 'RGAA 4.1' },
    { referential: 'RGAA 5 (bêta)' }
  ]) {
    const baseline = { ...report(pages), ...reference };
    assert.throws(() => validateReport(baseline, 'Baseline'), /Baseline : référentiel incompatible/);
    assert.throws(() => compareReports(current, baseline), /Baseline : référentiel incompatible/);
  }
});

test('signale les corrections et les augmentations du nombre de nœuds', () => {
  const baseline = report([
    page('https://exemple.fr/', [
      { ...violation('image-alt', 'img.logo'), nodeCount: 2 },
      violation('link-name', 'a.ancien')
    ])
  ]);
  const current = report([
    page('https://exemple.fr/', [
      { ...violation('image-alt', 'img.logo'), nodeCount: 3 }
    ])
  ]);

  const diff = compareReports(current, baseline);
  assert.deepEqual(diff.newViolations.map(({ rule, target }) => ({ rule, target })), [
    { rule: 'image-alt', target: null }
  ]);
  assert.deepEqual(diff.resolvedViolations.map(({ rule, target }) => ({ rule, target })), [
    { rule: 'link-name', target: 'a.ancien' }
  ]);
});

test('rejette un rapport sans pages ou dont les violations sont mal formées', () => {
  assert.throws(() => validateReport({}), /tableau "pages"/);
  assert.throws(
    () => validateReport(report([page('https://exemple.fr/', [{ rule: 'image-alt' }])])),
    /tableau "nodes"/
  );
});

test('ne classe pas une violation comme résolue si la page de la baseline est inaccessible', () => {
  const baseline = report([
    page('https://exemple.fr/', [violation('image-alt', 'img.logo')])
  ]);
  const current = report([]);

  const diff = compareReports(current, baseline, {
    unavailablePages: [{ url: 'https://exemple.fr/', error: 'inaccessible' }]
  });
  assert.deepEqual(diff, { newViolations: [], resolvedViolations: [] });
});
