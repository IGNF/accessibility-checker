import { verifierRapportRgaa4 } from './referentiel-rgaa.js';

function indexViolations(report, label) {
  if (!report || typeof report !== 'object' || !Array.isArray(report.pages)) {
    throw new Error(`${label} invalide : le rapport doit contenir un tableau "pages".`);
  }
  verifierRapportRgaa4(report, label);

  const index = new Map();
  for (const [pageIndex, page] of report.pages.entries()) {
    if (!page || typeof page.url !== 'string' || !Array.isArray(page.violations)) {
      throw new Error(`${label} invalide : page n°${pageIndex + 1} sans URL ou tableau "violations".`);
    }

    for (const violation of page.violations) {
      if (!violation || typeof violation.rule !== 'string' || !Array.isArray(violation.nodes)) {
        throw new Error(`${label} invalide : violation sans règle ou tableau "nodes".`);
      }

      const nodes = violation.nodes;
      for (const [nodeIndex, node] of nodes.entries()) {
        if (!node || typeof node.target !== 'string') {
          throw new Error(`${label} invalide : cible absente pour la règle "${violation.rule}".`);
        }
        addOccurrence(index, page, violation, node.target, nodeIndex);
      }

      const undisplayedCount = Math.max(0, (violation.nodeCount ?? nodes.length) - nodes.length);
      for (let i = 0; i < undisplayedCount; i++) {
        addOccurrence(index, page, violation, null, i);
      }
    }
  }
  return index;
}

function addOccurrence(index, page, violation, target, anonymousIndex) {
  const key = JSON.stringify([
    page.url,
    page.parcours ?? null,
    violation.rule,
    target ?? `__occurrence_non_detaillee_${anonymousIndex}`
  ]);
  const current = index.get(key);
  const detail = {
    url: page.url,
    ...(page.parcours ? { parcours: page.parcours } : {}),
    rule: violation.rule,
    impact: violation.impact ?? 'minor',
    rgaaCriteria: violation.rgaaCriteria ?? [],
    target
  };
  if (current) {
    current.count++;
    current.items.push(detail);
  } else {
    index.set(key, { count: 1, items: [detail] });
  }
}

export function validateReport(report, label = 'Rapport') {
  indexViolations(report, label);
}

export function compareReports(currentReport, baselineReport, { unavailablePages = [] } = {}) {
  const current = indexViolations(currentReport, 'Rapport courant');
  const baseline = indexViolations(baselineReport, 'Baseline');
  const unavailable = new Set(
    unavailablePages.map(({ url, parcours }) => JSON.stringify([url, parcours ?? null]))
  );
  const newViolations = [];
  const resolvedViolations = [];

  for (const key of new Set([...current.keys(), ...baseline.keys()])) {
    const currentEntry = current.get(key);
    const baselineEntry = baseline.get(key);
    const difference = (currentEntry?.count ?? 0) - (baselineEntry?.count ?? 0);
    if (difference > 0) {
      newViolations.push(...currentEntry.items.slice(-difference));
    } else if (difference < 0) {
      const occurrence = baselineEntry.items[0];
      if (unavailable.has(JSON.stringify([occurrence.url, occurrence.parcours ?? null]))) continue;
      resolvedViolations.push(...baselineEntry.items.slice(0, -difference));
    }
  }

  const sort = (a, b) =>
    a.url.localeCompare(b.url) ||
    (a.parcours ?? '').localeCompare(b.parcours ?? '') ||
    a.rule.localeCompare(b.rule) ||
    (a.target ?? '').localeCompare(b.target ?? '');
  newViolations.sort(sort);
  resolvedViolations.sort(sort);
  return { newViolations, resolvedViolations };
}
