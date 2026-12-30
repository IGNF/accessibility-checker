import { contrastLabel } from './captures.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { themeOf } from './rgaa-mapping.js';

const INTITULES_RGAA = JSON.parse(readFileSync(new URL('./rgaa-intitules.json', import.meta.url), 'utf8'));

function celluleCsv(valeur) {
  const texte = String(valeur ?? '');
  const protege = /^[\s]*[=+@\-\t\r]/.test(texte) ? `'${texte}` : texte;
  return `"${protege.replaceAll('"', '""')}"`;
}

export function buildManualAuditCsv(summary) {
  const entetes = ['URL', 'Parcours', 'Analyse incomplète', 'Critère', 'Thématique', 'Intitulé', 'Violations automatiques', 'Signalements à vérifier', 'Verdict auditeur (C/NC/NA/NT)', 'Constat et preuves'];
  const perimetre = [...summary.pages, ...summary.errors];
  const lignes = perimetre.flatMap((page) => Object.entries(INTITULES_RGAA).map(([critere, intitule]) => {
    const violations = (page.violations ?? []).filter((violation) => violation.rgaaCriteria?.includes(critere))
      .map((violation) => [violation.rule, violation.state, violation.help, ...(violation.nodes ?? []).map((node) => node.target)].filter(Boolean).join(' : '));
    const signalements = (page.findings ?? []).filter((finding) => finding.criterion === critere)
      .map((finding) => [finding.source, finding.state, finding.target, finding.message].filter(Boolean).join(' : '));
    return [page.url, page.parcours ?? '', page.error ?? page.interactions?.aborted ?? '',
      critere, themeOf(critere), intitule, violations.join(' | '), signalements.join(' | '), '', ''];
  }));
  return '\uFEFF' + [entetes, ...lignes].map((ligne) => ligne.map(celluleCsv).join(';')).join('\r\n') + '\r\n';
}

export function writeManualAuditCsv(path, summary) {
  try {
    writeFileSync(path, buildManualAuditCsv(summary), { encoding: 'utf8', flag: 'wx' });
    return true;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return false;
  }
}

const IMPACT_LABELS = {
  critical: 'Critique',
  serious: 'Sérieuse',
  moderate: 'Modérée',
  minor: 'Mineure'
};

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const SOURCE_LABELS = { heuristique: 'Heuristique', ia: 'IA', axe: 'axe-core' };

/** Capture d'écran d'une occurrence (élément encadré en rouge) avec sa cible et, s'il y a lieu, son contraste. */
function figureCapture(n) {
  if (!n.capture?.file) return '';
  const contraste = contrastLabel(n.contrast);
  const { width, height } = n.capture;
  const dimensions = Number.isInteger(width) && Number.isInteger(height) ? ` width="${width}" height="${height}"` : '';
  const alt = n.capture.page
    ? "Capture d'écran : vue du haut de la page, défaut global à la page"
    : "Capture d'écran : l'élément fautif est encadré en rouge";
  return `<figure class="capture"><img src="${esc(n.capture.file)}"${dimensions} alt="${alt}"><figcaption>${n.capture.page ? 'Vue de la page (défaut global) — ' : ''}<code>${esc(n.target)}</code>${contraste ? ` — ${esc(contraste)}` : ''}</figcaption></figure>`;
}

function regroupementInterPages(pages) {
  const pageFindings = pages.map((p) => p.findings ?? []);
  const groupes = new Map();
  for (const [pageIndex, page] of pages.entries()) {
    if (page.parcours) continue;
    for (const finding of pageFindings[pageIndex]) {
      if (finding.source !== 'ia' || !finding.target?.trim()) continue;
      const cible = finding.target.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('fr-FR');
      const key = `${finding.criterion}\u0000${cible}`;
      const groupe = groupes.get(key) ?? [];
      groupe.push({ pageIndex, url: page.url, finding });
      groupes.set(key, groupe);
    }
  }

  const retires = pages.map(() => new Set());
  const communs = [];
  for (const groupe of groupes.values()) {
    const urls = [...new Set(groupe.map((item) => item.url))];
    if (urls.length < 2) continue;
    for (const item of groupe) retires[item.pageIndex].add(item.finding);

    const details = [];
    const detailKeys = new Set();
    for (const item of groupe) {
      const detailKey = `${item.url}\u0000${item.finding.message}\u0000${item.finding.confidence}`;
      if (detailKeys.has(detailKey)) continue;
      detailKeys.add(detailKey);
      details.push({
        url: item.url,
        message: item.finding.message,
        confidence: item.finding.confidence
      });
    }
    const base = groupe[0].finding;
    communs.push({
      ...base,
      message: `Signalement regroupé sur ${urls.length} pages ; les détails propres à chaque page sont conservés ci-dessous.`,
      details
    });
  }

  return {
    pageFindings: pageFindings.map((findings, index) => findings.filter((f) => !retires[index].has(f))),
    communs
  };
}

function confidenceIA(confidence) {
  if (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    return '<span class="confidence confidence-inconnue">Confiance non renseignée</span>';
  }
  const niveau = confidence < 0.5 ? 'faible' : confidence < 0.8 ? 'moyenne' : 'elevee';
  const libelle = { faible: 'faible', moyenne: 'moyenne', elevee: 'élevée' }[niveau];
  const pourcentage = (confidence * 100).toLocaleString('fr-FR', { maximumFractionDigits: 4 });
  return `<span class="confidence confidence-${niveau}">Confiance ${libelle} : ${pourcentage} %</span>`;
}

function findingsTable(findings, caption) {
  if (!findings?.length) return '';
  const rows = findings.map((f) => `
      <tr>
        <td><strong>${esc(f.criterion)}</strong></td>
        <td>${esc(f.theme)}</td>
        <td><span class="source source-${esc(f.source)}">${esc(SOURCE_LABELS[f.source] ?? f.source)}</span>${f.details ? ' <span>Confiance détaillée par page</span>' : f.source === 'ia' ? ` ${confidenceIA(f.confidence)}` : typeof f.confidence === 'number' ? ` (${Math.round(f.confidence * 100)} %)` : ''}</td>
        <td><code>${esc(f.target)}</code></td>
        <td>${esc(f.message)}${f.details ? `<details><summary>Détails par page (${f.details.length})</summary><ul>${f.details.map((d) => `<li><a href="#page-${esc(encodeURIComponent(d.url))}">${esc(d.url)}</a> — ${esc(d.message)}${typeof d.confidence === 'number' ? ` (${confidenceIA(d.confidence)})` : ''}</li>`).join('')}</ul></details>` : ''}${f.state ? ` <span class="state">${esc(f.state)}</span>` : ''}</td>
      </tr>`).join('');
  return `
      <table>
        <caption>${esc(caption)}</caption>
        <thead>
          <tr>
            <th scope="col">Critère RGAA</th>
            <th scope="col">Thématique</th>
            <th scope="col">Source</th>
            <th scope="col">Cible</th>
            <th scope="col">À vérifier</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
}

/** Génère un rapport HTML autonome et accessible à partir du résumé JSON. */
export function buildHtmlReport(summary) {
  const { totals } = summary;
  const { pageFindings, communs } = regroupementInterPages(summary.pages);
  const pagesHtml = summary.pages.map((p, index) => {
    const rows = p.violations.map((v) => {
      const captures = v.nodes.filter((n) => n.capture?.file);
      return `
      <tr>
        <td><code>${esc(v.rule)}</code></td>
        <td>${v.rgaaCriteria.length ? v.rgaaCriteria.map((c) => `<strong>${esc(c)}</strong>`).join(', ') : '—'}</td>
        <td>${esc(v.rgaaTheme)}</td>
        <td><span class="impact impact-${esc(v.impact)}">${esc(IMPACT_LABELS[v.impact] ?? v.impact)}</span></td>
        <td>${v.nodeCount}</td>
        <td>
          ${esc(v.help)}${v.state ? ` <span class="state">${esc(v.state)}</span>` : ''}
          ${v.impact === 'critical' ? `
          <details>
            <summary>Détails (${v.nodes.length} exemple(s))</summary>
            <ul>
              ${v.nodes.map((n) => `<li><code>${esc(n.target)}</code><pre>${esc(n.html)}</pre>${figureCapture(n)}</li>`).join('')}
            </ul>
            <p><a href="${esc(v.helpUrl)}" rel="noopener noreferrer">Documentation de la règle</a></p>
          </details>` : captures.length ? `
          <details>
            <summary>Captures d'écran (${captures.length})</summary>
            <div class="captures">${captures.map(figureCapture).join('')}</div>
          </details>` : ''}
        </td>
      </tr>`;
    }).join('');

    const inter = p.interactions;
    const interHtml = inter
      ? `<p class="interactions">Scénarios d'interaction : ${(inter.disclosures ?? []).length} contenu(s) dépliable(s) et ${(inter.modals ?? []).length} modale(s) ouverts puis réanalysés${(inter.disclosures ?? []).length + (inter.modals ?? []).length ? ` (${esc([...(inter.disclosures ?? []), ...(inter.modals ?? [])].slice(0, 12).join(' · '))}${(inter.disclosures ?? []).length + (inter.modals ?? []).length > 12 ? ' …' : ''})` : ''}${inter.menu320?.length ? ` ; à 320 px, menu ouvert via ${esc(inter.menu320.join(' · '))}` : ''}.${inter.aborted ? ` <strong>Interrompus :</strong> ${esc(inter.aborted)}.` : ''}</p>`
      : '';

    const sectionId = `page-${esc(encodeURIComponent(p.parcours ? `${p.url}#parcours:${p.parcours}` : p.url))}`;
    const titre = p.parcours ? `Parcours « ${esc(p.parcours)} » — ${esc(p.url)}` : esc(p.url);
    const etapesHtml = p.parcours
      ? `<p class="interactions">Étapes : ${esc((p.etapes ?? []).join(' → '))}. Seuls les défauts absents de l'état initial de la page sont rapportés ici.</p>`
      : '';
    return `
    <section aria-labelledby="${sectionId}">
      <h2 id="${sectionId}">${titre}</h2>
      <p>${p.violations.length} règle(s) en échec — ${p.passesCount} règle(s) conformes — ${p.incompleteCount} à vérifier manuellement.</p>
      ${etapesHtml}
      ${interHtml}
      ${p.violations.length ? `
      <table>
        <caption>Violations détectées sur ${esc(p.url)}</caption>
        <thead>
          <tr>
            <th scope="col">Règle axe</th>
            <th scope="col">Critère(s) RGAA</th>
            <th scope="col">Thématique</th>
            <th scope="col">Sévérité</th>
            <th scope="col">Occurrences</th>
            <th scope="col">Description</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>` : '<p><strong>Aucune violation détectée.</strong></p>'}
      ${findingsTable(pageFindings[index], `Signalements à vérifier manuellement sur ${p.url} (non bloquants)`)}
    </section>`;
  }).join('');

  const errorsHtml = summary.errors.length ? `
    <section aria-labelledby="titre-erreurs">
      <h2 id="titre-erreurs">Pages non analysées</h2>
      <ul>${summary.errors.map((e) => `<li>${e.parcours ? `Parcours « ${esc(e.parcours)} » — ` : ''}${esc(e.url)} — ${esc(e.error)}</li>`).join('')}</ul>
    </section>` : '';

  const siteFindings = [...(summary.siteFindings ?? []), ...communs];
  const siteFindingsHtml = siteFindings.length ? `
    <section aria-labelledby="titre-site">
      <h2 id="titre-site">Signalements à l'échelle du site</h2>
      ${communs.length ? '<p>Les signalements IA ayant le même critère et la même cible sur plusieurs pages sont regroupés ici ; les détails par page restent consultables.</p>' : ''}
      ${findingsTable(siteFindings, 'Signalements inter-pages à vérifier manuellement (non bloquants)')}
    </section>` : '';

  const cov = summary.coverage;
  const coverageHtml = cov ? `
<p><em>Couverture partielle : <strong>${cov.auto.length}</strong> critère(s) RGAA concernés par au moins un contrôle automatique et <strong>${cov.review.length}</strong> autres concernés par des signalements « à vérifier », sur ${cov.total} (${Math.round(((cov.auto.length + cov.review.length) / cov.total) * 100)} %). Ces chiffres ne mesurent pas la conformité ni la couverture de tous les tests de chaque critère.
Les signalements (heuristiques${summary.config.ai ? ' et IA' : ''}) demandent une confirmation humaine et ne font pas échouer la CI.
Un audit manuel reste indispensable pour une déclaration de conformité.</em></p>` : `
<p><em>Avertissement : ces tests automatiques ne couvrent qu'une partie des critères RGAA.
Un audit manuel reste indispensable pour une déclaration de conformité.</em></p>`;

  const u = summary.aiUsage;
  const aiUsageHtml = u?.calls ? `
<p><em>Coût du tier IA : ${u.calls} appel(s) au modèle ${esc(u.model)}, ${u.inputTokens.toLocaleString('fr-FR')} tokens en entrée + ${u.outputTokens.toLocaleString('fr-FR')} en sortie${u.estimatedCostUsd == null ? '' : `, soit environ <strong>${u.estimatedCostUsd.toFixed(3)} $</strong> pour ce rapport (tarif indicatif)`}.</em></p>` : '';

  const hasIA = [...siteFindings, ...pageFindings.flat()].some((f) => f.source === 'ia');
  const legendIA = hasIA ? `
<p>Confiance des signalements IA :
  <span class="confidence confidence-faible">faible : moins de 50 %</span>
  <span class="confidence confidence-moyenne">moyenne : de 50 à moins de 80 %</span>
  <span class="confidence confidence-elevee">élevée : 80 % et plus</span>
  <span class="confidence confidence-inconnue">non renseignée</span>.
  La confiance ne mesure ni la gravité ni la conformité : tous ces signalements restent à vérifier.</p>` : '';

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rapport d'accessibilité RGAA — ${esc(summary.date)}</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 70rem; padding: 0 1rem; color: #1a1a1a; }
  h1 { border-bottom: 3px solid #000091; padding-bottom: .5rem; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  caption { text-align: left; font-weight: bold; margin-bottom: .5rem; }
  th, td { border: 1px solid #666; padding: .5rem; text-align: left; vertical-align: top; }
  th { background: #eee; }
  pre { white-space: pre-wrap; word-break: break-all; background: #f5f5f5; padding: .5rem; font-size: .8rem; }
  .impact { padding: .15rem .5rem; border-radius: .25rem; font-weight: bold; white-space: nowrap; }
  .impact-critical { background: #ce0500; color: #fff; }
  .impact-serious { background: #b34000; color: #fff; }
  .impact-moderate { background: #716043; color: #fff; }
  .impact-minor { background: #eee; color: #1a1a1a; }
  .source { padding: .15rem .5rem; border-radius: .25rem; font-weight: bold; white-space: nowrap; }
  .source-heuristique { background: #e8edff; color: #000091; }
  .source-ia { background: #feebcb; color: #6e445a; }
  .source-axe { background: #e3f3e3; color: #18753c; }
  .confidence { display: inline-block; padding: .15rem .5rem; border: 1px solid currentColor; border-radius: .25rem; font-weight: bold; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .confidence-faible { background: #eee; color: #333; }
  .confidence-moyenne { background: #dcecff; color: #003a70; }
  .confidence-elevee { background: #eee5ff; color: #4a2473; }
  .confidence-inconnue { background: #fff; color: #333; }
  .state { display: inline-block; margin-left: .25rem; padding: .1rem .4rem; border-radius: .25rem; background: #fef3e0; color: #7a4d00; font-size: .85em; }
  .interactions { color: #444; font-size: .9em; }
  .captures { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start; }
  .capture { margin: .5rem 0; max-width: 100%; }
  .capture img { display: block; max-width: 100%; height: auto; border: 1px solid #666; }
  .capture figcaption { font-size: .85em; margin-top: .25rem; overflow-wrap: anywhere; }
  .kpi { display: inline-block; margin-right: 2rem; }
  .kpi strong { font-size: 1.5rem; display: block; }
</style>
</head>
<body>
<h1>Rapport d'accessibilité RGAA</h1>
<p>Référentiel : ${esc(summary.referential)} — Généré le ${esc(new Date(summary.date).toLocaleString('fr-FR'))}</p>
${coverageHtml}
${aiUsageHtml}
${legendIA}
${summary.manualAudit ? `<section aria-labelledby="titre-audit-manuel">
  <h2 id="titre-audit-manuel">Audit manuel</h2>
  <p><a href="${esc(summary.manualAudit.file)}">Grille d'audit manuel par page et parcours (CSV)</a> : à compléter selon les <a href="https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/">tests officiels du RGAA</a>. Les verdicts ne sont pas calculés par l'outil.</p>
  <p>La grille existante est conservée lors d'une nouvelle analyse : vérifier que son périmètre correspond à ce rapport.</p>
</section>` : ''}
<section aria-labelledby="titre-synthese">
  <h2 id="titre-synthese">Synthèse</h2>
  <p>
    <span class="kpi"><strong>${totals.pages}</strong> pages analysées</span>${totals.parcours ? `
    <span class="kpi"><strong>${totals.parcours}</strong> parcours rejoués</span>` : ''}
    <span class="kpi"><strong>${totals.violationsBySeverity.critical}</strong> critiques</span>
    <span class="kpi"><strong>${totals.violationsBySeverity.serious}</strong> sérieuses</span>
    <span class="kpi"><strong>${totals.violationsBySeverity.moderate}</strong> modérées</span>
    <span class="kpi"><strong>${totals.violationsBySeverity.minor}</strong> mineures</span>
    <span class="kpi"><strong>${totals.findings ?? 0}</strong> signalements à vérifier</span>
  </p>
  <p>Seuil d'échec CI : <code>${esc(summary.config.failOn)}</code> — Occurrences au-dessus du seuil : <strong>${totals.violationsAboveThreshold}</strong> (tolérance : ${summary.config.maxViolations})</p>
</section>
${siteFindingsHtml}
${pagesHtml}
${errorsHtml}
</body>
</html>`;
}
