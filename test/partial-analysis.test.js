import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES_DIR = join(ROOT, 'test', 'fixtures');
const TMP_DIR = join(ROOT, 'test', '.tmp-analyse-partielle');

test('une analyse partielle retourne une erreur d’exécution', { timeout: 300_000 }, async () => {
  const server = http.createServer((req, res) => {
    const fichier = join(FIXTURES_DIR, basename(new URL(req.url, 'http://localhost').pathname));
    if (!existsSync(fichier)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(readFileSync(fichier));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const reachableUrl = `http://127.0.0.1:${server.address().port}/page-saine.html`;
  const unreachableUrl = 'http://127.0.0.1:1/introuvable.html';

  try {
    rmSync(TMP_DIR, { recursive: true, force: true });
    mkdirSync(TMP_DIR, { recursive: true });
    const output = join(TMP_DIR, 'rapport');
    const confPath = join(TMP_DIR, 'config.json');
    writeFileSync(confPath, JSON.stringify({
      urls: [reachableUrl, unreachableUrl],
      output,
      html: false,
      quiet: false,
      waitAfterLoad: 0,
      interactions: false
    }, null, 2));

    const run = await new Promise((done) => {
      const child = spawn(process.execPath, [join(ROOT, 'bin', 'rgaa-ci.js'), '--config', confPath], { cwd: ROOT });
      let stdout = '', stderr = '';
      child.stdout.on('data', (data) => { stdout += data; });
      child.stderr.on('data', (data) => { stderr += data; });
      child.on('close', (status) => done({ status, stdout, stderr }));
    });

    const jsonPath = join(output, 'rgaa-report.json');
    assert.ok(existsSync(jsonPath), `rapport JSON absent\n${run.stdout}\n${run.stderr}`);
    const report = JSON.parse(readFileSync(jsonPath, 'utf8'));
    assert.equal(report.pages.length, 1);
    assert.equal(report.totals.pageErrors, 1);
    assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
    assert.match(run.stderr, /Analyse incomplète/);
    assert.doesNotMatch(run.stdout, /SUCCÈS/);
  } finally {
    server.close();
    rmSync(TMP_DIR, { recursive: true, force: true });
  }
});
