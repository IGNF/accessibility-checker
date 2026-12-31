import cypress from 'cypress';
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHtmlReport, writeManualAuditCsv } from './report.js';
import { runCrossPageChecks } from './cross-page-checks.js';
import { runAiChecks } from './ai-checker.js';
import { coveredCriteria } from './rgaa-mapping.js';
import { compareReports } from './baseline.js';
import { appliquerSeveriteMetier } from './severity.js';
import { VERSION_RGAA_4_1, LIBELLE_RGAA_4_1 } from './referentiel-rgaa.js';

const PKG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const SEVERITY_ORDER = ['minor', 'moderate', 'serious', 'critical'];

/** true si `impact` atteint ou dépasse le seuil `failOn`. */
function reachesThreshold(impact, failOn) {
  if (failOn === 'any') return true;
  return SEVERITY_ORDER.indexOf(impact) >= SEVERITY_ORDER.indexOf(failOn);
}

/**
 * Ne conserve que les captures référencées par le rapport (une tentative rejouée en
 * laisse d'orphelines) et retourne leur nombre.
 */
function cleanCaptures(capturesDir, pages) {
  const used = new Set(pages.flatMap((p) => [
    ...p.violations.flatMap((v) => v.nodes.map((n) => n.capture?.file)),
    ...(p.findings ?? []).map((f) => f.capture?.file)
  ]).filter(Boolean));
  if (!existsSync(capturesDir)) return used.size;
  for (const f of readdirSync(capturesDir)) {
    if (!used.has(`captures/${f}`)) rmSync(join(capturesDir, f), { recursive: true, force: true });
  }
  if (!readdirSync(capturesDir).length) rmSync(capturesDir, { recursive: true, force: true });
  return used.size;
}

export async function runAudit(conf) {
  const outputDir = resolve(conf.output);
  mkdirSync(outputDir, { recursive: true });

  // Les résultats sont échangés avec le processus Cypress via un fichier NDJSON
  const resultsFile = join(outputDir, '.rgaa-results.ndjson');
  rmSync(resultsFile, { force: true });
  const capturesDir = join(outputDir, 'captures');
  rmSync(capturesDir, { recursive: true, force: true });
  const captures = conf.captures !== false && conf.maxCaptures !== 0;

  if (!conf.quiet) console.log(`▶ Audit Cypress de ${conf.urls.length} page(s)${conf.parcours?.length ? ` et ${conf.parcours.length} parcours` : ''} …`);

  // Identifiants SSO transmis par l'environnement hérité (préfixe CYPRESS_), pas en argument de ligne de commande
  if (conf.login) {
    process.env.CYPRESS_RGAA_LOGIN_USER = process.env.RGAA_LOGIN_USER;
    process.env.CYPRESS_RGAA_LOGIN_PASSWORD = process.env.RGAA_LOGIN_PASSWORD;
  }

  const options = {
    project: PKG_ROOT,
    quiet: conf.quiet,
    config: {
      viewportWidth: conf.viewportSize.width,
      viewportHeight: conf.viewportSize.height,
      pageLoadTimeout: conf.timeout,
      // Une page qui échoue (SSO lent, SPA non rendue…) est rejouée une fois avant d'être déclarée inaccessible
      retries: { runMode: 1, openMode: 0 },
      video: false,
      // RGAA_DEBUG=1 : capture d'écran du navigateur à chaque échec (diagnostic SSO, SPA…)
      screenshotOnRunFailure: !!process.env.RGAA_DEBUG,
      screenshotsFolder: join(outputDir, 'captures-echecs')
    },
    env: {
      rgaa: {
        urls: conf.urls,
        ignoreRules: conf.ignoreRules,
        httpHeaders: conf.httpHeaders,
        basicAuth: conf.basicAuth,
        login: conf.login,
        waitAfterLoad: conf.waitAfterLoad,
        dismissConsent: conf.dismissConsent,
        interactions: conf.interactions !== false,
        avantAnalyse: conf.avantAnalyse,
        parcours: conf.parcours ?? [],
        captures: captures ? { max: conf.maxCaptures ?? 50, dir: capturesDir } : null,
        ai: conf.ai?.enabled ? { maxItemsPerPage: conf.ai.maxItemsPerPage } : null,
        resultsFile
      }
    }
  };

  // Electron est déprécié par Cypress : Chrome par défaut (RGAA_BROWSER pour en choisir un autre), Electron en repli
  const browser = process.env.RGAA_BROWSER || 'chrome';
  let run = await cypress.run({ ...options, browser });
  if (run.status === 'failed' && run.totalTests === undefined && browser !== 'electron') {
    if (!conf.quiet) console.warn(`⚠ Navigateur « ${browser} » introuvable, repli sur Electron (déprécié).`);
    run = await cypress.run({ ...options, browser: 'electron' });
  }

  if (run.status === 'failed' && run.failures) {
    throw new Error(`Cypress n'a pas pu s'exécuter : ${run.message}`);
  }

  const pages = existsSync(resultsFile)
    ? readFileSync(resultsFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
    : [];
  for (const page of pages) {
    page.violations = page.violations.map((violation) => appliquerSeveriteMetier(page.url, violation));
  }
  rmSync(resultsFile, { force: true });
  const capturesCount = cleanCaptures(capturesDir, pages);

  // URLs / parcours sans résultat = test Cypress en échec (page inaccessible, étape introuvable…)
  const analyzed = new Set(pages.filter((p) => !p.parcours).map((p) => p.url));
  const parcoursDone = new Set(pages.filter((p) => p.parcours).map((p) => p.parcours));
  const errors = [
    ...conf.urls.filter((u) => !analyzed.has(u)).map((url) => ({ url, error: 'analyse impossible (voir la sortie Cypress)' })),
    ...(conf.parcours ?? []).filter((pc) => !parcoursDone.has(pc.nom)).map((pc) => ({ url: pc.url, parcours: pc.nom, error: 'parcours interrompu (voir la sortie Cypress)' }))
  ];
  for (const e of errors) console.error(`  ✖ Impossible d'analyser ${e.parcours ? `le parcours « ${e.parcours} » (${e.url})` : e.url}`);

  if (!conf.quiet) {
    for (const p of pages) {
      const apresInteraction = p.violations.filter((v) => v.state).reduce((s, v) => s + v.nodeCount, 0);
      const detail = apresInteraction ? `, dont ${apresInteraction} révélée(s) par interaction` : '';
      const label = p.parcours ? `parcours « ${p.parcours} » (${p.url})` : p.url;
      console.log(`  ${label} : ${p.violations.length} règle(s) en échec (${p.violations.reduce((s, v) => s + v.nodeCount, 0)} occurrence(s)${detail})`);
      if (p.interactions?.aborted) console.log(`    ⚠ scénarios d'interaction interrompus : ${p.interactions.aborted}`);
    }
    if (capturesCount) console.log(`  ${capturesCount} capture(s) d'écran (éléments fautifs ou à examiner) dans ${capturesDir}`);
  }

  // Tests inter-pages (12.1, 12.2) — signalements « à vérifier », jamais bloquants
  const siteFindings = runCrossPageChecks(pages.filter((p) => !p.parcours));

  // Tier IA « à vérifier » (option --ai) — jamais bloquant
  let aiUsage = null;
  if (conf.ai?.enabled && pages.length) {
    if (!conf.quiet) console.log('▶ Analyse IA des critères de jugement (signalements « à vérifier ») …');
    aiUsage = await runAiChecks(pages, conf);
  } else {
    for (const p of pages) delete p.aiExtracts;
  }

  const findingsCount = pages.reduce((s, p) => s + (p.findings?.length ?? 0), 0) + siteFindings.length;

  // Comptage des violations au-dessus du seuil
  let failingCount = 0;
  const bySeverity = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const p of pages) {
    for (const v of p.violations) {
      bySeverity[v.impact] = (bySeverity[v.impact] ?? 0) + v.nodeCount;
      if (reachesThreshold(v.impact, conf.failOn)) failingCount += v.nodeCount;
    }
  }

  const summary = {
    tool: 'rgaa-ci',
    rgaaVersion: VERSION_RGAA_4_1,
    referential: LIBELLE_RGAA_4_1,
    date: new Date().toISOString(),
    config: {
      failOn: conf.failOn,
      maxViolations: conf.maxViolations,
      failOnNew: conf.failOnNew,
      viewport: conf.viewport,
      ignoreRules: conf.ignoreRules,
      interactions: conf.interactions !== false,
      dismissConsent: conf.dismissConsent,
      ...(conf.avantAnalyse?.length ? { avantAnalyse: conf.avantAnalyse } : {}),
      captures: captures ? conf.maxCaptures ?? 50 : 0,
      ai: !!conf.ai?.enabled
    },
    coverage: coveredCriteria({ ai: !!conf.ai?.enabled }),
    manualAudit: { file: 'grille-audit-manuel.csv' },
    totals: {
      pages: pages.filter((p) => !p.parcours).length,
      parcours: pages.filter((p) => p.parcours).length,
      pageErrors: errors.length,
      violationsBySeverity: bySeverity,
      violationsAboveThreshold: failingCount,
      findings: findingsCount
    },
    aiUsage,
    pages,
    siteFindings,
    errors
  };

  const baselineDiff = conf.baseline
    ? compareReports(summary, conf.baseline, { unavailablePages: errors })
    : null;
  if (baselineDiff) {
    summary.baseline = {
      file: conf.baselinePath,
      newViolations: baselineDiff.newViolations,
      resolvedViolations: baselineDiff.resolvedViolations
    };
    summary.totals.newViolationsAboveThreshold = baselineDiff.newViolations
      .filter((violation) => reachesThreshold(violation.impact, conf.failOn))
      .length;
  }

  const grillePath = join(outputDir, summary.manualAudit.file);
  if (!writeManualAuditCsv(grillePath, summary)) {
    console.warn(`Grille d'audit manuel conservée : ${grillePath} (vérifier son périmètre pour cette analyse).`);
  }

  // Rapport JSON (exploitable en CI)
  const jsonPath = join(outputDir, 'rgaa-report.json');
  writeFileSync(jsonPath, JSON.stringify(summary, null, 2), 'utf8');

  // Rapport HTML lisible
  if (conf.html) {
    const htmlPath = join(outputDir, 'rgaa-report.html');
    writeFileSync(htmlPath, buildHtmlReport(summary), 'utf8');
  }

  // Résumé console
  if (!conf.quiet) {
    console.log('\n════════ Résumé RGAA ════════');
    const nbParcours = pages.filter((p) => p.parcours).length;
    console.log(`Pages analysées : ${pages.length - nbParcours}${nbParcours ? ` + ${nbParcours} parcours` : ''} (erreurs : ${errors.length})`);
    console.log(`Occurrences par sévérité : critique=${bySeverity.critical} sérieuse=${bySeverity.serious} modérée=${bySeverity.moderate} mineure=${bySeverity.minor}`);
    console.log(`Signalements « à vérifier » (heuristiques${conf.ai?.enabled ? ' + IA' : ''}) : ${findingsCount} — non bloquants`);
    console.log(`Couverture partielle : ${summary.coverage.auto.length} critère(s) avec contrôle automatique + ${summary.coverage.review.length} autres avec signalement à vérifier, sur ${summary.coverage.total}`);
    console.log(`Grille d'audit manuel : ${grillePath}`);
    if (aiUsage?.calls) {
      const cout = aiUsage.estimatedCostUsd == null ? '' : `, coût estimé ≈ ${aiUsage.estimatedCostUsd.toFixed(3)} $`;
      console.log(`Consommation IA : ${aiUsage.calls} appel(s), ${aiUsage.inputTokens} tokens en entrée + ${aiUsage.outputTokens} en sortie (${aiUsage.model}${cout})`);
    }
    console.log(`Seuil d'échec : ${conf.failOn} (tolérance : ${conf.maxViolations})`);
    if (baselineDiff) {
      console.log(`Baseline : ${baselineDiff.newViolations.length} nouvelle(s), ${baselineDiff.resolvedViolations.length} résolue(s)`);
    }
    console.log(`Rapports : ${jsonPath}${conf.html ? ` et ${join(outputDir, 'rgaa-report.html')}` : ''}`);
  }

  let exitCode = 0;
  const thresholdCount = conf.failOnNew
    ? (summary.totals.newViolationsAboveThreshold ?? 0)
    : failingCount;
  if (errors.length) {
    if (conf.failOnNew) {
      console.error('\n⚠ Analyse incomplète : comparaison à la baseline impossible pour toutes les pages.');
    } else {
      console.error('\n⚠ Analyse incomplète : certaines pages n’ont pas pu être analysées.');
    }
    exitCode = 2;
  } else if (thresholdCount > conf.maxViolations) {
    if (conf.failOnNew) {
      console.error(`\n✖ ÉCHEC : ${thresholdCount} nouvelle(s) occurrence(s) de niveau "${conf.failOn}" ou plus (tolérance : ${conf.maxViolations}).`);
    } else {
      console.error(`\n✖ ÉCHEC : ${thresholdCount} occurrence(s) de niveau "${conf.failOn}" ou plus (tolérance : ${conf.maxViolations}).`);
    }
    exitCode = 1;
  } else if (!conf.quiet) {
    console.log('\n✔ SUCCÈS : aucun dépassement du seuil.');
  }

  return { exitCode, summary };
}
