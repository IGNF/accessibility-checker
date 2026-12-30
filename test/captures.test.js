import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TMP_DIR = join(ROOT, 'test', '.tmp-captures');
// Sans attribut lang (html-has-lang vise la page entière), avec un texte peu contrasté
// et une modale révélée en fondu (requestAnimationFrame + transition) : ce fondu doit
// toujours s'achever après une capture, sinon le texte de la modale échappe à l'analyse.
const PAGE = `<!doctype html>
<html>
<head>
  <meta charset="utf-8"><title>Test des captures</title>
  <style>
    dialog { opacity: 0; transition: opacity .2s; }
    dialog.visible { opacity: 1; }
  </style>
</head>
<body>
  <main>
    <h1>Page de test</h1>
    <p style="color:#aaa;background:#fff">Texte gris clair sur fond blanc.</p>
    <button type="button" aria-haspopup="dialog" aria-controls="dlg" id="ouvrir">Ouvrir les réglages</button>
    <dialog id="dlg" aria-labelledby="dlg-titre">
      <h2 id="dlg-titre">Réglages</h2>
      <p style="color:#bbb;background:#fff">Texte pâle dans la modale.</p>
      <button type="button" id="fermer">Fermer</button>
    </dialog>
  </main>
  <script>
    const dlg = document.getElementById('dlg');
    document.getElementById('ouvrir').addEventListener('click', () => {
      dlg.showModal();
      requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.add('visible')));
    });
    document.getElementById('fermer').addEventListener('click', () => { dlg.classList.remove('visible'); dlg.close(); });
  </script>
</body>
</html>`;

/** Dimensions lues dans l'en-tête IHDR d'un PNG. */
function pngSize(path) {
  const b = readFileSync(path);
  assert.equal(b.toString('latin1', 1, 4), 'PNG');
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

const cli = (args) => new Promise((done) => {
  const child = spawn(process.execPath, [join(ROOT, 'bin', 'rgaa-ci.js'), ...args], { cwd: ROOT });
  let stdout = '', stderr = '';
  child.stdout.on('data', (data) => { stdout += data; });
  child.stderr.on('data', (data) => { stderr += data; });
  child.on('close', (status) => done({ status, stdout, stderr }));
});

test('--max-captures refuse une valeur qui n’est pas un entier positif', async () => {
  const result = await cli(['--url', 'http://127.0.0.1:9/', '--max-captures', '-1']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--max-captures/);
});

test('capture chaque élément fautif visible, y compris dans une modale, sans changer les résultats, et permet de désactiver les captures', { timeout: 300_000 }, async () => {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(PAGE);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`;

  const run = async (name, args = []) => {
    const output = join(TMP_DIR, name);
    const confPath = join(TMP_DIR, `${name}.json`);
    writeFileSync(confPath, JSON.stringify({
      urls: [`${base}/a`, `${base}/b`],
      output,
      failOn: 'any',
      quiet: true,
      waitAfterLoad: 0
    }, null, 2));
    const result = await cli(['--config', confPath, ...args]);
    const reportPath = join(output, 'rgaa-report.json');
    assert.ok(existsSync(reportPath), `rapport absent\n${result.stdout}\n${result.stderr}`);
    return { ...result, output, report: JSON.parse(readFileSync(reportPath, 'utf8')) };
  };
  const node = (page, rule) => page.violations.find((v) => v.rule === rule && !v.state)?.nodes[0];
  const nodeModale = (page) => page.violations.find((v) => v.rule === 'color-contrast' && /modale/.test(v.state ?? ''))?.nodes[0];
  const occurrences = (report) => report.pages.flatMap((p) => p.violations.map((v) => `${p.url}|${v.rule}|${v.state ?? ''}|${v.nodeCount}`)).sort();

  try {
    rmSync(TMP_DIR, { recursive: true, force: true });
    mkdirSync(TMP_DIR, { recursive: true });

    const avec = await run('avec');
    assert.equal(avec.status, 1, `${avec.stdout}\n${avec.stderr}`);
    const [a, b] = avec.report.pages;
    const contraste = node(a, 'color-contrast');
    assert.ok(contraste?.capture, `capture absente : ${JSON.stringify(a.violations)}`);
    assert.match(contraste.capture.file, /^captures\/\d{3}-color-contrast\.png$/);
    assert.ok(contraste.contrast.ratio < 4.5);
    const taille = pngSize(join(avec.output, contraste.capture.file));
    assert.deepEqual(taille, { width: contraste.capture.width, height: contraste.capture.height });
    assert.ok(taille.height < 720, 'la capture doit cadrer l’élément, pas tout l’écran');

    const lang = node(a, 'html-has-lang');
    assert.ok(lang, 'violation html-has-lang attendue');
    assert.equal(lang.capture?.page, true, 'un défaut global est illustré par une vue de la page');
    assert.match(lang.capture.file, /^captures\/\d{3}-vue-page\.png$/);
    const vue = pngSize(join(avec.output, lang.capture.file));
    assert.deepEqual(vue, { width: lang.capture.width, height: lang.capture.height });
    // CDP arrondit la zone mise à l’échelle dans le runner Cypress.
    assert.ok(Math.abs(vue.width - 1280) <= 1 && Math.abs(vue.height - 720) <= 1,
      `la capture doit couvrir le viewport : ${vue.width} × ${vue.height}`);
    assert.notEqual(node(b, 'html-has-lang').capture.file, lang.capture.file, 'une vue par page');

    // Le fondu de la modale s'achève malgré les captures déjà faites, sur chaque page
    const modale = nodeModale(a);
    assert.ok(modale?.capture, `contraste de la modale non détecté ou non capturé : ${JSON.stringify(a.violations)}`);
    assert.ok(nodeModale(b), `contraste de la modale non détecté sur la seconde page : ${JSON.stringify(b.violations)}`);

    // Mêmes occurrences sur la seconde URL : les fichiers sont réutilisés, aucun doublon sur le disque
    assert.equal(node(b, 'color-contrast').capture.file, contraste.capture.file);
    assert.equal(nodeModale(b).capture.file, modale.capture.file);
    const fichiers = readdirSync(join(avec.output, 'captures')).filter((f) => !f.endsWith('-vue-page.png'));
    assert.deepEqual(fichiers.sort(), [contraste.capture.file, modale.capture.file].map((f) => f.split('/')[1]).sort());
    assert.match(readFileSync(join(avec.output, 'rgaa-report.html'), 'utf8'), /<img src="captures\/\d{3}-color-contrast\.png"/);
    assert.equal(avec.report.config.captures, 50);

    const sans = await run('sans', ['--no-captures']);
    assert.equal(sans.status, 1, `${sans.stdout}\n${sans.stderr}`);
    assert.ok(sans.report.pages.every((p) => p.violations.every((v) => v.nodes.every((n) => !n.capture))));
    assert.ok(node(sans.report.pages[0], 'color-contrast').contrast, 'la mesure de contraste reste rapportée');
    // Les captures ne changent pas les résultats de l'audit
    assert.deepEqual(occurrences(avec.report), occurrences(sans.report));
    assert.ok(!existsSync(join(sans.output, 'captures')));
    assert.equal(sans.report.config.captures, 0);
  } finally {
    server.close();
    rmSync(TMP_DIR, { recursive: true, force: true });
  }
});
