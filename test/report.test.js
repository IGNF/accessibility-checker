import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildHtmlReport, buildManualAuditCsv, writeManualAuditCsv } from '../src/report.js';

const pages = [
  {
    url: 'https://exemple.fr/', violations: [{ rule: 'image-alt', rgaaCriteria: ['1.1'], help: 'Alternative absente', nodes: [{ target: 'img' }] }],
    findings: [{ criterion: '1.3', source: 'ia', target: 'img', message: 'Pertinence à vérifier' }],
    passesCount: 0, incompleteCount: 0
  },
  { url: 'https://exemple.fr/', parcours: '=formulaire', violations: [], interactions: { aborted: 'interrompu' } }
];
const summary = {
  date: '2026-01-01', referential: 'RGAA', config: { failOn: 'serious', maxViolations: 0 },
  totals: { pages: 1, violationsBySeverity: { critical: 0, serious: 0, moderate: 0, minor: 0 }, violationsAboveThreshold: 0 },
  coverage: { auto: ['1.1'], review: ['1.3'], total: 106 }, manualAudit: { file: 'grille-audit-manuel.csv' },
  pages, errors: [{ url: 'https://exemple.fr/erreur', error: 'indisponible' }]
};

test('grille manuelle : 106 critères par page, parcours et erreur, sans verdict automatique', () => {
  const lignes = buildManualAuditCsv(summary).replace(/^\uFEFF/, '').trimEnd().split('\r\n');
  assert.equal(lignes.length, 1 + 3 * 106);
  assert.ok(lignes.slice(1).every((ligne) => ligne.endsWith(';"";""')));
  assert.ok(lignes.some((ligne) => ligne.includes('"1.1";"Images"') && ligne.includes('image-alt : Alternative absente : img')));
  assert.ok(lignes.some((ligne) => ligne.includes('"1.3";"Images"') && ligne.includes('ia : img : Pertinence à vérifier')));
  assert.ok(lignes.some((ligne) => ligne.includes('"\'=formulaire";"interrompu"')));
  assert.ok(lignes.some((ligne) => ligne.includes('"https://exemple.fr/erreur";"";"indisponible"')));
});

test('une grille existante et ses verdicts ne sont pas écrasés', (t) => {
  const dossier = mkdtempSync(join(tmpdir(), 'rgaa-grille-'));
  t.after(() => rmSync(dossier, { recursive: true, force: true }));
  const fichier = join(dossier, 'grille.csv');
  assert.equal(writeManualAuditCsv(fichier, summary), true);
  writeFileSync(fichier, 'verdict renseigné');
  assert.equal(writeManualAuditCsv(fichier, summary), false);
  assert.equal(readFileSync(fichier, 'utf8'), 'verdict renseigné');
});

test('le rapport explique la couverture partielle et référence la grille', () => {
  const html = buildHtmlReport(summary);
  assert.match(html, /Couverture partielle/);
  assert.match(html, /ne mesurent pas la conformité/);
  assert.match(html, /href="grille-audit-manuel\.csv"/);
  assert.match(html, /Les verdicts ne sont pas calculés par l'outil/);
});