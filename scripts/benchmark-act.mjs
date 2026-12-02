#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { ACT_TO_AXE } from './act-rules.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORPUS_URL = 'https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases.json';

function parseArgs(argv) {
  const args = { rules: [], list: false };
  for (let i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case '--rule': args.rules.push(argv[++i]); break;
      case '--list': args.list = true; break;
      case '--help':
      case '-h':
        console.log('Usage: npm run test:act [-- --list] [-- --rule <ACT-rule-id> ...]');
        process.exit(0);
        break;
      default:
        throw new Error(`Option inconnue : ${argv[i]}`);
    }
  }
  return args;
}

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Téléchargement impossible (${response.status}) : ${url}`);
  return response.text();
}

function addBaseUrl(html, url) {
  if (/<base\b/i.test(html)) return html;
  const baseUrl = url.slice(0, url.lastIndexOf('/') + 1).replaceAll('&', '&amp;');
  const base = `<base href="${baseUrl}">`;
  return /<head\b[^>]*>/i.test(html)
    ? html.replace(/<head\b[^>]*>/i, (head) => `${head}${base}`)
    : `<head>${base}</head>${html}`;
}

async function downloadCases(cases, pagesDir) {
  let next = 0;
  let completed = 0;
  const worker = async () => {
    while (next < cases.length) {
      const current = cases[next++];
      const html = await fetchText(current.url);
      writeFileSync(join(pagesDir, `${current.testcaseId}.html`), addBaseUrl(html, current.url));
      completed++;
      if (completed % 25 === 0 || completed === cases.length) {
        console.log(`Cas ACT téléchargés : ${completed}/${cases.length}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, cases.length) }, worker));
}

function startServer(pagesDir) {
  const server = createServer((req, res) => {
    const file = join(pagesDir, basename(new URL(req.url, 'http://localhost').pathname));
    if (!existsSync(file)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(readFileSync(file));
  });
  return new Promise((resolveServer, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolveServer(server));
  });
}

function runCli(configPath, resultsPath, totalPages) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(process.execPath, [join(ROOT, 'bin/rgaa-ci.js'), '--config', configPath], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    let reportedPages = 0;
    const progress = setInterval(() => {
      if (!existsSync(resultsPath)) return;
      const currentPages = readFileSync(resultsPath, 'utf8').trim().split('\n').filter(Boolean).length;
      if (currentPages > reportedPages) {
        reportedPages = currentPages;
        console.log(`Pages ACT analysées : ${reportedPages}/${totalPages}`);
      }
    }, 5000);
    progress.unref();
    child.stdout.on('data', (data) => { stdout += data; });
    child.stderr.on('data', (data) => { stderr += data; });
    child.once('error', (error) => {
      clearInterval(progress);
      reject(error);
    });
    child.once('close', (status) => {
      clearInterval(progress);
      resolveRun({ status, stdout, stderr });
    });
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const ruleIds = args.rules.length ? [...new Set(args.rules)] : Object.keys(ACT_TO_AXE);
  for (const id of ruleIds) {
    if (!Object.hasOwn(ACT_TO_AXE, id)) {
      throw new Error(`Règle ACT non configurée : ${id}. Utilisez --list pour voir les règles disponibles.`);
    }
  }

  const corpus = JSON.parse(await fetchText(CORPUS_URL));
  const selectedRules = new Map(ruleIds.map((id) => [id, []]));
  for (const testcase of corpus.testcases) {
    if (
      selectedRules.has(testcase.ruleId) &&
      testcase.approved === true &&
      (testcase.expected === 'passed' || testcase.expected === 'failed')
    ) {
      selectedRules.get(testcase.ruleId).push(testcase);
    }
  }
  const cases = [...selectedRules.values()].flat();
  if (!cases.length) throw new Error('Aucun cas ACT approuvé trouvé pour les règles sélectionnées.');

  if (args.list) {
    for (const [id, items] of selectedRules) {
      const title = items[0]?.ruleName ?? '(aucun cas approuvé)';
      const failed = items.filter((item) => item.expected === 'failed').length;
      const passed = items.filter((item) => item.expected === 'passed').length;
      console.log(`${id} | ${title} | ${items.length} cas approuvés : ${failed} failed, ${passed} passed`);
    }
    return;
  }

  const tmp = mkdtempSync(join(tmpdir(), 'rgaa-ci-act-'));
  const pagesDir = join(tmp, 'pages');
  const outputDir = join(tmp, 'report');
  mkdirSync(pagesDir);
  let server;
  try {
    console.log(`Téléchargement de ${cases.length} cas ACT approuvés depuis le corpus W3C…`);
    await downloadCases(cases, pagesDir);
    server = await startServer(pagesDir);
    const base = `http://127.0.0.1:${server.address().port}`;
    const configPath = join(tmp, 'config.json');
    writeFileSync(configPath, JSON.stringify({
      urls: cases.map((item) => `${base}/${item.testcaseId}.html`),
      output: outputDir,
      failOn: 'any',
      html: false,
      quiet: true,
      waitAfterLoad: 0,
      interactions: false,
      timeout: 30000
    }));

    const cli = await runCli(configPath, join(outputDir, '.rgaa-results.ndjson'), cases.length);
    const reportPath = join(outputDir, 'rgaa-report.json');
    if (!existsSync(reportPath)) {
      throw new Error(`Le rapport rgaa-ci est absent (code ${cli.status}).\n${cli.stdout}\n${cli.stderr}`);
    }
    if (![0, 1].includes(cli.status)) {
      throw new Error(`Échec d'exécution de rgaa-ci (code ${cli.status}).\n${cli.stdout}\n${cli.stderr}`);
    }
    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    if (report.totals.pageErrors || report.pages.length !== cases.length) {
      throw new Error(
        `Pages ACT non analysées : ${report.pages.length}/${cases.length}; ` +
        `erreurs=${report.totals.pageErrors}. ${JSON.stringify(report.errors)}`
      );
    }

    const byUrl = new Map(report.pages.map((page) => [page.url, page]));
    let discrepancies = 0;
    for (const [id, items] of selectedRules) {
      const axeRules = ACT_TO_AXE[id].axe;
      for (const item of items) {
        const page = byUrl.get(`${base}/${item.testcaseId}.html`);
        const foundRules = page.violations.map((violation) => violation.rule).filter((rule) => axeRules.includes(rule));
        const expectedFailure = item.expected === 'failed';
        const actualFailure = foundRules.length > 0;
        if (expectedFailure !== actualFailure) {
          discrepancies++;
          console.log(
            `ÉCART ${id} / ${item.testcaseId} : ACT=${item.expected}, ` +
            `axe=${actualFailure ? foundRules.join(',') : 'aucune violation correspondante'} — ${item.url}`
          );
        }
      }
      console.log(
        `${id} | ${items[0]?.ruleName} | ${items.length} cas comparés | ` +
        `règles axe : ${axeRules.join(', ')}`
      );
    }
    console.log(`Écarts ACT / axe : ${discrepancies}/${cases.length}`);
    if (discrepancies) process.exitCode = 1;
  } finally {
    if (server) await new Promise((resolveClose, reject) =>
      server.close((error) => error ? reject(error) : resolveClose()));
    rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`Benchmark ACT interrompu : ${error.message}`);
  process.exitCode = 2;
});
