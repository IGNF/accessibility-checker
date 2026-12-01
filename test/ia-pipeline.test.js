/**
 * Test unitaire du pipeline IA (src/ai-checker.js) avec API Anthropic simulée :
 * vérifie le formatage des signalements, le filtrage des critères hors
 * périmètre, le bornage de la confiance, la robustesse aux réponses invalides
 * et le cumul de la consommation de tokens. Aucun appel réseau, aucune clé requise.
 */
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { runAiChecks } from '../src/ai-checker.js';
import { buildHtmlReport } from '../src/report.js';
import { AI_CRITERIA } from '../src/rgaa-mapping.js';

const fetchOriginal = globalThis.fetch;
const cleOriginale = process.env.ANTHROPIC_API_KEY;
const silencieux = { error: () => {} };
const conf = { ai: { model: null } };

beforeEach(() => { process.env.ANTHROPIC_API_KEY = 'cle-de-test'; });
afterEach(() => {
  globalThis.fetch = fetchOriginal;
  if (cleOriginale === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = cleOriginale;
});

function reponseApi(texte) {
  return {
    ok: true,
    json: async () => ({
      content: [{ type: 'text', text: texte }],
      usage: { input_tokens: 100, output_tokens: 20 }
    })
  };
}

// Extraits sans images : un seul appel API (texte) par page
function pageDeTest() {
  return {
    url: 'http://exemple.local/page.html',
    findings: [],
    aiExtracts: {
      lang: 'fr', titre: 'Titre', h1: 'H1', headings: [], liens: [], boutons: [],
      champs: [], texte: 'contenu', imagesDecoratives: [], imagesInformatives: []
    }
  };
}

test('signalements IA : mapping, filtrage des critères hors périmètre et bornage de la confiance', async () => {
  globalThis.fetch = async () => reponseApi('```json\n' + JSON.stringify({
    signalements: [
      { critere: '6.1', cible: 'Cliquez ici', probleme: 'Lien non explicite', confiance: 0.8 },
      { critere: '3.2', cible: 'texte gris', probleme: 'hors périmètre IA, doit être filtré', confiance: 0.9 },
      { critere: '11.9', cible: 'Bouton « 1 »', probleme: 'Intitulé non pertinent', confiance: 1.4 }
    ]
  }) + '\n```');

  const page = pageDeTest();
  const usage = await runAiChecks([page], conf, silencieux);

  assert.equal(page.findings.length, 2, JSON.stringify(page.findings));
  const [lien, bouton] = page.findings;
  assert.deepEqual(
    { criterion: lien.criterion, theme: lien.theme, source: lien.source, confidence: lien.confidence },
    { criterion: '6.1', theme: 'Liens', source: 'ia', confidence: 0.8 }
  );
  assert.equal(bouton.criterion, '11.9');
  assert.equal(bouton.confidence, 1, 'confiance > 1 doit être bornée à 1');
  assert.equal(page.aiExtracts, undefined, 'les extraits de transport doivent être supprimés');
  assert.deepEqual(
    { calls: usage.calls, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens },
    { calls: 1, inputTokens: 100, outputTokens: 20 }
  );
});

test('réponse IA non analysable : aucun signalement, pas d\'exception', async () => {
  globalThis.fetch = async () => reponseApi('Je ne peux pas répondre en JSON, désolé.');
  const page = pageDeTest();
  await runAiChecks([page], conf, silencieux);
  assert.deepEqual(page.findings, []);
});

test('prompt IA : ne délègue pas à l’IA le critère 9.2 déjà vérifié automatiquement', async () => {
  let requete;
  globalThis.fetch = async (_url, options) => {
    requete = JSON.parse(options.body);
    return reponseApi('{"signalements":[]}');
  };
  await runAiChecks([pageDeTest()], conf, silencieux);
  assert.ok(!AI_CRITERIA.includes('9.2'));
  assert.match(requete.system, /9\.1/);
  assert.doesNotMatch(requete.system, /9\.2/);
  assert.match(requete.system, /titres vides ni leur ordre/);
});

test('erreur API : la page est ignorée sans interrompre l\'audit', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => 'boom' });
  const erreurs = [];
  const page = pageDeTest();
  const usage = await runAiChecks([page], conf, { error: (m) => erreurs.push(m) });
  assert.deepEqual(page.findings, []);
  assert.equal(usage.calls, 0);
  assert.equal(erreurs.length, 1);
  assert.match(erreurs[0], /500/);
});

test('rapport : regroupe les signalements IA communs à plusieurs pages et conserve leurs détails', () => {
  const finding = (message, confidence) => ({
    criterion: '1.3', theme: 'Images', source: 'ia', confidence,
    target: 'Logo de la plateforme', message
  });
  const pages = [
    {
      url: 'https://exemple.fr/a', violations: [], passesCount: 0, incompleteCount: 0,
      findings: [finding('Alternative trop vague.', 0.7), {
        criterion: '11.9', theme: 'Formulaires', source: 'ia', confidence: 0.8,
        target: 'Bouton sans action claire', message: 'Action à vérifier.'
      }]
    },
    {
      url: 'https://exemple.fr/b', violations: [], passesCount: 0, incompleteCount: 0,
      findings: [finding('Le nom ne décrit pas l’image.', 0.85)]
    }
  ];
  const summary = {
    date: '2026-01-01T00:00:00Z', referential: 'RGAA',
    config: { ai: true, failOn: 'any', maxViolations: 0 },
    totals: { pages: 2, violationsBySeverity: { critical: 0, serious: 0, moderate: 0, minor: 0 }, violationsAboveThreshold: 0 },
    errors: [], pages
  };

  const html = buildHtmlReport(summary);

  assert.equal((html.match(/<code>Logo de la plateforme<\/code>/g) ?? []).length, 1);
  assert.match(html, /Signalement regroupé sur 2 pages/);
  assert.match(html, /Détails par page \(2\)/);
  assert.match(html, /href="#page-https%3A%2F%2Fexemple\.fr%2Fa"/);
  assert.match(html, /Alternative trop vague\./);
  assert.match(html, /Le nom ne décrit pas l’image\./);
  assert.match(html, /Bouton sans action claire/);
  assert.equal(pages[0].findings.length, 2, 'le résumé JSON source reste inchangé');
});

test('clé API absente : erreur explicite', async () => {
  delete process.env.ANTHROPIC_API_KEY;
  await assert.rejects(() => runAiChecks([pageDeTest()], conf, silencieux), /ANTHROPIC_API_KEY/);
});

test('rapport : niveaux de confiance IA, limites et valeurs absentes', () => {
  const finding = (confidence, source = 'ia') => ({
    criterion: '6.1', theme: 'Liens', source, confidence, target: 'a', message: 'À vérifier'
  });
  const summary = {
    date: '2026-01-01T00:00:00Z', referential: 'RGAA',
    config: { ai: true, failOn: 'any', maxViolations: 0 },
    totals: { pages: 1, violationsBySeverity: { critical: 0, serious: 0, moderate: 0, minor: 0 }, violationsAboveThreshold: 0 },
    errors: [],
    pages: [{
      url: 'https://exemple.fr/', violations: [], passesCount: 0, incompleteCount: 0,
      findings: [finding(0.499), finding(0.5), finding(0.799), finding(0.8), finding(), finding(-1), finding(0.8, 'heuristique')]
    }]
  };
  const html = buildHtmlReport(summary);
  assert.match(html, /confidence-faible">Confiance faible : 49,9 %/);
  assert.match(html, /confidence-moyenne">Confiance moyenne : 50 %/);
  assert.match(html, /confidence-moyenne">Confiance moyenne : 79,9 %/);
  assert.match(html, /confidence-elevee">Confiance élevée : 80 %/);
  assert.equal((html.match(/confidence-inconnue">Confiance non renseignée/g) ?? []).length, 2);
  assert.match(html, /source-heuristique">Heuristique<\/span> \(80 %\)/);
  assert.match(html, /tous ces signalements restent à vérifier/);
});
