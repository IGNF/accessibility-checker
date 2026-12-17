import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquerSeveriteMetier } from '../src/severity.js';

test('les deux projets classent les règles ciblées comme modérées en conservant la sévérité initiale', () => {
  for (const url of ['https://catalogue-archivage.ign.fr/login', 'http://prod-si-patrimoine-app.ign.fr:8080/']) {
    for (const rule of ['color-contrast', 'html-has-lang']) {
      const violation = { rule, impact: 'serious', nodeCount: 1 };
      assert.deepEqual(appliquerSeveriteMetier(url, violation), {
        rule, impact: 'moderate', impactOriginal: 'serious', nodeCount: 1
      });
      assert.equal(violation.impact, 'serious');
    }
  }
});

test('les autres sites et sous-domaines conservent la sévérité axe', () => {
  const violation = { rule: 'color-contrast', impact: 'serious' };
  for (const url of ['https://exemple.fr/', 'https://autre.catalogue-archivage.ign.fr/', 'https://catalogue-archivage.ign.fr.exemple.fr/']) {
    assert.strictEqual(appliquerSeveriteMetier(url, violation), violation);
  }
});

test('les autres règles et niveaux de sévérité restent inchangés', () => {
  for (const violation of [
    { rule: 'button-name', impact: 'serious' },
    { rule: 'color-contrast', impact: 'critical' },
    { rule: 'html-has-lang', impact: 'minor' },
    { rule: 'color-contrast', impact: 'moderate', impactOriginal: 'serious' }
  ]) {
    assert.strictEqual(appliquerSeveriteMetier('https://catalogue-archivage.ign.fr/', violation), violation);
  }
});