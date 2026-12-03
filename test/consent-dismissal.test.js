import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TMP_DIR = join(ROOT, 'test', '.tmp-consent-dismissal');
const PAGE = `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Test du bandeau de consentement</title></head>
<body>
  <div role="dialog" aria-modal="true" aria-label="Gestion des cookies">
    <h2>Gestion des cookies</h2>
    <p>Nous utilisons des cookies pour améliorer votre expérience.</p>
    <button id="accept">Tout accepter</button>
    <button id="reject">Tout refuser</button>
    <button></button>
  </div>
  <main><h1>Page de test</h1></main>
  <script>
    document.querySelectorAll('#accept, #reject').forEach((button) => {
      button.addEventListener('click', () => {
        document.querySelector('[role="dialog"]').remove();
      });
    });
  </script>
</body>
</html>`;

test('refuse le bandeau avant l’audit et permet de désactiver ce comportement', { timeout: 300_000 }, async () => {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(PAGE);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${server.address().port}/`;

  const run = async (name, args = []) => {
    const output = join(TMP_DIR, name);
    const confPath = join(TMP_DIR, `${name}.json`);
    writeFileSync(confPath, JSON.stringify({
      urls: [url],
      output,
      failOn: 'any',
      html: false,
      quiet: true,
      waitAfterLoad: 0
    }, null, 2));
    const result = await new Promise((done) => {
      const child = spawn(
        process.execPath,
        [join(ROOT, 'bin', 'rgaa-ci.js'), '--config', confPath, ...args],
        { cwd: ROOT }
      );
      let stdout = '', stderr = '';
      child.stdout.on('data', (data) => { stdout += data; });
      child.stderr.on('data', (data) => { stderr += data; });
      child.on('close', (status) => done({ status, stdout, stderr }));
    });
    const reportPath = join(output, 'rgaa-report.json');
    assert.ok(existsSync(reportPath), `rapport absent\n${result.stdout}\n${result.stderr}`);
    return { ...result, report: JSON.parse(readFileSync(reportPath, 'utf8')) };
  };

  try {
    rmSync(TMP_DIR, { recursive: true, force: true });
    mkdirSync(TMP_DIR, { recursive: true });

    const automatic = await run('automatique');
    assert.equal(automatic.status, 0, `${JSON.stringify(automatic.report.pages[0].violations)}\n${automatic.stdout}\n${automatic.stderr}`);
    assert.deepEqual(automatic.report.pages[0].interactions.consentDismissal, {
      status: 'refusal-clicked',
      button: 'Tout refuser'
    });
    assert.ok(!automatic.report.pages[0].violations.some((v) => v.rule === 'button-name'));

    const disabled = await run('desactive', ['--no-dismiss-consent']);
    assert.equal(disabled.status, 1, `${disabled.stdout}\n${disabled.stderr}`);
    assert.deepEqual(disabled.report.pages[0].interactions.consentDismissal, {
      status: 'disabled'
    });
    assert.ok(disabled.report.pages[0].violations.some((v) => v.rule === 'button-name'));
  } finally {
    server.close();
    rmSync(TMP_DIR, { recursive: true, force: true });
  }
});
