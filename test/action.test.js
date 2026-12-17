import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const action = readFileSync(new URL('../action.yml', import.meta.url), 'utf8');

test("l'empreinte du cache utilise le verrou de l'action, même hors du dépôt appelant", () => {
  const script = action.match(/- name: Empreinte des dépendances\n[\s\S]*?      run: \|\n((?:        .*\n)+)/)?.[1];
  assert.ok(script);
  assert.match(action, /key: cypress-\$\{\{ runner\.os \}\}-\$\{\{ steps\.dependencies\.outputs\.hash \}\}/);

  const dossier = mkdtempSync(join(tmpdir(), 'rgaa-action-'));
  try {
    const cheminAction = join(dossier, 'action distante');
    const espace = join(dossier, 'dépôt appelant');
    const sortie = join(dossier, 'sortie');
    mkdirSync(cheminAction);
    mkdirSync(espace);
    writeFileSync(join(cheminAction, 'package-lock.json'), 'verrou de l’action');
    writeFileSync(join(espace, 'package-lock.json'), 'verrou du dépôt');
    const resultat = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
      cwd: espace,
      env: { ...process.env, GITHUB_ACTION_PATH: cheminAction, GITHUB_OUTPUT: sortie }
    });
    assert.equal(resultat.status, 0, resultat.stderr?.toString());
    const empreinte = createHash('sha256').update('verrou de l’action').digest('hex');
    assert.equal(readFileSync(sortie, 'utf8'), `hash=${empreinte}\n`);

    rmSync(join(cheminAction, 'package-lock.json'));
    const absent = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
      cwd: espace,
      env: { ...process.env, GITHUB_ACTION_PATH: cheminAction, GITHUB_OUTPUT: sortie }
    });
    assert.notEqual(absent.status, 0);
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
});

test("le seuil n'est appliqué que si l'audit a produit un code de sortie", () => {
  assert.match(action, /- name: Application du seuil d'échec\n      if: always\(\) && steps\.run\.outputs\.exit-code != ''\n      shell: bash\n      run: exit "\$\{\{ steps\.run\.outputs\.exit-code \}\}"/);
});

test("les installations CI utilisent une version de Node compatible avec Cypress", () => {
  const workflow = readFileSync(new URL('../.github/workflows/accessibility.yml', import.meta.url), 'utf8');
  assert.match(action, /node-version: 22/);
  assert.match(workflow, /node-version: 22/);
  assert.match(readFileSync(new URL('../.npmrc', import.meta.url), 'utf8'), /^legacy-peer-deps=true$/m);
});
