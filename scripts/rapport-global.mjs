#!/usr/bin/env node
/**
 * Génère rapports/synthese/rapport-rgaa-global.html (détails cliquables) et .pdf
 * (détails dépliés) à partir des rapports JSON/HTML de rapports/plateformes/<nom>/,
 * avec le taux de conformité sur les critères RGAA testables automatiquement.
 * Usage : node scripts/rapport-global.mjs [--critiques | --ia [--seuil 0.8]]   (nécessite google-chrome pour le PDF)
 * --critiques : variante rapport-rgaa-global-critiques.{html,pdf} ne détaillant que les
 * violations de sévérité critique (sans signalements), le taux restant calculé sur tout.
 * --ia : variante rapport-rgaa-global-ia.{html,pdf} ne contenant que les signalements IA
 * des critères à fort impact (IA_CRITERES) dont la confiance atteint le seuil (défaut 0,7).
 */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildHtmlReport } from '../src/report.js';
import { estimateCost } from '../src/ai-checker.js';
import { verifierRapportRgaa4 } from '../src/referentiel-rgaa.js';
import { classeResultatDeterministe, couvertureGlobale, CRITERES_BLOQUANTS, evaluerRevueHumaine, niveauChargeRevue, SEUIL_CONFIANCE_IA } from './synthese-plateformes.mjs';

const MODE = process.argv.includes('--critiques') ? 'critiques' : process.argv.includes('--ia') ? 'ia' : 'complet';
const CRITIQUES = MODE === 'critiques';
const IA = MODE === 'ia';
const PLATEFORMES_DIR = 'rapports/plateformes';
const SYNTHESE_DIR = 'rapports/synthese';
const SORTIE = join(SYNTHESE_DIR, MODE === 'complet' ? 'rapport-rgaa-global' : `rapport-rgaa-global-${MODE}`);
// Critères de jugement à fort impact utilisateur : alternatives d'images, intitulés de liens, étiquettes et boutons
const IA_CRITERES = new Set(['1.2', '1.3', '6.1', '11.2', '11.9']);
const IA_SEUIL = Number(process.argv[process.argv.indexOf('--seuil') + 1]) || 0.7;

// Sous-dossiers de rapports/plateformes/ produits par scripts/audits-plateformes.sh
const PLATEFORMES = [
  ['geoportail-urbanisme', 'Géoportail de l’urbanisme', 'https://www.geoportail-urbanisme.gouv.fr'],
  ['adresse', 'Base Adresse Nationale', 'https://adresse.data.gouv.fr'],
  ['mondiagartif', 'Mon Diagnostic Artificialisation', 'https://mondiagartif.beta.gouv.fr'],
  ['cartesgouv', 'Cartes.gouv.fr', 'https://cartes.gouv.fr'],
  ['cartosp', 'Cartographie des services publics', 'https://cartographie-services-publics.modernisation.gouv.fr'],
  ['planification', 'Portail cartographique des énergies renouvelables', 'https://planification.climat-energie.gouv.fr'],
  ['observatoire-foret', 'Observatoire des forêts françaises', 'https://observatoire.foret.gouv.fr'],
  ['ign', 'IGN – site institutionnel', 'https://www.ign.fr'],
  ['geoportail', 'Géoportail', 'https://www.geoportail.gouv.fr'],
  ['geodesie', 'Géodésie', 'https://geodesie.ign.fr'],
  ['remonterletemps', 'Remonter le temps', 'https://remonterletemps.ign.fr'],
  ['geodata-paris', 'Geodata Paris (ex-ENSG)', 'https://geodata-paris.fr/fr/'],
  ['boutique', 'Boutique IGN', 'https://boutique.ign.fr'],
  ['macarte', 'Ma carte', 'https://macarte.ign.fr'],
  ['validateur-demo', 'Validateurs Démo', 'https://demo-validator.ign.fr'],
  ['validateur-tri', 'Validateur TRI', 'https://validateur-tri.ign.fr'],
  ['api-dscr', 'API DSCR', 'https://api-dscr.ign.fr/api/'],
  ['observatoire-sols', 'Observatoire des sols de France', 'https://osf.gissol.fr'],
  ['cartofob', 'Cartofob', 'https://cartofob.ign.fr'],
  ['espace-revendeurs', 'Espace revendeurs', 'https://espace-revendeurs.ign.fr'],
  ['edugeo', 'Édugéo', 'https://www.edugeo.fr'],
  ['api-carto', 'API Carto', 'https://apicarto.ign.fr'],
  ['ovacarte', 'Ovacarte', 'https://ovacarte.ign.fr'],
  ['naviforest', 'Naviforest', 'https://naviforest.ign.fr'],
  ['espace-collaboratif', 'Espace Collaboratif', 'https://espacecollaboratif.ign.fr'],
  ['remonterletemps-corse', 'Remonter le temps Corse', 'https://geostoria.isula.corsica'],
  ['remonterletemps-mayotte', 'Remonter le temps Mayotte', 'https://mayotte.ign.fr']
];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Les captures d'écran sont référencées relativement au rapport de chaque plateforme
const rebaserCaptures = (html, base) => html.replaceAll('src="captures/', `src="${base}/captures/`);

/** Taux = critères testés sans violation / critères testés automatiquement. */
function score(d) {
  const testes = d.coverage.auto;
  const echecs = new Set(d.pages.flatMap((p) => p.violations.flatMap((v) => v.rgaaCriteria ?? [])).filter((c) => testes.includes(c)));
  const taux = Math.round((100 * (testes.length - echecs.size)) / testes.length);
  return { taux, testes: testes.length, echecs: [...echecs].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })) };
}
const couleur = (t) => (t >= 90 ? '#0a7d2c' : t >= 70 ? '#b86e00' : '#c9191e');

/** Copie du résumé réduite aux violations critiques, sans signalements. */
function seulementCritiques(d) {
  return {
    ...d,
    siteFindings: [],
    pages: d.pages.map((p) => ({ ...p, findings: [], violations: p.violations.filter((v) => v.impact === 'critical') })),
    totals: { ...d.totals, findings: 0 }
  };
}

const retenuIA = (f) => f.source === 'ia' && IA_CRITERES.has(f.criterion) && typeof f.confidence === 'number' && f.confidence >= IA_SEUIL;

/** Copie du résumé réduite aux signalements IA retenus, sans violations ni heuristiques. */
function seulementIA(d) {
  const pages = d.pages.map((p) => ({ ...p, violations: [], findings: p.findings.filter(retenuIA) }));
  return {
    ...d,
    siteFindings: [],
    pages,
    totals: { ...d.totals, violationsBySeverity: { critical: 0, serious: 0, moderate: 0, minor: 0 }, violationsAboveThreshold: 0, findings: pages.reduce((n, p) => n + p.findings.length, 0) }
  };
}

const data = PLATEFORMES.map(([id, nom, url]) => {
  const dir = join(PLATEFORMES_DIR, id);
  const chemin = join(dir, 'rgaa-report.json');
  const d = JSON.parse(readFileSync(chemin, 'utf8'));
  verifierRapportRgaa4(d, chemin);
  const html = buildHtmlReport(CRITIQUES ? seulementCritiques(d) : IA ? seulementIA(d) : d);
  const iaTous = d.pages.flatMap((p) => p.findings.filter((f) => f.source === 'ia'));
  const criteresCouverts = new Set([...d.coverage.auto, ...d.coverage.review]);
  const signalements = [...(d.siteFindings ?? []), ...d.pages.flatMap((p) => p.findings)]
    .filter((f) => criteresCouverts.has(f.criterion));
  const iaGlobal = signalements.filter((f) => f.source === 'ia').length;
  const iaRetenus = iaTous.filter(retenuIA);
  const parCritere = {};
  for (const f of iaRetenus) parCritere[f.criterion] = (parCritere[f.criterion] ?? 0) + 1;
  const u = d.aiUsage ?? { model: null, inputTokens: 0, outputTokens: 0, calls: 0 };
  const cout = u.estimatedCostUsd ?? estimateCost(u) ?? 0;
  return { dir, nom, url, d, html, s: score(d), couverture: couvertureGlobale(d, signalements), revue: evaluerRevueHumaine(d, signalements), signalements: signalements.length, ia: iaTous.length, iaGlobal, iaRetenus: iaRetenus.length, parCritere, usage: u, cout };
});

const noteIA = `Signalements produits par le modèle ${esc(data.find((x) => x.d.aiUsage)?.d.aiUsage.model ?? 'IA')} sur les critères de jugement, filtrés sur les critères à fort impact (${[...IA_CRITERES].join(', ')}) et une confiance ≥ ${Math.round(IA_SEUIL * 100)} %. Ils demandent une confirmation humaine et ne font jamais échouer la CI ; les violations axe-core et les heuristiques ne figurent pas dans cette version. Coût estimé au tarif indicatif du modèle (1 $/M tokens en entrée et 5 $/M en sortie pour claude-haiku-4-5).`;
const note = IA ? noteIA : `Taux de conformité = critères RGAA testés automatiquement sans aucune violation ÷ critères testés automatiquement (${data[0].s.testes} sur ${data[0].d.coverage.total}). Indicatif : ce n'est pas le taux officiel d'un audit RGAA, qui exige l'évaluation manuelle de tous les critères applicables.${CRITIQUES ? ' Cette version ne détaille que les violations de sévérité critique (axe-core) ; le taux et les compteurs tiennent compte de toutes les sévérités.' : ''}`;
const critCritiques = (d) => [...new Set(d.pages.flatMap((p) => p.violations.filter((v) => v.impact === 'critical').flatMap((v) => v.rgaaCriteria ?? [])))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
const badge = (x) => `<span style="display:inline-block;background:${couleur(x.s.taux)};color:#fff;font-weight:bold;padding:4px 12px;border-radius:4px">${x.s.taux} %</span>`;
const parCritereTxt = (x) => Object.entries(x.parCritere).sort((a, b) => a[0].localeCompare(b[0], 'fr', { numeric: true })).map(([c, n]) => `${c} (${n})`).join(', ') || '—';
const tableau = IA
  ? `<table class="sc"><tr><th>Plateforme</th><th>Pages</th><th>Signalements IA (tous)</th><th>Retenus (fort impact, confiance ≥ ${Math.round(IA_SEUIL * 100)} %)</th><th>Par critère</th><th>Appels</th><th>Tokens entrée / sortie</th><th>Coût estimé</th></tr>${data.map((x) => `<tr><td><b>${x.nom}</b></td><td>${x.d.totals.pages}</td><td>${x.ia}</td><td><b>${x.iaRetenus}</b></td><td>${parCritereTxt(x)}</td><td>${x.usage.calls}</td><td>${x.usage.inputTokens.toLocaleString('fr-FR')} / ${x.usage.outputTokens.toLocaleString('fr-FR')}</td><td>${x.cout.toFixed(2)} $</td></tr>`).join('')}<tr><td><b>Total</b></td><td>${data.reduce((n, x) => n + x.d.totals.pages, 0)}</td><td>${data.reduce((n, x) => n + x.ia, 0)}</td><td><b>${data.reduce((n, x) => n + x.iaRetenus, 0)}</b></td><td></td><td>${data.reduce((n, x) => n + x.usage.calls, 0)}</td><td>${data.reduce((n, x) => n + x.usage.inputTokens, 0).toLocaleString('fr-FR')} / ${data.reduce((n, x) => n + x.usage.outputTokens, 0).toLocaleString('fr-FR')}</td><td>${data.reduce((n, x) => n + x.cout, 0).toFixed(2)} $</td></tr></table><p><small>${note}</small></p>`
  : CRITIQUES
  ? `<table class="sc"><tr><th>Plateforme</th><th>Taux de conformité (critères testables)</th><th>Pages</th><th>Occurrences critiques</th><th>Critères concernés par une violation critique</th></tr>${data.map((x) => `<tr><td><b>${x.nom}</b></td><td>${badge(x)} (${x.s.testes - x.s.echecs.length}/${x.s.testes})</td><td>${x.d.totals.pages}</td><td>${x.d.totals.violationsBySeverity.critical}</td><td>${critCritiques(x.d).join(', ') || '—'}</td></tr>`).join('')}</table><p><small>${note}</small></p>`
  : `<table class="sc"><thead><tr><th scope="col">Plateformes</th>
    <th scope="col" class="deterministe">Résultat des tests automatiques</th>
    <th scope="col" class="revue">Critères à vérifier humainement</th>
    <th scope="col">Critères en échec (tests automatiques)</th><th scope="col">Pages auditées</th><th scope="col">Occurrences de violations par gravité (C / S / M / m)</th><th scope="col">Signalements sur critères couverts (dont IA)</th><th scope="col">Coût IA estimé</th></tr></thead><tbody>${data.map((x) => {
  const b = x.d.totals.violationsBySeverity;
  const c = x.couverture;
  return `<tr><td><b>${x.nom}</b></td>
    <td class="deterministe ${classeResultatDeterministe(x.s.taux)}"><strong>${x.s.echecs.length} / ${c.auto}</strong> en échec<br>${x.s.taux} % sans violation détectée</td>
    <td class="revue-charge-${niveauChargeRevue(c.signales, c.aVerifier)}"><strong>${x.revue.bloquants.length ? `${x.revue.bloquants.length} bloquant${x.revue.bloquants.length > 1 ? 's' : ''}</strong> : ${x.revue.bloquants.join(', ')}` : 'Aucun bloquant</strong>'}<br>${c.signales} / ${c.aVerifier} critères signalés</td>
    <td>${x.s.echecs.join(', ') || '—'}</td><td>${x.d.totals.pages}</td><td>${b.critical} / ${b.serious} / ${b.moderate} / ${b.minor}</td><td>${x.signalements} (dont ${x.iaGlobal} IA)</td><td>${x.cout.toFixed(2)} $</td></tr>`;
}).join('')}<tr><td><b>Total</b></td><td colspan="3"></td><td>${data.reduce((n, x) => n + x.d.totals.pages, 0)}</td><td></td><td>${data.reduce((n, x) => n + x.signalements, 0)} (dont ${data.reduce((n, x) => n + x.iaGlobal, 0)} IA)</td><td>${data.reduce((n, x) => n + x.cout, 0).toFixed(2)} $</td></tr></tbody></table>
<p><small>Résultat des tests automatiques : vert si plus de 70 % des critères testés sont sans violation détectée, rouge sinon ; ce seuil interne indique l'ampleur des corrections, pas la conformité. Critères à vérifier humainement : le nombre indique combien des 26 critères non testés automatiquement ont au moins un signalement IA, heuristique ou axe-core ; la teinte bleue indique le volume de revue (aucun, faible : 1–8, moyen : 9–17, élevé : 18–26 critères signalés), pas leur gravité ni la conformité. Les critères bloquants listés (${[...CRITERES_BLOQUANTS].join(', ')}) sont ceux signalés par une heuristique, par axe-core ou par l'IA avec une confiance d'au moins ${SEUIL_CONFIANCE_IA * 100} % ; cette classification est interne et à confirmer. Un critère signalé plusieurs fois ne compte qu'une fois dans la colonne des critères à vérifier. Les signalements ne sont pas des violations confirmées et leur absence ne prouve pas la conformité.</small></p>
<p><small>Occurrences C / S / M / m : critiques / sérieuses / modérées / mineures.</small></p>`;

const css = data[0].html.match(/<style>[\s\S]*?<\/style>/)[0];
const extra = `<style>.pf{background:#000091;color:#fff;padding:16px 24px;margin:48px 0 16px}.pf h1{margin:0;color:#fff;border:0}.pf p{margin:4px 0 0}section{page-break-before:always}table.sc{border-collapse:collapse;width:100%}table.sc td,table.sc th{border:1px solid #888;padding:6px;text-align:left}table.sc th{background:#000091;color:#fff}
table.sc th.deterministe{background:#e5f1ff;color:#123963}
table.sc td.deterministe-ok{background:#dff0e3;color:#155724}
table.sc td.deterministe-a-corriger{background:#fce8e6;color:#8a1c13}
table.sc .revue{background:#fff0d6;color:#633900}
table.sc td.revue-charge-faible{background:#e8f0f8;color:#1f2937}
table.sc td.revue-charge-moyenne{background:#c8d8e8;color:#1f2937}
table.sc td.revue-charge-forte{background:#a8bfd6;color:#1f2937}
table.sc .deterministe,table.sc .revue,table.sc [class*="revue-charge-"]{print-color-adjust:exact}</style>`;
const sections = data.map((x, i) => {
  const b = rebaserCaptures(x.html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1], relative(SYNTHESE_DIR, x.dir));
  const kpi = IA ? `Signalements IA retenus : <b>${x.iaRetenus}</b> sur ${x.ia}` : `Taux de conformité (critères testables) : <b>${x.s.taux} %</b>`;
  return `<section id="p${i + 1}"><div class="pf"><h1>${x.nom}</h1><p>${x.url}</p><p style="font-size:1.4em;margin-top:12px">${kpi}</p></div>${b}</section>`;
}).join('');
const titre = IA ? 'Rapport d\'accessibilité RGAA 4.1 – signalements IA à fort impact, toutes plateformes' : CRITIQUES ? 'Rapport d\'accessibilité RGAA 4.1 – violations critiques, toutes plateformes' : 'Rapport d\'accessibilité RGAA 4.1 – toutes plateformes';
const doc = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title>${css}${extra}</head><body><h1>${titre}</h1>${tableau}<ul>${data.map((x, i) => `<li><a href="#p${i + 1}">${x.nom}</a></li>`).join('')}</ul>${sections}</body></html>`;
mkdirSync(SYNTHESE_DIR, { recursive: true });
writeFileSync(`${SORTIE}.html`, doc, 'utf8');

// PDF : détails dépliés, nom de la plateforme en en-tête de chaque page
const tmp = mkdtempSync(join(tmpdir(), 'rgaa-pdf-'));
const pdfs = [];
const imprimer = (nom, contenu) => {
  writeFileSync(join(tmp, `${nom}.html`), contenu, 'utf8');
  execFileSync('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${join(tmp, nom)}.pdf`, `file://${join(tmp, nom)}.html`], { stdio: 'ignore' });
  pdfs.push(join(tmp, `${nom}.pdf`));
};
imprimer('cover', `<meta charset="utf-8">${extra}<style>@page{size:A4 landscape;margin:10mm}body{font-family:sans-serif;margin:0}table.sc{font-size:9pt}table.sc td,table.sc th{padding:3px;overflow-wrap:anywhere}</style><h1>${titre}</h1><p>Généré le ${new Date().toLocaleDateString('fr-FR')} avec rgaa-ci (${IA ? 'signalements IA « à vérifier » uniquement' : `axe-core + Cypress${CRITIQUES ? '' : ' + signalements IA « à vérifier »'}`}). Détails dépliés ; version interactive : ${basename(SORTIE)}.html.</p>${tableau}`);
data.forEach((x, i) => {
  const kpi = IA ? `Signalements IA retenus : <b>${x.iaRetenus}</b> / ${x.ia}` : `Taux de conformité (critères testables) : <b style="color:${couleur(x.s.taux)}">${x.s.taux} %</b>`;
  const detail = IA ? `Par critère : ${parCritereTxt(x)}` : CRITIQUES ? `Critères avec violation critique : ${critCritiques(x.d).join(', ') || '—'}` : `Critères en échec : ${x.s.echecs.join(', ') || '—'}`;
  imprimer(`div${i}`, `<meta charset="utf-8"><style>@page{margin:0}body{font-family:sans-serif;margin:0;height:100vh;display:flex;flex-direction:column;justify-content:center;padding:0 60px;background:#000091;color:#fff}h1{font-size:56px;margin:0}h2{font-weight:400}li{font-size:14px}.k{background:#fff;color:#000;padding:12px 20px;display:inline-block;margin-top:16px}</style><h2>Plateforme ${i + 1}/${data.length}</h2><h1>${x.nom}</h1><h2>${x.url}</h2><div class="k" style="font-size:28px">${kpi}</div><p>${detail}</p><h3>Pages auditées (${x.d.totals.pages})</h3><ul>${x.d.pages.map((p) => `<li>${esc(p.url)}</li>`).join('')}${x.d.errors.map((e) => `<li>${esc(e.url)} (analyse impossible)</li>`).join('')}</ul>`);
  const bandeau = IA ? `${x.nom} — ${x.iaRetenus} signalement(s) IA` : `${x.nom} — ${x.s.taux} %`;
  const run = `<style>@page{margin:18mm 10mm 12mm}@page{@top-center{content:'${x.nom} — ${x.url}';font:bold 11pt sans-serif;color:#000091}}body::before{content:'${bandeau}';display:block;background:#000091;color:#fff;font:bold 22pt sans-serif;padding:12px 20px;margin-bottom:12px}</style>`;
  imprimer(`rep${i}`, rebaserCaptures(x.html, pathToFileURL(resolve(x.dir)).href).replace('<details>', '<details open>').replaceAll('<details>', '<details open>').replace('</head>', `${run}</head>`));
});
const ordre = ['cover', ...data.flatMap((_, i) => [`div${i}`, `rep${i}`])].map((n) => join(tmp, `${n}.pdf`));
execFileSync('pdfunite', [...ordre, `${SORTIE}.pdf`]);
rmSync(tmp, { recursive: true, force: true });
console.table(data.map((x) => ({ plateforme: x.nom, taux: `${x.s.taux} %`, echecs: x.s.echecs.join(' '), critiques: x.d.totals.violationsBySeverity.critical, ia: `${x.iaRetenus}/${x.ia}` })));
