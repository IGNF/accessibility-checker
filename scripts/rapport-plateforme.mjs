#!/usr/bin/env node
/**
 * Rapport de synthèse autonome d'une plateforme à partir du JSON produit par rgaa-ci :
 * synthèse visuelle (taux indicatif, sévérités, thématiques, pages les plus touchées),
 * fiches d'anomalies prioritaires avec impact utilisateur et correction, résultats par
 * page, parcours, signalements « à vérifier », mosaïque de couverture des 106 critères
 * et annexe détaillée repliable. Produit le rapport HTML, une grille CSV des
 * 106 critères sans verdict de conformité automatisé et, si Google Chrome est
 * disponible, le rapport PDF.
 *
 * Usage : node scripts/rapport-plateforme.mjs <dossier-de-sortie-rgaa-ci> [--nom "Cartes.gouv.fr"]
 *         [--connecte <regex des URL de l'espace connecté>] [--seuil-ia 0.7] [--note <texte>] [--sans-pdf]
 */
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { contrastLabel } from '../src/captures.js';
import { VERSION_RGAA_4_1, verifierRapportRgaa4 } from '../src/referentiel-rgaa.js';

const args = process.argv.slice(2);
const AVEC_VALEUR = ['--nom', '--connecte', '--seuil-ia', '--note'];
const dossier = args.find((a, i) => !a.startsWith('--') && !AVEC_VALEUR.includes(args[i - 1]));
if (!dossier || !existsSync(join(dossier, 'rgaa-report.json'))) {
  console.error('Usage : node scripts/rapport-plateforme.mjs <dossier contenant rgaa-report.json> [--nom …] [--connecte <regex>] [--seuil-ia 0.7] [--note <texte>] [--sans-pdf]');
  process.exit(2);
}
const opt = (n, def) => { const i = args.indexOf(n); return i === -1 ? def : args[i + 1]; };
const NOTE = opt('--note', '');
if (args.includes('--note') && (!NOTE?.trim() || NOTE.startsWith('--'))) {
  console.error('--note nécessite un texte non vide.');
  process.exit(2);
}
const d = JSON.parse(readFileSync(join(dossier, 'rgaa-report.json'), 'utf8'));
try {
  verifierRapportRgaa4(d, 'Rapport source');
} catch (e) {
  console.error(e.message);
  process.exit(2);
}
const INTITULES = JSON.parse(readFileSync(new URL('../src/rgaa-intitules.json', import.meta.url), 'utf8'));
const origine = new URL(d.pages[0].url).origin;
const NOM = opt('--nom', new URL(origine).host);
const CONNECTE = new RegExp(opt('--connecte', 'tableau-de-bord|mes-cles|mon-compte|mon-espace|compte'), 'i');
const SEUIL_IA = Number(opt('--seuil-ia', '0.7'));
const SANS_PDF = args.includes('--sans-pdf');

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const numSort = (a, b) => a.localeCompare(b, 'fr', { numeric: true });
const short = (u) => (u.replace(origine, '').replace(/%20/g, ' ').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '<id>')) || '/';
const THEMES = { 1: 'Images', 2: 'Cadres', 3: 'Couleurs', 4: 'Multimédia', 5: 'Tableaux', 6: 'Liens', 7: 'Scripts', 8: 'Éléments obligatoires', 9: 'Structuration', 10: 'Présentation', 11: 'Formulaires', 12: 'Navigation', 13: 'Consultation' };
const theme = (c) => THEMES[Number(String(c).split('.')[0])] ?? '';
const SEV = { critical: 'Critique', serious: 'Sérieuse', moderate: 'Modérée', minor: 'Mineure' };
const SEV_ORDER = ['critical', 'serious', 'moderate', 'minor'];
const SEV_COLOR = { critical: '#ce0500', serious: '#e4794a', moderate: '#716043', minor: '#929292' };
const chip = (s) => `<span class="chip chip-${s}">${SEV[s] ?? s}</span>`;
const resume = (m) => String(m ?? '').replace(/\s+/g, ' ').trim();
const normaliserId = (s) => String(s ?? '').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>');
const date = new Date(d.date).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

/** Impact utilisateur et correction, en langage clair, pour les critères les plus fréquents. */
const GUIDE = {
  '1.1': ['Les personnes aveugles entendent le nom du fichier, ou rien, à la place de l’image.', 'Ajouter un attribut <code>alt</code> décrivant l’information portée par l’image (ou <code>alt=""</code> si elle est décorative).'],
  '2.1': ['Un cadre sans titre est annoncé « cadre » sans indication de son contenu.', 'Renseigner <code>title</code> sur chaque <code>&lt;iframe&gt;</code>.'],
  '3.2': ['Les personnes malvoyantes, ou en plein soleil, ne lisent pas le texte.', 'Atteindre un rapport de contraste de 4,5:1 (texte courant) ou 3:1 (texte large) entre le texte et son fond.'],
  '6.2': ['Un lien sans intitulé est annoncé « lien » : impossible de savoir où il mène.', 'Donner un texte au lien, un <code>alt</code> à son image, ou un <code>aria-label</code>.'],
  '7.1': ['Un bouton sans nom ou un composant mal construit est inutilisable au lecteur d’écran et au clavier.', 'Nommer chaque bouton (texte, <code>aria-label</code>) et ne pas imbriquer d’éléments interactifs.'],
  '7.3': ['Un composant inaccessible au clavier bloque la navigation sans souris.', 'Utiliser des éléments natifs (<code>button</code>, <code>a</code>) ou gérer <code>tabindex</code> et les touches clavier.'],
  '8.1': ['Sans doctype valide, le rendu et la restitution peuvent varier.', 'Déclarer <code>&lt;!DOCTYPE html&gt;</code>.'],
  '8.2': ['Un attribut ARIA invalide fausse ce qu’annoncent les technologies d’assistance.', 'Corriger les valeurs : <code>aria-owns</code> / <code>aria-controls</code> doivent référencer des <code>id</code> existants.'],
  '8.9': ['Les balises détournées pour la mise en forme perturbent la lecture structurée.', 'Remplacer les attributs et balises de présentation par du CSS.'],
  '9.1': ['Les titres servent de table des matières au lecteur d’écran : un saut de niveau ou un titre vide désoriente.', 'Un seul <code>h1</code>, des niveaux consécutifs, aucun titre vide.'],
  '9.2': ['Sans zone principale identifiée, impossible d’aller directement au contenu.', 'Entourer le contenu principal d’un <code>&lt;main&gt;</code> unique ; <code>header</code>, <code>nav</code>, <code>footer</code> pour les autres zones.'],
  '9.3': ['Une liste mal formée n’est pas annoncée comme telle (nombre d’éléments, position).', 'Ne placer que des <code>&lt;li&gt;</code> dans <code>&lt;ul&gt;</code> / <code>&lt;ol&gt;</code>, et des <code>&lt;li&gt;</code> uniquement dans une liste.'],
  '10.11': ['Le défilement horizontal sur mobile ou en zoom 400 % rend la lecture pénible.', 'Mise en page fluide : largeurs relatives, media queries, images redimensionnables.'],
  '11.1': ['Un champ sans étiquette est annoncé « champ de saisie » sans indication de ce qu’il attend.', 'Associer un <code>&lt;label for&gt;</code> à chaque champ, ou <code>aria-label</code> / <code>aria-labelledby</code>.'],
  '11.6': ['Sans légende, le lien entre des champs regroupés (boutons radio, cases) n’est pas annoncé.', 'Ajouter une <code>&lt;legend&gt;</code> non vide en premier enfant de chaque <code>&lt;fieldset&gt;</code>.'],
  '11.10': ['Sans message d’erreur relié au champ, l’utilisateur ne sait pas quoi corriger.', 'Relier le message au champ par <code>aria-describedby</code> et marquer <code>aria-invalid="true"</code>.'],
  '12.6': ['Le contenu hors de toute région (en-tête, navigation, principal, pied) échappe à la navigation rapide.', 'Inclure chaque bloc dans un landmark (<code>main</code>, <code>aside</code>, <code>footer</code>…).'],
  '12.8': ['Après une action, un focus mal placé oblige à tout reparcourir au clavier.', 'Déplacer le focus vers le premier champ en erreur ou vers le nouveau contenu.']
};

const QUALIFICATION_REGLES = {
  'aria-required-attr': {
    impact: 'Élevé',
    effet: 'Une technologie d’assistance peut ne pas connaître l’état réel du composant.',
    effort: 'Modéré',
    recommandation: 'Ajouter les attributs ARIA requis et synchroniser leurs valeurs avec l’état réel du composant.'
  },
  'button-name': {
    impact: 'Élevé',
    effet: 'Les personnes utilisant un lecteur d’écran peuvent ne pas identifier l’action du bouton.',
    effort: 'Faible',
    recommandation: 'Donner au bouton un nom accessible qui décrit son action (texte visible ou aria-label).'
  },
  'color-contrast': {
    impact: 'Modéré',
    effet: 'Le texte peut être difficile à lire pour les personnes malvoyantes ou en situation de forte luminosité.',
    effort: 'Modéré',
    recommandation: 'Ajuster les couleurs du texte et du fond pour atteindre le contraste exigé.'
  },
  'empty-heading': {
    impact: 'Modéré',
    effet: 'Un titre vide perturbe la navigation par titres des personnes utilisant un lecteur d’écran.',
    effort: 'Faible',
    recommandation: 'Donner un intitulé pertinent au titre ou retirer le titre s’il est inutile.'
  },
  'heading-order': {
    impact: 'Modéré',
    effet: 'Une hiérarchie incohérente rend la structure de la page plus difficile à comprendre.',
    effort: 'Modéré',
    recommandation: 'Réorganiser les niveaux de titre selon la structure du contenu, sans saut de niveau.'
  },
  'page-has-heading-one': {
    impact: 'Modéré',
    effet: 'Sans titre principal, certaines personnes perdent un repère important pour comprendre la page.',
    effort: 'Faible',
    recommandation: 'Ajouter un titre principal pertinent de niveau 1.'
  },
  'rgaa-duplicate-id': {
    impact: 'Modéré',
    effet: 'Les liens, étiquettes ou références ARIA peuvent désigner le mauvais élément.',
    effort: 'Modéré',
    recommandation: 'Rendre chaque valeur id unique et vérifier les références qui la ciblent.'
  },
  'rgaa-presentation-markup': {
    impact: 'Faible',
    effet: 'Des balises de présentation peuvent produire une restitution moins prévisible.',
    effort: 'Modéré',
    recommandation: 'Remplacer les balises ou attributs de présentation par des règles CSS.'
  },
  'rgaa-reflow-320': {
    impact: 'Élevé',
    effet: 'Sur petit écran ou avec un fort zoom, le défilement horizontal peut empêcher une lecture confortable.',
    effort: 'Modéré',
    recommandation: 'Adapter la mise en page pour éviter le défilement horizontal à 320 px, hors contenus qui le nécessitent.'
  },
  'scrollable-region-focusable': {
    impact: 'Élevé',
    effet: 'Une zone défilante inaccessible au clavier peut empêcher d’atteindre une partie de son contenu.',
    effort: 'Modéré',
    recommandation: 'Rendre la zone défilante atteignable et utilisable au clavier.'
  }
};
const qualificationRegle = (rule) => QUALIFICATION_REGLES[rule] ?? {
  impact: 'À qualifier',
  effet: 'L’impact dépend du contexte d’utilisation.',
  effort: 'À estimer',
  recommandation: ''
};
const qualificationHtml = (rule) => {
  const q = qualificationRegle(rule);
  return `<span class="evaluation">Impact estimé : <b>${esc(q.impact)}</b> · Effort estimé : <b>${esc(q.effort)}</b>${q.effort === 'Faible' ? ' · potentiel gain rapide' : ''}</span>`;
};

const pages = d.pages.filter((p) => !p.parcours);
const parcours = d.pages.filter((p) => p.parcours);
const estConnecte = (p) => CONNECTE.test(p.url);
const pagesConnectees = pages.filter(estConnecte);
const label = (p) => (p.parcours ? `parcours « ${p.parcours} »` : short(p.url));
const destination = (p) => p.resolvedUrl || p.url;
const destinations = new Map();
for (const p of pages) {
  const key = destination(p);
  const groupe = destinations.get(key) ?? [];
  groupe.push(p);
  destinations.set(key, groupe);
}
const destinationsUniques = [...destinations].map(([url, sources]) => ({ url, sources }));

const cleViolationDestination = (v) => JSON.stringify([
  v.rule, v.rgaaCriteria, v.impact, v.state,
  v.nodes.map((nd) => [nd.target, nd.html, nd.failureSummary, nd.contrast]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
]);
const violationsParDestination = (sources) => {
  const uniques = new Map();
  for (const p of sources) {
    for (const v of p.violations) {
      const key = cleViolationDestination(v);
      const existant = uniques.get(key);
      if (!existant || v.nodeCount > existant.nodeCount) uniques.set(key, v);
    }
  }
  return [...uniques.values()];
};
const signalementsParDestination = (sources) => {
  const uniques = new Map();
  for (const p of sources) {
    for (const f of p.findings) {
      const key = JSON.stringify([f.source, f.criterion, f.target, f.message, f.state]);
      if (!uniques.has(key)) uniques.set(key, f);
    }
  }
  return [...uniques.values()];
};
const statsDestination = (sources) => {
  const violations = violationsParDestination(sources);
  const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  const criteres = new Set();
  for (const v of violations) {
    counts[v.impact] = (counts[v.impact] ?? 0) + v.nodeCount;
    for (const c of v.rgaaCriteria ?? []) criteres.add(c);
  }
  return { violations, counts, total: Object.values(counts).reduce((s, n) => s + n, 0), criteres, findings: signalementsParDestination(sources) };
};

// ---------- Indicateurs ----------
const testes = d.coverage.auto ?? [];
const aVerifier = d.coverage.review ?? [];
const criteresEnEchec = new Set(d.pages.flatMap((p) => p.violations.flatMap((v) => v.rgaaCriteria ?? [])));
const critEchec = new Set([...criteresEnEchec].filter((c) => testes.includes(c)));
const taux = Math.round((100 * (testes.length - critEchec.size)) / testes.length);
const couleurTaux = taux >= 90 ? '#18753c' : taux >= 70 ? '#b34000' : '#ce0500';
const sevCount = d.totals.violationsBySeverity;
const totalOcc = Object.values(sevCount).reduce((s, n) => s + n, 0);
const totalOccDestinations = destinationsUniques.reduce((s, g) => s + statsDestination(g.sources).total, 0)
  + parcours.reduce((s, p) => s + p.violations.reduce((n, v) => n + v.nodeCount, 0), 0);
const occRevelees = d.pages.reduce((s, p) => s + p.violations.filter((v) => v.state).reduce((t, v) => t + v.nodeCount, 0), 0);

// ---------- Agrégats ----------
const parCritere = {};
const parTheme = {};
const parPage = [];
/** Empreinte d'une occurrence : un même défaut répété sur plusieurs pages (en-tête, pied de page…) a la même. */
const cleOccurrence = (v, nd) => JSON.stringify([v.rule, normaliserId(nd.target), normaliserId(nd.html), nd.failureSummary]);
const mesureContraste = ({ contrast: c }) => c ? [c.ratio, c.expected, c.fg, c.bg] : null;
const groupesNoeuds = (v) => {
  const groupes = new Map();
  for (const nd of v.nodes) {
    const mesure = mesureContraste(nd);
    const cle = v.rule === 'rgaa-duplicate-id'
      ? JSON.stringify([v.rule, v.state, nd.failureSummary])
      : mesure
        ? JSON.stringify([v.rule, v.state, mesure])
        : cleOccurrence(v, nd);
    const groupe = groupes.get(cle) ?? { cle, mesure, noeuds: [], cibles: new Set() };
    groupe.noeuds.push(nd);
    groupe.cibles.add(nd.target);
    groupes.set(cle, groupe);
  }
  const valeurs = [...groupes.values()];
  return valeurs.map((groupe) => ({
    ...groupe,
    count: valeurs.length === 1 ? v.nodeCount : groupe.noeuds.length,
    cle: groupe.cle
  }));
};
/** Agrège les captures pour les parcours, sans répéter la même illustration d'un état. */
const ajouterCaptures = (map, v, p) => {
  for (const groupe of groupesNoeuds(v)) {
    const nd = groupe.noeuds.find((node) => node.capture?.file);
    if (!nd) continue;
    const cap = map.get(groupe.cle) ?? { ...nd.capture, target: nd.target, contrast: nd.contrast, state: v.state, impact: v.impact, pages: new Set() };
    cap.pages.add(label(p));
    map.set(groupe.cle, cap);
  }
};
const cleConstat = (critere, v, groupe) => JSON.stringify([critere, groupe.cle]);
const ajouterConstats = (e, critere, v, p) => {
  for (const groupe of groupesNoeuds(v)) {
    const cle = cleConstat(critere, v, groupe);
    const constat = e.constats.get(cle) ?? {
      id: `constat-${critere.replaceAll('.', '-')}-${e.constats.size + 1}`,
      cle, critere, rule: v.rule, impact: v.impact, help: v.help, state: v.state,
      html: groupe.noeuds[0]?.html ?? '', failureSummary: groupe.noeuds[0]?.failureSummary ?? '',
      cibles: new Set(), sources: new Map(), captures: new Map(), observations: 0
    };
    for (const cible of groupe.cibles) constat.cibles.add(cible);
    const source = constat.sources.get(p.url) ?? { page: label(p), url: p.url, destination: destination(p), count: 0 };
    source.count += groupe.count;
    constat.sources.set(p.url, source);
    constat.observations += groupe.count;
    for (const nd of groupe.noeuds) {
      if (nd.capture?.file && !constat.captures.has(nd.capture.file)) constat.captures.set(nd.capture.file, { ...nd.capture, target: nd.target, contrast: nd.contrast });
    }
    e.constats.set(cle, constat);
  }
};
for (const p of d.pages) {
  const b = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const v of p.violations) {
    b[v.impact] = (b[v.impact] ?? 0) + v.nodeCount;
    for (const c of v.rgaaCriteria?.length ? v.rgaaCriteria : ['—']) {
      const e = (parCritere[c] ??= { occ: 0, pages: new Set(), regles: {}, sev: 'minor', revele: 0, constats: new Map() });
      e.occ += v.nodeCount;
        e.destinations ??= new Set();
        e.destinations.add(destination(p));
      e.pages.add(label(p));
      e.regles[v.rule] = (e.regles[v.rule] ?? 0) + v.nodeCount;
      if (SEV_ORDER.indexOf(v.impact) < SEV_ORDER.indexOf(e.sev)) e.sev = v.impact;
      if (v.state) e.revele += v.nodeCount;
      ajouterConstats(e, c, v, p);
    }
  }
  parPage.push({ p, b, total: Object.values(b).reduce((s, n) => s + n, 0) });
}
for (const groupe of destinationsUniques) {
  for (const v of violationsParDestination(groupe.sources)) {
    for (const c of v.rgaaCriteria?.length ? v.rgaaCriteria : ['—']) {
      const t = theme(c) || 'Hors RGAA';
      parTheme[t] = (parTheme[t] ?? 0) + v.nodeCount;
    }
  }
  for (const p of parcours) {
    for (const v of p.violations) {
      for (const c of v.rgaaCriteria?.length ? v.rgaaCriteria : ['—']) {
        const t = theme(c) || 'Hors RGAA';
        parTheme[t] = (parTheme[t] ?? 0) + v.nodeCount;
      }
    }
  }
}
const criteresTries = Object.keys(parCritere).sort((a, b) => SEV_ORDER.indexOf(parCritere[a].sev) - SEV_ORDER.indexOf(parCritere[b].sev) || parCritere[b].occ - parCritere[a].occ || numSort(a, b));
const prioritaires = criteresTries.filter((c) => ['critical', 'serious'].includes(parCritere[c].sev));
const autres = criteresTries.filter((c) => !prioritaires.includes(c));
const maxTheme = Math.max(1, ...Object.values(parTheme));
const topPages = [
  ...destinationsUniques.map((groupe) => {
    const stats = statsDestination(groupe.sources);
    return { p: groupe.sources[0], sources: groupe.sources, counts: stats.counts, total: stats.total };
  }),
  ...parPage.filter(({ p }) => p.parcours).map(({ p, b, total }) => ({ p, counts: b, total }))
].sort((a, b) => b.total - a.total).slice(0, 8).filter((x) => x.total);
const maxPage = Math.max(1, ...topPages.map((x) => x.total));

const findings = d.pages.flatMap((p) => p.findings.map((f) => ({ ...f, parcours: p.parcours, destination: destination(p) })));
const heur = findings.filter((f) => f.source !== 'ia');
const ia = findings.filter((f) => f.source === 'ia');
const iaRetenus = ia.filter((f) => typeof f.confidence === 'number' && f.confidence >= SEUIL_IA);
const normaliserMessage = (message) => resume(message)
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>')
  .replace(/\b\d+(?=\s+(?:règles?|liens?|éléments?|titres?|documents?|formulaires?|occurrences?))/gi, 'N');
const construireGroupesFindings = (liste, cle) => {
  const groupes = new Map();
  for (const finding of liste) {
    const key = JSON.stringify(cle(finding));
    const groupe = groupes.get(key) ?? { contextes: new Map(), messages: new Map(), confiance: 0 };
    const contexte = [finding.destination, finding.parcours, finding.state, finding.target];
    groupe.contextes.set(JSON.stringify(contexte), contexte);
    const message = groupe.messages.get(finding.message) ?? { message: finding.message, count: 0, confiance: finding.confidence ?? 0 };
    message.count += 1;
    message.confiance = Math.max(message.confiance, finding.confidence ?? 0);
    groupe.messages.set(finding.message, message);
    groupe.confiance = Math.max(groupe.confiance, finding.confidence ?? 0);
    if (!groupe.exemple || (finding.confidence ?? 0) > (groupe.exemple.confidence ?? 0)) groupe.exemple = finding;
    groupes.set(key, groupe);
  }
  return [...groupes.values()];
};
const groupesHeuristiques = construireGroupesFindings(heur, (f) => [
  f.source, f.criterion, f.state ?? '', normaliserMessage(f.message)
]);
const groupesIA = construireGroupesFindings(iaRetenus, (f) => [
  f.source, f.criterion, normaliserId(f.target), normaliserMessage(f.message)
]);
const groupeParCritere = (list) => {
  const groupes = new Map();
  for (const groupe of list) {
    const critere = groupe.exemple.criterion;
    const liste = groupes.get(critere) ?? [];
    liste.push(groupe);
    groupes.set(critere, liste);
  }
  return [...groupes].sort((a, b) => numSort(a[0], b[0]));
};
const heurParCritere = groupeParCritere(groupesHeuristiques);
const iaParCritere = groupeParCritere(groupesIA);

// ---------- Composants ----------
const statsSources = (sources) => {
  const parDestination = new Map();
  for (const source of sources.values()) {
    const entry = parDestination.get(source.destination) ?? { count: 0, sources: [] };
    entry.count = Math.max(entry.count, source.count);
    entry.sources.push(source);
    parDestination.set(source.destination, entry);
  }
  return {
    parDestination,
    observations: [...parDestination.values()].reduce((s, entry) => s + entry.count, 0)
  };
};
const detailsSources = (sources) => {
  if (sources.size < 2 && [...sources.values()].every((s) => s.url === s.destination)) return '';
  return `<details><summary>URL sources et destinations (${sources.size})</summary><ul class="liste">${[...sources.values()].map((s) => `<li><code>${esc(short(s.url))}</code>${s.url !== s.destination ? ` → <code>${esc(short(s.destination))}</code>` : ''} (${s.count})</li>`).join('')}</ul></details>`;
};
const barre = (counts) => {
  const tot = Object.values(counts).reduce((s, n) => s + n, 0);
  if (!tot) return '<span class="vide">aucune</span>';
  return `<span class="stack" title="${SEV_ORDER.map((s) => `${SEV[s]} : ${counts[s] ?? 0}`).join(', ')}">${SEV_ORDER.filter((s) => counts[s]).map((s) => `<i style="width:${(100 * counts[s]) / tot}%;background:${SEV_COLOR[s]}"></i>`).join('')}</span> <b>${tot}</b>`;
};
const kpi = (n, l, color) => `<div class="kpi"${color ? ` style="border-top-color:${color}"` : ''}><strong${color ? ` style="color:${color}"` : ''}>${n}</strong><span>${l}</span></div>`;
const exemple = (x) => `<li><span class="ex-head">${chip(x.impact)} ${esc(x.help)}${x.state ? ` <span class="state">${esc(x.state)}</span>` : ''} <code class="page">${esc(x.page)}</code></span><code class="sel">${esc(x.node.target)}</code><pre>${esc(x.node.html.slice(0, 200))}</pre>${x.node.failureSummary ? `<p class="fix">${esc(resume(x.node.failureSummary).replace(/^Corriger (tous|l’un) (les|des) éléments suivants\s*:\s*/i, '').slice(0, 260))}</p>` : ''}</li>`;

// Captures d'écran : les premières sont visibles, les autres dans un bloc repliable (déplié dans le PDF)
const CAPTURES_VISIBLES = 6;
const figureCapture = (x) => {
  const dims = Number.isInteger(x.width) && Number.isInteger(x.height) ? ` width="${x.width}" height="${x.height}"` : '';
  const contraste = contrastLabel(x.contrast);
  const pagesCap = [...x.pages];
  return `<figure class="capture"><img src="${esc(x.file)}"${dims} alt="Capture d’écran : l’élément fautif est encadré en rouge"><figcaption>${chip(x.impact)}${contraste ? ` <b>${esc(contraste.charAt(0).toUpperCase() + contraste.slice(1))}</b>` : ''}${x.nbCibles > 1 ? ` <small>Exemple pour ${x.nbCibles} éléments ayant la même mesure</small>` : ''}<code class="sel">${esc(x.target)}</code>${pagesCap.slice(0, 3).map((pg) => `<code class="page">${esc(pg)}</code>`).join(' ')}${pagesCap.length > 3 ? ` <small>+${pagesCap.length - 3} page(s)</small>` : ''}${x.state ? ` <span class="state">${esc(x.state)}</span>` : ''}</figcaption></figure>`;
};
const constatHtml = (constat, sousElement = false, resumeCommun = false) => {
  const { parDestination, observations } = statsSources(constat.sources);
  const cibles = [...constat.cibles];
  const sourcesCaptures = [...constat.captures.values()];
  const figures = sourcesCaptures.slice(0, 1).map((capture) => figureCapture({
    ...capture,
    nbCibles: cibles.length,
    pages: new Set([...parDestination.keys()].map((url) => short(url))),
    impact: constat.impact,
    state: constat.state
  })).join('');
  const portee = `${observations} occurrence(s) sur ${parDestination.size} destination(s).`;
  const cible = cibles.length === 1
    ? `<code class="sel">${esc(cibles[0])}</code>`
    : `<details><summary>${cibles.length} éléments concernés</summary><ul class="liste">${cibles.map((x) => `<li><code>${esc(x)}</code></li>`).join('')}</ul></details>`;
  const entete = sousElement
    ? `${[...parDestination.keys()].slice(0, 3).map((url) => `<code class="page">${esc(short(url))}</code>`).join(' ')}${parDestination.size > 3 ? ` <small>+${parDestination.size - 3}</small>` : ''}${constat.state ? ` <span class="state">${esc(constat.state)}</span>` : ''} <small>${esc(portee)}</small>`
    : `${chip(constat.impact)} ${esc(constat.help)}${constat.state ? ` <span class="state">${esc(constat.state)}</span>` : ''} <code>${esc(constat.rule)}</code> ${qualificationHtml(constat.rule)}`;
  return `<li id="${esc(constat.id)}"><span class="ex-head">${entete}</span>${sousElement ? '' : `<p class="fix">${esc(portee)}</p>`}${cible}${constat.html ? `<pre>${esc(constat.html.slice(0, 240))}</pre>` : ''}${constat.failureSummary && !resumeCommun ? `<p class="fix">${esc(resume(constat.failureSummary).slice(0, 260))}</p>` : ''}${detailsSources(constat.sources)}${figures}</li>`;
};
/** Fiche détaillée : un intitulé par règle, puis chaque élément fautif sans répéter cet intitulé. */
const SOUS_ELEMENTS_VISIBLES = 3;
const constatsParRegleHtml = (constats) => {
  const groupes = new Map();
  for (const constat of constats) {
    const cle = JSON.stringify([constat.rule, constat.impact, constat.help]);
    groupes.set(cle, [...(groupes.get(cle) ?? []), constat]);
  }
  return `<ul class="exemples">${[...groupes.values()].map((liste) => {
    if (liste.length === 1) return constatHtml(liste[0]);
    const [premier] = liste;
    const sources = new Map(liste.flatMap((c) => [...c.sources]));
    const destinationsGroupe = new Set([...sources.values()].map((s) => s.destination));
    const observations = liste.reduce((t, c) => t + statsSources(c.sources).observations, 0);
    const resumeCommun = new Set(liste.map((c) => c.failureSummary)).size === 1 && premier.failureSummary;
    const visibles = liste.slice(0, SOUS_ELEMENTS_VISIBLES);
    const reste = liste.slice(SOUS_ELEMENTS_VISIBLES);
    const sous = (l) => `<ul class="exemples sous">${l.map((c) => constatHtml(c, true, !!resumeCommun)).join('')}</ul>`;
    return `<li><span class="ex-head">${chip(premier.impact)} ${esc(premier.help)} <code>${esc(premier.rule)}</code> ${qualificationHtml(premier.rule)}</span><p class="fix">${observations} occurrence(s), ${liste.length} élément(s) ou groupe(s) distinct(s), ${destinationsGroupe.size} destination(s).</p>${resumeCommun ? `<p class="fix">${esc(resume(premier.failureSummary).slice(0, 260))}</p>` : ''}${sous(visibles)}${reste.length ? `<details><summary>${reste.length} autre(s) élément(s)</summary>${sous(reste)}</details>` : ''}</li>`;
  }).join('')}</ul>`;
};
const galerie = (captures) => {
  const liste = [...captures.values()].sort((a, b) => SEV_ORDER.indexOf(a.impact) - SEV_ORDER.indexOf(b.impact));
  if (!liste.length) return '';
  const reste = liste.slice(CAPTURES_VISIBLES);
  return `<div class="galerie"><p class="galerie-titre"><b>Captures d’écran</b> <small>(${liste.length}, élément fautif encadré en rouge)</small></p>
  <div class="captures">${liste.slice(0, CAPTURES_VISIBLES).map(figureCapture).join('')}</div>
  ${reste.length ? `<details><summary>${reste.length} autre(s) capture(s)</summary><div class="captures">${reste.map(figureCapture).join('')}</div></details>` : ''}</div>`;
};
const nbCaptures = new Set(Object.values(parCritere).flatMap((e) => [...e.constats.values()].filter((c) => c.captures.size).map((c) => c.id))).size;

const constatsCompactsHtml = (constats) => {
  const groupes = new Map();
  for (const constat of constats) {
    const intitule = constat.rule === 'rgaa-reflow-320'
      ? constat.help.replace(/ \(largeur de contenu .*\)$/, '')
      : constat.help;
    const cle = JSON.stringify([constat.rule, constat.impact, intitule]);
    const groupe = groupes.get(cle) ?? { intitule, constats: [], destinations: new Map() };
    groupe.constats.push(constat);
    for (const [url, source] of statsSources(constat.sources).parDestination) {
      groupe.destinations.set(url, (groupe.destinations.get(url) ?? 0) + source.count);
    }
    groupes.set(cle, groupe);
  }
  return `<ul class="liste">${[...groupes.values()].map((groupe) => {
    const constat = groupe.constats[0];
    const observations = [...groupe.destinations.values()].reduce((s, count) => s + count, 0);
    const avecMesures = constat.rule === 'rgaa-reflow-320';
    const avecEtats = groupe.constats.some((c) => c.state);
    const details = groupe.constats.map((c) => {
      const destinations = statsSources(c.sources).parDestination;
      return [...destinations].map(([url, source], index) => {
        const urlsDemandees = source.sources.filter((s) => s.url !== url);
        const mesure = c.help.startsWith(`${groupe.intitule} (`)
          ? c.help.slice(groupe.intitule.length + 2, -1)
          : c.help;
        return `<tr${index === 0 ? ` id="${esc(c.id)}"` : ''}><td><code>${esc(short(url))}</code>${urlsDemandees.length ? `<br><small>URL demandées : ${urlsDemandees.map((s) => `<code>${esc(short(s.url))}</code>`).join(' · ')}</small>` : ''}</td><td>${[...c.cibles].map((cible) => `<code class="sel">${esc(cible)}</code>`).join('')}</td><td class="n">${source.count}</td>${avecEtats ? `<td>${esc(c.state || 'État initial')}</td>` : ''}${avecMesures ? `<td>${esc(mesure)}</td>` : ''}</tr>`;
      }).join('');
    }).join('');
    return `<li>${chip(constat.impact)} <b>${esc(groupe.intitule)}</b> ${qualificationHtml(constat.rule)} · ${observations} occurrence(s), ${groupe.destinations.size} destination(s)<details><summary>Éléments et pages concernés</summary><div class="details-anomalie"><table><thead><tr><th>Destination</th><th>Éléments concernés</th><th>Occurrences</th>${avecEtats ? '<th>État</th>' : ''}${avecMesures ? '<th>Mesure du débordement</th>' : ''}</tr></thead><tbody>${details}</tbody></table></div></details></li>`;
  }).join('')}</ul>`;
};

const ficheCritere = (c, compact = false) => {
  const e = parCritere[c];
  const [impact, fix] = GUIDE[c] ?? [];
  const constats = [...e.constats.values()];
  return `<article class="fiche fiche-${e.sev}">
  <header><span class="num">${esc(c)}</span><div><h3>${esc(INTITULES[c] ?? 'Hors RGAA (bonne pratique)')}</h3><p class="meta">${esc(theme(c) || 'Hors RGAA')} · ${chip(e.sev)} · <b>${e.occ}</b> occurrence(s) sur <b>${e.pages.size}</b> URL demandée(s), regroupées en <b>${constats.length}</b> constat(s) distinct(s) sur <b>${e.destinations.size}</b> destination(s)${e.revele ? ` · <span class="state">${e.revele} révélée(s) par interaction</span>` : ''}</p></div></header>
  ${impact ? `<div class="guide"><p><b>Effet pour l’utilisateur :</b> ${impact}</p><p><b>Correction conseillée :</b> ${fix}</p></div>` : ''}
  <p class="ou"><b>URL concernées :</b> ${[...e.pages].slice(0, 10).map((p) => `<code>${esc(p)}</code>`).join(' ')}${e.pages.size > 10 ? ` <small>… +${e.pages.size - 10}</small>` : ''}. Le compteur est une somme par URL, pas un nombre de corrections distinctes.</p>
  ${compact
    ? constatsCompactsHtml(constats)
    : constatsParRegleHtml(constats)}
</article>`;
};

const statutCritere = (c) => {
  if (criteresEnEchec.has(c)) return 'echec';
  if (aVerifier.includes(c)) return 'review';
  if (testes.includes(c)) return 'sans-echec';
  return 'non-couvert';
};
const ETAT_CRITERE = {
  echec: ['Non-conformité établie', 't-echec', 'Échec'],
  review: ['À vérifier manuellement', 't-review', 'À vérifier'],
  'sans-echec': ['Aucune erreur automatique détectée', 't-ok', 'Sans erreur'],
  'non-couvert': ['Non couvert par ces contrôles', 't-hors', 'Non couvert']
};
const etatsCriteres = Object.keys(INTITULES).reduce((compte, c) => {
  const etat = statutCritere(c);
  compte[etat] = (compte[etat] ?? 0) + 1;
  return compte;
}, {});
const mosaique = Object.keys(INTITULES).sort(numSort).map((c) => {
  const st = statutCritere(c);
  const nb = parCritere[c]?.occ;
  const [etat, classe, court] = ETAT_CRITERE[st];
  return `<span class="tuile ${classe}" title="${esc(c)} — ${esc(INTITULES[c])} : ${esc(etat)}" aria-label="${esc(c)} — ${esc(INTITULES[c])} : ${esc(etat)}"><b>${c}</b><small>${esc(court)}</small>${nb ? `<small>${nb} occ.</small>` : ''}</span>`;
}).join('');

// ---------- Sections ----------
const htmlPages = destinationsUniques.map(({ url, sources }) => {
  const stats = statsDestination(sources);
  const interTxt = (p) => {
    const inter = p.interactions ?? {};
    return p.interactions ? `${(inter.disclosures ?? []).length} dépliable(s), ${(inter.modals ?? []).length} modale(s)${inter.menu320?.length ? ', menu 320 px' : ''}${inter.aborted ? ` ⚠ ${inter.aborted}` : ''}` : '—';
  };
  const interactions = [...new Set(sources.map(interTxt))].join(' · ');
  const demandee = sources.map((p) => short(p.url));
  const sourceTxt = sources.some((p) => p.url !== url)
    ? `<small>URL demandée${sources.length > 1 ? 's' : ''} : ${[...new Set(demandee)].map(esc).join(' · ')}</small>`
    : '';
  const crits = [...stats.criteres].sort(numSort);
  return `<tr><td><code>${esc(short(url))}</code> <small>(destination)</small><br>${sourceTxt}<br><small>${sources.some(estConnecte) ? '🔒 espace connecté' : 'public'} · ${esc(interactions)}</small></td><td class="bar">${barre(stats.counts)}</td><td>${crits.map((c) => `<span class="mini">${c}</span>`).join(' ') || '—'}</td><td class="n">${stats.findings.length}</td></tr>`;
}).join('');

const htmlParcours = parcours.map((pc) => {
  const captures = new Map();
  for (const v of pc.violations) ajouterCaptures(captures, v, pc);
  return `<article class="fiche fiche-parcours">
  <header><span class="num">▶</span><div><h3>${esc(pc.parcours)}</h3><p class="meta"><code>${esc(short(pc.url))}</code></p></div></header>
  <ol class="etapes">${(pc.etapes ?? []).map((e) => `<li>${esc(e.replace(/^\d+\.\s*/, ''))}</li>`).join('')}</ol>
  ${pc.violations.length ? `<p><b>${pc.violations.reduce((s, v) => s + v.nodeCount, 0)} occurrence(s) révélée(s) :</b></p><ul class="exemples">${pc.violations.map((v) => exemple({ impact: v.impact, help: `${v.rgaaCriteria.join(', ')} — ${v.help}`, state: v.state, page: label(pc), node: v.nodes[0] })).join('')}</ul>${galerie(captures)}` : '<p class="ok">Aucune violation supplémentaire révélée par ce parcours.</p>'}
  ${pc.findings.length ? `<div class="guide"><p><b>À vérifier après l’action :</b></p><ul>${pc.findings.map((f) => `<li><b>${esc(f.criterion)}</b> ${esc(resume(f.message))}</li>`).join('')}</ul></div>` : ''}
</article>`;
}).join('');

const constatsPourCritere = (c) => [...parCritere[c].constats.values()];
const constatsTries = criteresTries;
const constatsCommuns = constatsTries.flatMap((c) => constatsPourCritere(c))
  .filter((constat) => statsSources(constat.sources).parDestination.size > 1)
  .sort((a, b) => statsSources(b.sources).parDestination.size - statsSources(a.sources).parDestination.size
    || SEV_ORDER.indexOf(a.impact) - SEV_ORDER.indexOf(b.impact)
    || numSort(a.critere, b.critere));

const htmlCommuns = constatsCommuns.length
  ? `<ul class="liste communs">${constatsCommuns.map((constat) => {
    const stats = statsSources(constat.sources);
    const urls = [...stats.parDestination.keys()];
    const cibles = [...constat.cibles];
    return `<li><a href="#${esc(constat.id)}"><b>RGAA ${esc(constat.critere)}</b> — ${esc(constat.help)}</a> ${chip(constat.impact)} ${qualificationHtml(constat.rule)}<br><code>${esc(constat.rule)}</code> · ${stats.observations} occurrence(s) sur ${urls.length} destinations · ${cibles.length} élément(s) distinct(s)
      <details><summary>Éléments et destinations concernés</summary>
        ${cibles.length ? `<p>${cibles.map((cible) => `<code class="sel">${esc(cible)}</code>`).join(' ')}</p>` : ''}
        <ul>${urls.map((url) => `<li><code>${esc(short(url))}</code></li>`).join('')}</ul>
      </details>
    </li>`;
  }).join('')}</ul>`
  : '<p class="ok">Aucun constat automatique identique n’a été relevé sur plusieurs destinations.</p>';

const jauge = (c) => `<span class="jauge" title="confiance ${Math.round(c * 100)} %"><i style="width:${Math.round(c * 100)}%"></i></span> ${Math.round(c * 100)} %`;
const contexteHtml = ([url, parcours, etat, cible]) =>
  `<code class="url-revue">${esc(url)}</code>${parcours ? ` · parcours « ${esc(parcours)} »` : ''} · ${esc(etat || (parcours ? 'voir les étapes du parcours' : 'état initial'))}${cible ? `<br><code class="sel">${esc(cible)}</code>` : ''}`;
const signalementHtml = (g, ia) => {
  const contextes = [...g.contextes.values()];
  const message = ia ? g.exemple.message : [...g.messages.values()].sort((a, b) => b.count - a.count)[0].message;
  return `<article class="finding"><p>${ia ? `${jauge(g.confiance)} — ` : ''}${esc(resume(message))}</p>${
    contextes.length === 1 ? `<p>${contexteHtml(contextes[0])}</p>` :
      `<details><summary>${contextes.length} contextes à vérifier</summary><ul class="liste">${contextes.map((c) => `<li>${contexteHtml(c)}</li>`).join('')}</ul></details>`
  }</article>`;
};
const lignesRevue = (parCritere, ia = false) => parCritere.map(([c, groupes]) => {
  const tries = ia ? [...groupes].sort((a, b) => b.confiance - a.confiance) : groupes;
  const visibles = ia ? tries.slice(0, 4) : tries;
  const autres = tries.slice(visibles.length);
  return `<tr><td><b>${esc(c)}</b><br><small>${esc(theme(c))}</small></td><td>${esc(INTITULES[c] ?? '')}</td><td class="n">${groupes.length}</td><td>${visibles.map((g) => signalementHtml(g, ia)).join('')}${autres.length ? `<details><summary>${autres.length} autre(s) constat(s) distinct(s)</summary>${autres.map((g) => signalementHtml(g, ia)).join('')}</details>` : ''}</td></tr>`;
}).join('');
const tableauRevue = (groupes, ia) =>
  `<table><thead><tr><th>Critère</th><th>Intitulé</th><th>Constats distincts</th><th>Quoi vérifier et où</th></tr></thead><tbody>${lignesRevue(groupes, ia) || '<tr><td colspan="4">Aucun signalement</td></tr>'}</tbody></table>`;
const analysesIncompletes = [
  ...(d.errors ?? []),
  ...d.pages.filter((p) => p.interactions?.aborted).map((p) => ({
    url: p.url, parcours: p.parcours, error: `interactions interrompues : ${p.interactions.aborted}`
  }))
];
const criteresSansTest = Object.keys(INTITULES).filter((c) => !testes.includes(c)).sort(numSort);

const htmlAnnexe = destinationsUniques.map(({ url, sources }, index) => {
  const stats = statsDestination(sources);
  const sourcePages = sources.map((p) => `<code>${esc(short(p.url))}</code>`).join(' · ');
  const pageUrls = new Set(sources.map((p) => p.url));
  const issues = constatsTries.flatMap((c) => constatsPourCritere(c).filter((issue) => [...issue.sources.keys()].some((sourceUrl) => pageUrls.has(sourceUrl))));
  const uniqueIssues = [...new Map(issues.map((issue) => [issue.id, issue])).values()];
  // Une ligne par critère, règle et sévérité : l'intitulé et les éléments figurent dans la fiche liée.
  const parRegle = new Map();
  for (const issue of uniqueIssues) {
    const cle = JSON.stringify([issue.critere, issue.rule, issue.impact]);
    const ligne = parRegle.get(cle) ?? { issue, count: 0, cibles: new Set(), communs: 0, revele: false };
    ligne.count += Math.max(0, ...[...issue.sources.values()].filter((s) => s.destination === url).map((s) => s.count));
    for (const cible of issue.cibles) ligne.cibles.add(cible);
    if (new Set([...issue.sources.values()].map((s) => s.destination)).size > 1) ligne.communs += 1;
    if (issue.state) ligne.revele = true;
    parRegle.set(cle, ligne);
  }
  const lignes = [...parRegle.values()].map(({ issue, count, cibles, communs, revele }) => `<tr><td><b>${esc(issue.critere)}</b></td><td>${chip(issue.impact)}</td><td><code>${esc(issue.rule)}</code>${revele ? ' <span class="state">interaction</span>' : ''}</td><td class="n">${count}</td><td class="n">${cibles.size}</td><td>${communs ? `${communs} commun(s) à d’autres destinations · ` : ''}<a href="#${esc(issue.id)}">voir la fiche</a></td></tr>`).join('');
  return `<details class="annexe" id="destination-${index + 1}"><summary><code>${esc(short(url))}</code> — ${barre(stats.counts)} · ${stats.findings.length} signalement(s) distinct(s)</summary>
    ${sources.length > 1 ? `<p><b>URL d’origine :</b> ${sourcePages} (une destination commune, résultats dédupliqués)</p>` : ''}
    <p>${uniqueIssues.length} constat(s) de violation distinct(s), résumés par règle ; l’intitulé, les éléments et les captures figurent dans la fiche du critère.</p>
    ${lignes ? `<table><thead><tr><th>Critère</th><th>Sévérité</th><th>Règle</th><th>Occurrences</th><th>Éléments</th><th>Détail</th></tr></thead><tbody>${lignes}</tbody></table>` : '<p class="ok">Aucune violation sur cette destination.</p>'}
    <p>${stats.findings.length} signalement(s) « à vérifier » distinct(s) ; voir la rubrique « À vérifier manuellement ».</p>
  </details>`;
}).join('');

const texteSimple = (value) => String(value ?? '')
  .replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ')
  .trim();
const csvCell = (value) => {
  let text = texteSimple(value);
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
};
const constatsCsv = [...new Map(
  Object.values(parCritere).flatMap((e) => [...e.constats.values()]).map((constat) => [constat.id, constat])
).values()].sort((a, b) => numSort(a.critere, b.critere) || numSort(a.rule, b.rule) || numSort(a.id, b.id));
const contenuCsv = [
  ['ID', 'Critère RGAA', 'Intitulé du critère', 'Règle axe', 'Élément(s) (sélecteur)', 'Page(s) concernée(s)', 'Occurrences', 'Sévérité axe', 'Impact utilisateur estimé', 'Effet potentiel', 'Effort estimé', 'Recommandation'],
  ...constatsCsv.map((constat) => {
    const q = qualificationRegle(constat.rule);
    const pagesConcernees = [...statsSources(constat.sources).parDestination.keys()].sort(numSort);
    const recommandations = q.recommandation || GUIDE[constat.critere]?.[1] || constat.failureSummary || constat.help;
    return [
      constat.id,
      constat.critere,
      INTITULES[constat.critere] ?? 'Hors RGAA (bonne pratique)',
      constat.rule,
      [...constat.cibles].sort(numSort).join(' | '),
      pagesConcernees.join(' | '),
      statsSources(constat.sources).observations,
      SEV[constat.impact] ?? constat.impact,
      q.impact,
      q.effet,
      q.effort,
      recommandations
    ];
  })
].map((row) => row.map(csvCell).join(';')).join('\r\n');

const violationsParCritereGrille = new Map();
const signalementsParCritereGrille = new Map();
for (const p of d.pages) {
  const contexte = `${p.url}${p.parcours ? ` (parcours « ${p.parcours} »)` : ''}`;
  for (const v of p.violations) {
    for (const c of v.rgaaCriteria ?? []) {
      if (!INTITULES[c]) continue;
      const details = violationsParCritereGrille.get(c) ?? [];
      const cibles = [...new Set((v.nodes ?? []).map((node) => node.target).filter(Boolean))];
      details.push(`${contexte}${v.state ? ` — ${v.state}` : ''} — ${v.rule} (${SEV[v.impact] ?? v.impact}) : ${v.help}${cibles.length ? ` — cible(s) : ${cibles.join(' | ')}` : ''}`);
      violationsParCritereGrille.set(c, details);
    }
  }
  for (const f of p.findings ?? []) {
    if (!INTITULES[f.criterion]) continue;
    const details = signalementsParCritereGrille.get(f.criterion) ?? [];
    details.push(`${contexte}${f.state ? ` — ${f.state}` : ''} — ${f.source ?? 'signalement'}${f.target ? ` — cible : ${f.target}` : ''} : ${f.message}${typeof f.confidence === 'number' ? ` (confiance déclarée : ${Math.round(f.confidence * 100)} %)` : ''}`);
    signalementsParCritereGrille.set(f.criterion, details);
  }
}
const couvertureAuto = new Set(d.coverage.auto ?? []);
const couvertureRevue = new Set(d.coverage.review ?? []);
const perimetreGrille = d.pages.map((p) => `${p.url}${p.parcours ? ` (parcours « ${p.parcours} »)` : ''}`).join(' | ');
const analysesIncompletesGrille = analysesIncompletes.map((e) =>
  `${e.url}${e.parcours ? ` (parcours « ${e.parcours} »)` : ''} : ${e.error}`
).join(' | ');
const contenuGrilleCsv = [
  [
    'Date du rapport',
    'Critère RGAA',
    'Thématique',
    'Intitulé officiel',
    'Couverture de l’outil',
    'Synthèse des constats automatiques',
    'Périmètre analysé (URLs et parcours)',
    'Violations détectées (règle, sévérité, état, cibles)',
    'Signalements à vérifier (source, état, cible, message)',
    'Analyses incomplètes',
    'Verdict auditeur (C/NC/NA/NT) — à remplir',
    'Commentaires et preuves de l’auditeur — à remplir'
  ],
  ...Object.keys(INTITULES).sort(numSort).map((c) => {
    const violations = violationsParCritereGrille.get(c) ?? [];
    const signalements = signalementsParCritereGrille.get(c) ?? [];
    const estAutomatique = couvertureAuto.has(c);
    const estRevue = couvertureRevue.has(c);
    const couverture = estAutomatique && estRevue
      ? 'Automatique et à vérifier manuellement'
      : estAutomatique
        ? 'Automatique'
        : estRevue
          ? 'À vérifier manuellement'
          : 'Non couverte — audit manuel requis';
    const synthese = violations.length
      ? 'Violation détectée automatiquement — à interpréter dans son contexte'
      : signalements.length
        ? 'Signalement(s) à vérifier — pas une non-conformité établie'
        : estAutomatique
          ? 'Aucune violation détectée — ne signifie pas « conforme »'
          : estRevue
            ? 'Aucun signalement — contrôle manuel requis'
            : 'Aucun test automatique — contrôle manuel requis';
    return [
      date,
      c,
      theme(c),
      INTITULES[c],
      couverture,
      synthese,
      perimetreGrille,
      violations.join(' | '),
      signalements.join(' | '),
      analysesIncompletesGrille,
      '',
      ''
    ];
  })
].map((row) => row.map(csvCell).join(';')).join('\r\n');

const u = d.aiUsage;
let n = 0;
const sommaire = [];
const S = (t) => { n += 1; sommaire.push(`<a href="#s${n}">${n}. ${t}</a>`); return `<h2 id="s${n}"><span>${n}</span>${t}</h2>`; };

const corps = `
<div class="note"><b>Comment lire ce rapport.</b> La rubrique « À vérifier manuellement » est le point de départ de la revue. Les anomalies automatiques documentées sont à transmettre pour correction, sans refaire le même test pour établir le constat, sous réserve qu’il soit dans le périmètre de l’audit. Le score automatique n’est pas un taux de conformité RGAA. Les occurrences <span class="state">révélées par interaction</span> n’apparaissent qu’après une action. Les compteurs bruts additionnent les occurrences par URL demandée ; les constats distincts regroupent les répétitions.${nbCaptures ? ` La synthèse utilise ${nbCaptures} <b>captures d’écran</b> pour illustrer les éléments fautifs. Une même violation de contraste n’est illustrée qu’une fois par mesure et seuil identiques.` : ''}</div>

${S('À vérifier manuellement')}
<p>Confirmer ou écarter les signalements ci-dessous dans le contexte indiqué. Un signalement n’est pas une non-conformité établie.</p>
${analysesIncompletes.length ? `<h3>Analyses à reprendre</h3><ul class="liste">${analysesIncompletes.map((e) => `<li><code class="url-revue">${esc(e.url)}</code>${e.parcours ? ` · parcours « ${esc(e.parcours)} »` : ''} — ${esc(e.error)}</li>`).join('')}</ul>` : ''}
<h3>Heuristiques et règles axe non concluantes <small>(${groupesHeuristiques.length} constats distincts, ${heur.length} observations)</small></h3>
${tableauRevue(heurParCritere)}
${d.config.ai ? `<h3>Signalements IA <small>(${groupesIA.length} constats distincts parmi ${iaRetenus.length} observations retenues sur ${ia.length}, confiance ≥ ${Math.round(SEUIL_IA * 100)} %)</small></h3>
<p>Modèle : ${esc(u?.model ?? 'IA')}${u ? ` · ${u.calls} appel(s)${u.estimatedCostUsd != null ? `, coût ≈ ${u.estimatedCostUsd.toFixed(2)} $` : ''}` : ''}. La confiance est déclarée par le modèle, pas une probabilité validée. Les signalements non retenus restent dans le <a href="rgaa-report.json">rapport JSON</a> ; leur absence ici ne vaut pas validation.</p>
${tableauRevue(iaParCritere, true)}` : ''}
${d.siteFindings?.length ? `<h3>Inter-pages</h3><ul class="liste">${d.siteFindings.map((f) => `<li><b>${esc(f.criterion)}</b> — ${esc(resume(f.message))}${f.target ? ` <code class="sel">${esc(f.target)}</code>` : ''}</li>`).join('')}</ul>` : ''}
<h3>Contrôles à compléter même sans signalement</h3>
<p><a href="grille-audit-rgaa.csv">Télécharger la grille d’audit RGAA ${VERSION_RGAA_4_1} des 106 critères (CSV, verdict auditeur à compléter)</a>.</p>
<p>Pour un audit RGAA, vérifier l’applicabilité et les tests non exécutés : certains critères ne sont pas testés automatiquement, d’autres le sont seulement en partie. Rejouer aussi les états nécessaires qui n’ont pas été analysés. Un résultat automatique sans erreur ne dispense pas de ces contrôles.</p>
${criteresSansTest.length ? `<details><summary>${criteresSansTest.length} critères sans test automatique dans ce rapport</summary><ul class="liste">${criteresSansTest.map((c) => `<li><b>${esc(c)}</b> — ${esc(INTITULES[c])}</li>`).join('')}</ul></details>` : ''}

${S('Vue d’ensemble')}
<div class="grid2">
  <div>
    <h3>Occurrences par sévérité (URLs demandées)</h3>
    <div class="kpis">${SEV_ORDER.map((s) => kpi(sevCount[s], SEV[s] + 's', SEV_COLOR[s])).join('')}</div>
    <div class="kpis">${kpi(totalOcc, 'occurrences brutes')}${kpi(totalOccDestinations, 'occurrences après fusion des destinations')}${kpi(occRevelees, 'révélées par interaction ou parcours', '#7a4d00')}${kpi(critEchec.size, 'critères RGAA en échec')}${kpi(d.totals.findings, 'signalements bruts « à vérifier »')}</div>
  </div>
  <div>
    <h3>Occurrences par thématique RGAA (destinations dédoublonnées, parcours inclus)</h3>
    <div class="bars">${Object.entries(parTheme).sort((a, b) => b[1] - a[1]).map(([t, v]) => `<div class="row"><span class="lbl">${esc(t)}</span><span class="trk"><i style="width:${(100 * v) / maxTheme}%"></i></span><span class="val">${v}</span></div>`).join('')}</div>
  </div>
</div>
<div class="synthese-destinations">
<h3>Destinations et parcours les plus concernés</h3>
<div class="bars">${topPages.map(({ p, sources, counts, total }) => `<div class="row"><span class="lbl"><code>${esc(sources ? short(destination(p)) : label(p))}</code>${sources?.length > 1 ? ` <small>(${sources.length} URL demandées)</small>` : ''}</span><span class="trk">${SEV_ORDER.filter((s) => counts[s]).map((s) => `<i style="width:${(100 * counts[s]) / maxPage}%;background:${SEV_COLOR[s]}"></i>`).join('')}</span><span class="val">${total}</span></div>`).join('')}</div>
<p class="legende">${SEV_ORDER.map((s) => `<i style="background:${SEV_COLOR[s]}"></i>${SEV[s]}`).join(' ')}</p>
</div>

${S('Éléments communs à plusieurs destinations')}
<p>Constats automatiques identiques relevés sur plusieurs destinations, regroupés pour mettre en évidence les défauts transverses. Ce regroupement repose sur les éléments observés (règle, sélecteur et preuve) ; il ne garantit pas qu’ils proviennent du même composant de code. Les fiches détaillées restent dans les sections par critère. L’impact et l’effort sont des estimations indicatives, à confirmer lors de la correction.</p>
${htmlCommuns}

${S('Anomalies à corriger en priorité')}
<p>Critères présentant au moins une occurrence <b>critique</b> ou <b>sérieuse</b>, classés par gravité puis par nombre d’occurrences. Chaque fiche donne l’effet pour les utilisateurs, la correction attendue et des exemples localisés. La sévérité axe est mesurée par axe-core ; l’impact utilisateur et l’effort sont des estimations indicatives établies par règle, à confirmer selon le contexte.</p>
${prioritaires.map((c) => ficheCritere(c)).join('') || '<p class="ok">Aucune violation critique ou sérieuse.</p>'}

${S('Autres anomalies')}
<p>Occurrences de sévérité modérée ou mineure.</p>
${autres.map((c) => ficheCritere(c, true)).join('') || '<p class="ok">Aucune.</p>'}

${S('Résultats par destination')}
<p>${pages.length} URL demandées regroupées en ${destinationsUniques.length} destinations uniques. Les violations d’une même destination sont comptées une seule fois ; les signalements identiques sont dédoublonnés.</p>
<table class="pages"><thead><tr><th>Destination</th><th>Violations</th><th>Critères en échec</th><th>Signalements</th></tr></thead><tbody>${htmlPages}</tbody></table>

${parcours.length ? `${S('Parcours')}
<p>Un parcours rejoue des actions (recherche, soumission d’un formulaire…) puis analyse l’état obtenu ; seuls les défauts absents de l’état initial sont rapportés. Les vérifications d’état portent sur le contrôle de saisie (11.10), le focus (12.8), le titre de page (8.6) et les messages de statut (7.5).</p>
${htmlParcours}` : ''}

${S('Couverture des 106 critères RGAA')}
<p>Chaque critère porte un statut lié aux contrôles exécutés. <b>« Aucune erreur automatique détectée » ne signifie pas « conforme »</b> : les contrôles ne couvrent qu’une partie des tests RGAA.</p>
<p class="legende"><i class="t-echec"></i>Non-conformité établie : ${etatsCriteres.echec ?? 0} <i class="t-review"></i>À vérifier manuellement : ${etatsCriteres.review ?? 0} <i class="t-ok"></i>Aucune erreur automatique détectée : ${etatsCriteres['sans-echec'] ?? 0} <i class="t-hors"></i>Non couvert par ces contrôles : ${etatsCriteres['non-couvert'] ?? 0}</p>
<div class="mosaique">${mosaique}</div>

${S('Annexe — détail par destination')}
<p class="legende">Cliquer sur une destination pour afficher le détail (dans le PDF, tout est déplié).</p>
${htmlAnnexe}`;

const doc = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<title>Rapport d’accessibilité RGAA ${VERSION_RGAA_4_1} — ${esc(NOM)}</title>
<style>
:root{--bleu:#000091;--gris:#666;--fond:#f6f6f6}
*{box-sizing:border-box} body{font-family:Marianne,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin:0;color:#161616;line-height:1.5;background:#fff}
.bandeau{background:var(--bleu);color:#fff;padding:2.2rem 1.5rem 1.8rem} .bandeau .in{max-width:1100px;margin:0 auto;display:flex;flex-wrap:wrap;gap:2rem;align-items:center;justify-content:space-between}
.bandeau h1{margin:0 0 .4rem;font-size:1.9rem} .bandeau p{margin:.2rem 0;opacity:.92} .bandeau a{color:#fff}
.taux{background:#fff;color:${couleurTaux};border-radius:12px;padding:.8rem 1.4rem;text-align:center;min-width:12rem} .taux b{font-size:3rem;line-height:1;display:block} .taux span{font-size:.85rem;color:#333}
main{max-width:1100px;margin:0 auto;padding:0 1.5rem 3rem}
nav.sommaire{display:flex;flex-wrap:wrap;gap:.4rem .9rem;margin:1.2rem 0 0;font-size:.9rem} nav.sommaire a{color:var(--bleu);text-decoration:none;border-bottom:1px solid #ccd}
h2{display:flex;align-items:center;gap:.7rem;margin:2.6rem 0 1rem;font-size:1.45rem;color:var(--bleu);border-bottom:2px solid var(--bleu);padding-bottom:.3rem} h2 span{background:var(--bleu);color:#fff;border-radius:50%;width:2rem;height:2rem;display:inline-flex;align-items:center;justify-content:center;font-size:1rem;flex:none}
h3{font-size:1.05rem;margin:1.4rem 0 .5rem} h3 small{color:var(--gris);font-weight:normal}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:2rem} @media(max-width:800px){.grid2{grid-template-columns:1fr}}
.kpis{display:flex;flex-wrap:wrap;gap:.6rem;margin:.6rem 0} .kpi{flex:1 1 7rem;background:var(--fond);border-top:4px solid var(--bleu);border-radius:6px;padding:.6rem .8rem} .kpi strong{display:block;font-size:1.7rem;line-height:1.1;color:var(--bleu)} .kpi span{font-size:.82rem;color:#333}
.bars .row{display:grid;grid-template-columns:minmax(9rem,16rem) 1fr 3rem;align-items:center;gap:.6rem;margin:.3rem 0;font-size:.88rem} .bars .lbl{text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .bars .trk{background:#eee;border-radius:4px;height:1rem;overflow:hidden;display:flex} .bars .trk i{display:block;height:100%;background:var(--bleu)} .bars .val{font-weight:600}
.legende{font-size:.82rem;color:#444;margin:.4rem 0} .legende i{display:inline-block;width:.9rem;height:.9rem;border-radius:3px;vertical-align:-2px;margin:0 .3rem 0 .6rem}
.note{background:#f5f5fe;border-left:4px solid var(--bleu);padding:.7rem 1rem;margin:1.4rem 0;font-size:.92rem;border-radius:0 6px 6px 0}
.chip{display:inline-block;border-radius:1rem;padding:0 .55rem;font-size:.75rem;font-weight:700;color:#fff;vertical-align:middle;white-space:nowrap} .chip-critical{background:#ce0500} .chip-serious{background:#e4794a} .chip-moderate{background:#716043} .chip-minor{background:#929292}
.state{background:#fef3e0;color:#7a4d00;border-radius:4px;padding:0 .4rem;font-size:.8em;white-space:nowrap}
.mini{display:inline-block;background:#e8edff;color:var(--bleu);border-radius:4px;padding:0 .35rem;font-size:.8rem;font-weight:600}
code{background:#f0f0f0;border-radius:3px;padding:0 .25rem;font-size:.85em} code.sel{color:var(--bleu);display:block;margin:.3rem 0 .1rem;word-break:break-all} code.page{background:#eef;color:#333;font-size:.78em}
.url-revue{overflow-wrap:anywhere}
pre{white-space:pre-wrap;word-break:break-all;background:#f7f7f7;border:1px solid #e5e5e5;border-radius:4px;padding:.35rem .5rem;font-size:.74rem;margin:.15rem 0 .3rem}
.fiche{border:1px solid #ddd;border-left:6px solid #929292;border-radius:8px;padding:.8rem 1rem .6rem;margin:.9rem 0;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.05)} .fiche-critical{border-left-color:#ce0500} .fiche-serious{border-left-color:#e4794a} .fiche-moderate{border-left-color:#716043} .fiche-parcours{border-left-color:var(--bleu)}
.fiche header{display:flex;gap:.9rem;align-items:flex-start} .fiche .num{background:var(--bleu);color:#fff;font-weight:700;border-radius:6px;padding:.25rem .5rem;font-size:1rem;min-width:3.2rem;text-align:center;flex:none} .fiche h3{margin:0;font-size:1rem} .fiche .meta{margin:.15rem 0 0;font-size:.85rem;color:#444}
.guide{background:var(--fond);border-radius:6px;padding:.4rem .8rem;margin:.6rem 0;font-size:.9rem} .guide p{margin:.25rem 0} .guide ul{margin:.2rem 0;padding-left:1.2rem}
.ou{font-size:.85rem;margin:.4rem 0} .ou code{margin-right:.2rem}
.exemples{list-style:none;padding:0;margin:.4rem 0} .exemples li{border-top:1px dashed #ddd;padding:.45rem 0;font-size:.88rem} .ex-head{display:block} .exemples.sous{margin:.2rem 0 .2rem 1rem} .exemples.sous li{padding:.3rem 0} .fix{margin:.1rem 0 0;font-size:.82rem;color:#444}
details{margin:.3rem 0} summary{cursor:pointer;color:var(--bleu);font-size:.9rem} details.annexe{border:1px solid #e5e5e5;border-radius:6px;padding:.3rem .8rem;margin:.5rem 0} details.annexe>summary{font-size:.95rem;color:#161616;padding:.3rem 0}
.etapes{margin:.4rem 0 .6rem;padding-left:1.4rem;font-size:.9rem} .etapes li{margin:.1rem 0}
table{border-collapse:collapse;width:100%;font-size:.88rem;margin:.6rem 0} th,td{border-bottom:1px solid #ddd;padding:.45rem .5rem;vertical-align:top;text-align:left} th{background:var(--fond);font-weight:600} td.n{text-align:right;white-space:nowrap} td.bar{min-width:11rem} table p{margin:.2rem 0}
.stack{display:inline-flex;width:7rem;height:.8rem;background:#eee;border-radius:4px;overflow:hidden;vertical-align:middle;margin-right:.4rem} .stack i{display:block;height:100%} .vide{color:#18753c;font-size:.85rem}
.jauge{display:inline-block;width:3.2rem;height:.55rem;background:#eee;border-radius:3px;overflow:hidden;vertical-align:middle} .jauge i{display:block;height:100%;background:#6e445a}
.evaluation{display:inline-block;margin:.15rem .15rem 0 0;padding:.1rem .4rem;background:#f0f0f0;border-radius:4px;color:#333;font-size:.78em;font-weight:400}
.communs>li{padding:.45rem 0;border-bottom:1px solid #ddd}
.mosaique{display:grid;grid-template-columns:repeat(auto-fill,minmax(7.5rem,1fr));gap:.3rem;margin:.6rem 0} .tuile{display:flex;flex-direction:column;justify-content:center;align-items:center;gap:.05rem;min-height:3.6rem;border-radius:4px;padding:.3rem .2rem;font-size:.82rem;font-weight:600;color:#161616;text-align:center} .tuile small{font-size:.68rem;font-weight:400;opacity:.9}
.t-echec{background:#ffd6d6;color:#8b0000} .t-ok{background:#d9f3dd} .t-review{background:#fff2cc} .t-hors{background:#eee;color:#666}
.legende i.t-echec{background:#ffd6d6} .legende i.t-ok{background:#d9f3dd} .legende i.t-review{background:#fff2cc} .legende i.t-hors{background:#eee}
.liste{font-size:.88rem;padding-left:1.2rem} .liste li{margin:.25rem 0} .ok{color:#18753c}
.details-anomalie{overflow-x:auto} .details-anomalie td{overflow-wrap:anywhere}
.galerie{margin:.5rem 0} .galerie-titre{margin:.3rem 0;font-size:.9rem} .galerie-titre small{color:var(--gris)}
.captures{display:flex;flex-wrap:wrap;gap:.8rem;align-items:flex-start;margin:.3rem 0}
.capture{margin:0;max-width:100%;flex:0 1 auto} .capture img{display:block;max-width:100%;height:auto;border:1px solid #bbb;border-radius:3px}
.capture figcaption{font-size:.78rem;margin-top:.2rem;max-width:40rem;overflow-wrap:anywhere} .capture figcaption code.sel{margin:.15rem 0}
footer{color:var(--gris);font-size:.8rem;margin-top:2rem;text-align:center}
@media print{
  @page{size:A4 portrait;margin:11mm 10mm}
  body{font-size:9.4pt;line-height:1.35} .bandeau{padding:1rem 1rem} .bandeau .in{flex-wrap:nowrap;gap:1rem} .bandeau h1{font-size:1.4rem} .taux{min-width:10rem;padding:.5rem .8rem} .taux b{font-size:2rem}
  main{max-width:none;padding:0} nav.sommaire{display:none}
  h2{break-before:page;margin-top:0;font-size:1.2rem} h2:first-of-type{break-before:auto} .note{margin:.8rem 0}
  .grid2{grid-template-columns:1fr 1fr;gap:1rem} .kpi strong{font-size:1.3rem}
  .synthese-destinations h3{margin-top:.9rem} .synthese-destinations .row{margin:.15rem 0}
  .fiche{box-shadow:none} .fiche header,.exemples li,tr,.kpi,.capture{break-inside:avoid}
  .capture img{max-height:120mm;width:auto}
  details>summary{list-style:none} details>summary::-webkit-details-marker{display:none}
  table{font-size:8pt} th,td{padding:.25rem .35rem} thead{display:table-header-group}
  pre{font-size:7pt} a{color:inherit;text-decoration:none}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
</style></head><body>
<div class="bandeau"><div class="in">
  <div>
    <h1>Rapport d’accessibilité RGAA ${VERSION_RGAA_4_1} — ${esc(NOM)}</h1>
    <p>Analyse automatisée <b>rgaa-ci</b> · ${esc(date)}</p>
    <p>${pages.length} URL demandées · ${destinationsUniques.length} destinations analysées${pagesConnectees.length ? ` · ${pagesConnectees.length} URL de l’espace connecté` : ''}${parcours.length ? ` · ${parcours.length} parcours` : ''} · axe-core, vérifications RGAA, scénarios d’interaction${d.config.ai ? ', tier IA' : ''}${pagesConnectees.length ? ', session SSO' : ''}</p>
    <p><a href="${esc(origine)}">${esc(origine)}</a></p>
  </div>
  <div class="taux"><b>${testes.length ? `${taux} %` : '—'}</b><span>de critères sans violation automatique détectée<br>(${testes.length - critEchec.size} sur ${testes.length} couverts automatiquement)</span></div>
</div></div>
<main>
<nav class="sommaire">${sommaire.join('')}</nav>
${NOTE ? `<p class="note">${esc(NOTE)}</p>` : ''}
${corps}
<footer>Généré par <code>scripts/rapport-plateforme.mjs</code> (rgaa-ci) à partir de <code>${esc(dossier)}/rgaa-report.json</code>.</footer>
</main></body></html>`;

const sortieHtml = join(dossier, 'rapport-complet.html');
writeFileSync(sortieHtml, doc, 'utf8');
console.log(`HTML : ${sortieHtml}`);
const sortieCsv = join(dossier, 'plan-actions.csv');
writeFileSync(sortieCsv, `\uFEFF${contenuCsv}\r\n`, 'utf8');
console.log(`CSV  : ${sortieCsv}`);
const sortieGrille = join(dossier, 'grille-audit-rgaa.csv');
writeFileSync(sortieGrille, `\uFEFF${contenuGrilleCsv}\r\n`, 'utf8');
console.log(`Grille RGAA : ${sortieGrille}`);
if (!SANS_PDF) {
  const sortiePdf = join(dossier, 'rapport-complet.pdf');
  // Version imprimable : toutes les sections repliables sont dépliées
  const tmp = join(dossier, '.rapport-complet-print.html');
  writeFileSync(tmp, doc.replaceAll('<details', '<details open'), 'utf8');
  try {
    execFileSync('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${resolve(sortiePdf)}`, `file://${resolve(tmp)}`], { stdio: 'ignore' });
    console.log(`PDF  : ${sortiePdf}`);
  } catch { console.warn('PDF non généré (google-chrome indisponible)'); } finally { rmSync(tmp, { force: true }); }
}
