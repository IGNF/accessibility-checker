import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/rapport-plateforme.mjs', import.meta.url));
const intitule = 'Les niveaux de titre doivent s’incrémenter d’un seul niveau à la fois';
const noeud = (target) => ({ target, html: `<h3 id="${target.slice(1)}">Titre</h3>`, failureSummary: 'Hiérarchie entre les titres invalide' });
const violation = (nodes, options = {}) => ({
  rule: 'heading-order', impact: 'moderate', help: intitule,
  rgaaCriteria: ['9.1'], nodeCount: nodes.length, nodes, ...options
});
const page = (chemin, violations, resolvedUrl) => ({
  url: `https://exemple.fr/${chemin}`, resolvedUrl, violations, findings: []
});
const generer = (t, pages, coverage = { auto: ['9.1'], review: [] }, options = {}) => {
  const dossier = mkdtempSync(join(tmpdir(), 'rgaa-synthese-'));
  t.after(() => rmSync(dossier, { recursive: true, force: true }));
  const rapport = {
    date: '2026-12-07T12:00:00Z', pages, config: {},
    coverage,
    totals: {
      violationsBySeverity: { critical: 0, serious: 0, moderate: 0, minor: 0 },
      findings: 0
    },
    ...options
  };
  for (const p of pages) {
    for (const v of p.violations) rapport.totals.violationsBySeverity[v.impact] += v.nodeCount;
  }
  const source = JSON.stringify(rapport);
  const cheminJson = join(dossier, 'rgaa-report.json');
  writeFileSync(cheminJson, source);
  execFileSync(process.execPath, [script, dossier, '--sans-pdf']);
  assert.equal(readFileSync(cheminJson, 'utf8'), source);
  const html = readFileSync(join(dossier, 'rapport-complet.html'), 'utf8');
  const csv = readFileSync(join(dossier, 'plan-actions.csv'), 'utf8');
  const grille = readFileSync(join(dossier, 'grille-audit-rgaa.csv'), 'utf8');
  const grilleHtml = readFileSync(join(dossier, 'grille-audit-rgaa.html'), 'utf8');
  const section = html.slice(html.indexOf('>Autres anomalies</h2>'), html.indexOf('>Résultats par destination</h2>'));
  assert.ok(section);
  return { html, section, csv, grille, grilleHtml };
};

test('regroupe les intitulés compacts sans perdre les cibles ni compter deux fois une destination', (t) => {
  const violations = [
    violation([noeud('#premier'), noeud('#second')]),
    violation([noeud('#modale')], { state: 'après ouverture de la modale' })
  ];
  const { html, section } = generer(t, [
    page('a', violations),
    page('ancienne-a', violations, 'https://exemple.fr/a'),
    page('b', [violation([noeud('#autre')])])
  ]);
  assert.equal(section.split(intitule).length - 1, 1);
  assert.match(section, /pastille">4 occurrences<\/span><span class="pastille">2 pages</);
  assert.match(section, /pastille">7 occurrences</);
  for (const cible of ['#premier', '#second', '#modale', '#autre']) assert.ok(section.includes(cible));
  assert.ok(section.includes('après ouverture de la modale'));
  for (const chemin of ['/a', '/ancienne-a', '/b']) assert.ok(section.includes(`<code>${chemin}</code>`));
  const ids = [...section.matchAll(/id="(constat-[^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, 4);
  assert.equal(new Set(ids).size, ids.length);
  for (const lien of html.matchAll(/href="#(constat-[^"]+)"/g)) assert.ok(ids.includes(lien[1]));
});

test('ne fusionne pas des règles ou sévérités différentes de même intitulé', (t) => {
  const { section } = generer(t, [
    page('a', [
      violation([noeud('#premier')]),
      violation([noeud('#second')], { rule: 'autre-regle' }),
      violation([noeud('#troisieme')], { impact: 'minor' })
    ])
  ]);
  assert.equal(section.split(intitule).length - 1, 3);
  assert.equal(section.split('pastille">1 occurrence</span><span class="pastille">1 page<').length - 1, 3);
});

test('conserve les défauts différents relevés sur deux URL de même destination', (t) => {
  const { section } = generer(t, [
    page('a', [violation([noeud('#commun'), noeud('#premier')])]),
    page('ancienne-a', [violation([noeud('#commun'), noeud('#second')])], 'https://exemple.fr/a')
  ]);
  assert.equal(section.split(intitule).length - 1, 1);
  assert.match(section, /pastille">3 occurrences<\/span><span class="pastille">1 page</);
});

test('regroupe les débordements de mesures différentes et les balises obsolètes en conservant leur détail', (t) => {
  const debordement = 'Défilement horizontal à 320 px';
  const obsolete = 'Balises ou attributs de présentation obsolètes détectés';
  const { section } = generer(t, [
    page('a', [
      violation([noeud('#large-a')], {
        rule: 'rgaa-reflow-320',
        help: `${debordement} (largeur de contenu 344px pour un viewport de 305px)`
      }),
      violation([noeud('#style-a')], { rule: 'rgaa-presentation-markup', help: obsolete })
    ]),
    page('b', [
      violation([noeud('#large-b'), noeud('#large-c')], {
        rule: 'rgaa-reflow-320',
        help: `${debordement} (largeur de contenu 433px pour un viewport de 320px)`
      }),
      violation([noeud('#style-b')], { rule: 'rgaa-presentation-markup', help: obsolete })
    ])
  ]);
  assert.equal(section.split(debordement).length - 1, 1);
  assert.equal(section.split(obsolete).length - 1, 1);
  assert.match(section, /pastille">3 occurrences<\/span><span class="pastille">2 pages</);
  assert.match(section, /pastille">2 occurrences<\/span><span class="pastille">2 pages</);
  for (const mesure of ['344px pour un viewport de 305px', '433px pour un viewport de 320px']) {
    assert.ok(section.includes(mesure));
  }
  for (const cible of ['#large-a', '#large-b', '#large-c', '#style-a', '#style-b']) {
    assert.ok(section.includes(cible));
  }
  assert.match(section, /<th>Mesure du débordement<\/th>/);
});

test('fiche prioritaire : un intitulé par règle, chaque élément conservé', (t) => {
  const aideDefilement = 'Vérifier que les régions défilantes sont accessibles au clavier';
  const region = (target) => ({ target, html: `<div id="${target.slice(1)}"></div>`, failureSummary: 'L’élément devrait être focalisable' });
  const { html } = generer(t, [
    page('a', [violation([region('#r1'), region('#r2')], { rule: 'scrollable-region-focusable', impact: 'serious', help: aideDefilement, rgaaCriteria: ['7.3'] })]),
    page('b', [violation([region('#r3')], { rule: 'scrollable-region-focusable', impact: 'serious', help: aideDefilement, rgaaCriteria: ['7.3'] })])
  ]);
  const section = html.slice(html.indexOf('>Anomalies à corriger en priorité</h2>'), html.indexOf('>Autres anomalies</h2>'));
  assert.equal(section.split(aideDefilement).length - 1, 1);
  assert.equal(section.split('L’élément devrait être focalisable').length - 1, 1);
  for (const cible of ['#r1', '#r2', '#r3']) assert.ok(section.includes(cible));
  const annexe = html.slice(html.indexOf('>Annexe — détail par destination</h2>'));
  assert.ok(!annexe.includes(aideDefilement));
});

test('regroupe les constats transverses et exporte un plan d’actions CSV distinct', (t) => {
  const { html, csv } = generer(t, [
    page('a', [violation([noeud('#commun')])]),
    page('b', [violation([noeud('#commun')])])
  ]);
  const section = html.slice(html.indexOf('>Éléments communs à plusieurs destinations</h2>'), html.indexOf('>Anomalies à corriger en priorité</h2>'));
  assert.match(section, /pastille">2 occurrences<\/span><span class="pastille">2 pages</);
  assert.match(section, /href="#constat-9-1-1"/);
  assert.match(csv, /"Critère RGAA";"Intitulé du critère";"Règle axe"/);
  assert.match(csv, /"https:\/\/exemple\.fr\/a \| https:\/\/exemple\.fr\/b"/);
  assert.match(csv, /"Impact utilisateur estimé";"Effet potentiel";"Effort estimé";"Recommandation"/);
});

test('la couverture distingue échec, absence de détection, revue manuelle et critère non couvert', (t) => {
  const { html } = generer(t, [
    page('a', [violation([noeud('#titre')])])
  ], { auto: ['9.1', '9.2'], review: ['9.3'] });
  assert.match(html, /Non-conformité établie/);
  assert.match(html, /Aucune erreur automatique détectée/);
  assert.match(html, /À vérifier manuellement/);
  assert.match(html, /Non couvert par ces contrôles/);
  assert.match(html, /ne signifie pas « conforme »/);

  const horsCouverture = generer(t, [
    page('a', [violation([noeud('#titre')])])
  ], { auto: ['9.2'], review: [] });
  assert.match(horsCouverture.html, /aria-label="9\.1[^"]+: Non-conformité établie"/);
});

test('les anomalies à corriger précèdent la revue, qui associe chaque cible à sa destination et sépare les analyses à reprendre', (t) => {
  const signalement = (target) => ({
    criterion: '3.2', source: 'axe', message: 'Contraste à confirmer', target, state: 'après ouverture du panneau'
  });
  const { html } = generer(t, [
    { ...page('a', [violation([noeud('#titre-a-corriger')])]), findings: [signalement('#premiere-cible')] },
    { ...page('b', []), findings: [signalement('#deuxieme-cible')], interactions: { aborted: 'navigation imprévue' } }
  ], undefined, { errors: [{ url: 'https://exemple.fr/espace', parcours: 'Connexion', error: 'parcours interrompu' }] });
  const rubriques = [...html.matchAll(/<h2 id="([^"]+)"><span>\d+<\/span>([^<]+)<\/h2>/g)];
  const titres = rubriques.map(([, , titre]) => titre);
  const iRevue = titres.indexOf('À vérifier manuellement');
  assert.equal(titres[0], 'Vue d’ensemble');
  assert.ok(iRevue > titres.indexOf('Anomalies à corriger en priorité'));
  assert.ok(iRevue > titres.indexOf('Autres anomalies'));
  const sommaire = html.match(/<nav class="sommaire">(.*?)<\/nav>/)[1];
  const liens = [...sommaire.matchAll(/<a href="#([^"]+)">/g)].map(([, id]) => id);
  assert.equal(liens[liens.indexOf(rubriques[iRevue][1]) + 1], 'parcours-verification');
  const review = html.slice(rubriques[iRevue].index, rubriques[iRevue + 1].index);
  assert.match(review, /Où vérifier — 2 contextes/);
  assert.match(review, /<code class="url-revue">\/a<\/code> <span class="state">après ouverture du panneau<\/span> → <code class="cible"[^>]*>#premiere-cible/);
  assert.match(review, /<code class="url-revue">\/b<\/code> <span class="state">après ouverture du panneau<\/span> → <code class="cible"[^>]*>#deuxieme-cible/);
  assert.match(review, /parcours « Connexion » — parcours interrompu/);
  assert.match(review, /interactions interrompues : navigation imprévue/);
  assert.match(review, /Contrôles à compléter même sans signalement/);
  assert.doesNotMatch(review, /#titre-a-corriger/);
  assert.match(html, /de critères sans violation automatique détectée/);
});

test('la revue montre une seule fois la capture partagée par deux pages, avec l’élément à examiner', (t) => {
  const capture = { file: 'captures/001-revue-32.png', width: 200, height: 40 };
  const signalement = { criterion: '3.2', source: 'axe', message: 'Contraste à confirmer', target: '#bandeau h1 ; #bandeau p', capture };
  const { html } = generer(t, [{ ...page('a', []), findings: [signalement] }, { ...page('b', []), findings: [signalement] }]);
  const figures = html.match(/<figure class="capture"><img src="captures\/001-revue-32\.png"[^]*?<\/figure>/g) ?? [];
  assert.equal(figures.length, 1);
  assert.match(figures[0], /<code class="page">\/a<\/code> <code class="page">\/b<\/code>/);
  assert.match(figures[0], /<code class="cible"[^>]*>#bandeau h1<\/code> <small>\+1 élément/);
});

test('la revue IA conserve les messages distincts pour une même cible', (t) => {
  const { html } = generer(t, [{
    ...page('a', []),
    findings: ['Titre générique', 'Titre portant un nom de produit erroné'].map((message) => ({
      source: 'ia', criterion: '8.6', target: 'title', confidence: 0.9, message
    }))
  }], undefined, { config: { ai: true } });
  assert.match(html, /2 constats distincts parmi 2 observations retenues/);
  assert.match(html, /Titre générique/);
  assert.match(html, /Titre portant un nom de produit erroné/);
});

test('exporte une grille de 106 critères sans préremplir le verdict de l’auditeur', (t) => {
  const signalement = {
    criterion: '9.3',
    source: 'heuristique',
    target: '#liste',
    state: 'après ouverture du menu',
    message: 'Vérifier la structure de la liste'
  };
  const { grille, grilleHtml, html } = generer(t, [
    page('a', [violation([noeud('#titre')])]),
    { ...page('b', []), parcours: 'Ouverture du menu', interactions: { aborted: 'navigation imprévue' }, findings: [signalement] }
  ], { auto: ['9.1', '9.2'], review: ['9.3'] }, {
    rgaaVersion: '4.1',
    errors: [{ url: 'https://exemple.fr/inaccessible', error: 'timeout' }]
  });
  const lignes = grille.replace(/^\uFEFF/, '').trimEnd().split('\r\n');
  assert.match(lignes[0], /^"Critère RGAA";"Thématique";"Intitulé officiel";"Résultat de l’outil";"Applicabilité \(indice de l’outil\)";"Comment vérifier manuellement";/);
  assert.match(lignes[0], /;"Verdict auditeur \(C\/NC\/NA\/NT\) — à remplir";"Commentaires et preuves de l’auditeur — à remplir"$/);
  const referentiel = JSON.parse(readFileSync(new URL('../src/rgaa-intitules.json', import.meta.url), 'utf8'));
  const criteres = lignes.slice(1).map((ligne) => ligne.match(/^"([^"]+)";/)?.[1]);
  assert.equal(lignes.length, 107);
  assert.deepEqual(criteres, Object.keys(referentiel).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })));

  const ligne = (critere) => lignes.find((l) => l.startsWith(`"${critere}";`));
  assert.match(ligne('9.1'), /"Violation détectée \(1 règle\(s\) en violation\) — couverture automatique partielle"/);
  assert.match(ligne('9.1'), /heading-order.*#titre/);
  assert.match(ligne('9.2'), /"Testé en partie, rien détecté — couverture automatique partielle"/);
  assert.match(ligne('9.3'), /"Signalement\(s\) à trancher \(1 signalement\(s\)\) — couverture signalements à vérifier"/);
  assert.match(ligne('9.3'), /après ouverture du menu.*#liste.*Vérifier la structure de la liste/);
  assert.match(ligne('1.1'), /"Non testé par l’outil — couverture aucune"/);
  assert.match(ligne('1.1'), /"https:\/\/accessibilite\.numerique\.gouv\.fr\/methode\/criteres-et-tests\/#1\.1";"";""$/);
  assert.match(ligne('9.1'), /Échantillon incomplet : 2 analyse\(s\) à reprendre/);
  assert.ok(lignes.slice(1).every((l) => l.endsWith(';"";""')));
  assert.ok(lignes.slice(1).every((l) => !l.includes('2026')), 'date et périmètre ne sont plus répétés à chaque ligne');
  assert.match(html, /href="grille-audit-rgaa\.csv">Télécharger la grille d’audit RGAA 4\.1 /);
  assert.match(html, /href="grille-audit-rgaa\.html">Ouvrir la grille d’audit interactive/);

  assert.equal(grilleHtml.match(/<tr id="critere-/g).length, 106);
  assert.match(grilleHtml, /https:\/\/exemple\.fr\/inaccessible : timeout/);
  assert.match(grilleHtml, /https:\/\/exemple\.fr\/b \(parcours « Ouverture du menu »\) : interactions interrompues/);
  assert.match(grilleHtml, /<label class="sr" for="verdict-9\.1">Verdict du critère 9\.1<\/label><select id="verdict-9\.1"/);
  assert.doesNotMatch(grilleHtml, /<\/script>[\s\S]*<\/script>[\s\S]*<\/script>/);
});

test('répartit les critères sans doublon et relie chaque parcours de la synthèse à la grille', (t) => {
  const { grille, grilleHtml, html } = generer(t, [page('a', [])]);
  const criteresCsv = [...grille.matchAll(/^"(\d+\.\d+)";/gm)].map(([, id]) => id);
  const lignes = [...grilleHtml.matchAll(/<tr id="critere-([^"]+)"[^>]+data-parcours="([^"]+)">/g)];
  assert.deepEqual(lignes.map(([, id]) => id), criteresCsv);

  const parcours = new Map(lignes.map(([, id, moyens]) => [id, moyens.split(' ')]));
  assert.deepEqual(parcours.get('7.3'), ['clavier', 'pointeur']);
  assert.deepEqual(parcours.get('13.10'), ['pointeur', 'mobile']);
  assert.ok(parcours.get('1.2').includes('lecteur'));
  assert.deepEqual(parcours.get('3.2'), ['mesure']);

  const compte = new Map();
  for (const moyens of parcours.values()) {
    for (const moyen of new Set(moyens)) compte.set(moyen, (compte.get(moyen) ?? 0) + 1);
  }
  const boutons = [...grilleHtml.matchAll(/<button[^>]+data-parcours="([^"]+)"[^>]*>([^<]+) \((\d+)\)<\/button>/g)]
    .map(([, id, libelle, n]) => [id, libelle, Number(n)]);
  assert.deepEqual(new Map(boutons.map(([id, , n]) => [id, n])), compte);
  assert.match(grilleHtml, /Afficher la grille complète \(106 critères\)/);

  assert.match(html, /<nav class="sommaire">[^]*?<a href="#parcours-verification">Parcours de vérification<\/a>[^]*?<\/nav>/);
  assert.match(html, /<h3 id="parcours-verification">Parcours de vérification<\/h3>/);
  const liens = [...html.matchAll(/<a href="grille-audit-rgaa\.html#parcours=([^"]+)">([^<]+) \((\d+) critères\)<\/a>/g)]
    .map(([, id, libelle, n]) => [id, libelle, Number(n)]);
  assert.deepEqual(liens, boutons);
});

test('signale dans la grille les critères probablement non applicables d’après l’inventaire des pages', (t) => {
  const inventaire = { images: 3, captchas: 0, cadres: 0, mediasTemporels: 0, mediasNonTemporels: 0, tableauxDonnees: 1, tableauxMiseEnForme: 0, liens: 10, champs: 2, documents: 0 };
  const { grille, grilleHtml } = generer(t, [
    { ...page('a', []), pageFeatures: { navPaths: [], inventaire } },
    { ...page('b', []), pageFeatures: { navPaths: [], inventaire: { ...inventaire, cadres: 1, images: 0 } } }
  ], { auto: [], review: [] });
  const ligne = (critere) => grille.split('\r\n').find((l) => l.startsWith(`"${critere}";`));
  assert.match(ligne('2.1'), /"Applicable : 1 cadre \(iframe, frame\) sur 1 page\(s\) sur 2"/);
  assert.match(ligne('1.1'), /"Applicable : 3 images sur 1 page\(s\) sur 2"/);
  assert.match(ligne('4.3'), /"NA probable : aucun média temporel .* relevé au chargement des 2 page\(s\)/);
  assert.match(ligne('5.8'), /NA probable/);
  assert.match(ligne('9.1'), /;"";"Afficher le plan des titres/);
  assert.match(grilleHtml, /data-critere="4\.3" data-thematique="Multimédia" data-statut="nonCouvert" data-na="oui"/);
});

test('ne génère pas une grille 4.1 à partir d’un rapport RGAA 5', (t) => {
  const dossier = mkdtempSync(join(tmpdir(), 'rgaa-synthese-'));
  t.after(() => rmSync(dossier, { recursive: true, force: true }));
  writeFileSync(join(dossier, 'rgaa-report.json'), JSON.stringify({
    rgaaVersion: '5.0-beta', pages: [page('a', [])]
  }));
  const { status, stderr } = spawnSync(process.execPath, [script, dossier, '--sans-pdf'], { encoding: 'utf8' });

  assert.equal(status, 2, stderr);
  assert.match(stderr, /référentiel incompatible.*5\.0-beta.*RGAA 4\.1/);
  assert.deepEqual(readdirSync(dossier), ['rgaa-report.json']);
});

test('protège les cellules CSV contre l’interprétation comme formule de tableur', (t) => {
  const cible = '=HYPERLINK("https://exemple.fr","ouvrir")';
  const { csv } = generer(t, [page('a', [violation([noeud(cible)])])]);
  assert.ok(csv.includes(`"'${cible.replaceAll('"', '""')}"`));
});
