import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coveredCriteria } from '../src/rgaa-mapping.js';
import { classeResultatDeterministe, couvertureGlobale, CRITERES_BLOQUANTS, evaluerRevueHumaine, niveauChargeRevue } from '../scripts/synthese-plateformes.mjs';

test('couverture globale : critères distincts, y compris les signalements hors IA', () => {
  const coverage = coveredCriteria({ ai: true });
  assert.deepEqual(couvertureGlobale({ coverage }, []), { auto: 29, aVerifier: 26, signales: 0 });
});

test('revue humaine : compte chaque critère supplémentaire signalé une seule fois', () => {
  const signalements = ['6.1', '6.1', '9.1', '13.9'].map((criterion) => ({ criterion }));
  assert.deepEqual(
    couvertureGlobale({ coverage: { auto: ['1.1', '1.1', '9.1'], review: ['9.1', '6.1', '6.1', '1.2'] } }, signalements),
    { auto: 2, aVerifier: 2, signales: 1 }
  );
});

test('résultat déterministe : vert uniquement au-dessus de 70 % sans violation', () => {
  assert.equal(classeResultatDeterministe(69), 'deterministe-a-corriger');
  assert.equal(classeResultatDeterministe(70), 'deterministe-a-corriger');
  assert.equal(classeResultatDeterministe(70.1), 'deterministe-ok');
  assert.equal(classeResultatDeterministe(100), 'deterministe-ok');
});

test('charge de revue : teinte plus soutenue à mesure que le nombre de critères signalés augmente', () => {
  assert.equal(niveauChargeRevue(0, 26), 'aucune');
  assert.equal(niveauChargeRevue(1, 26), 'faible');
  assert.equal(niveauChargeRevue(8, 26), 'faible');
  assert.equal(niveauChargeRevue(9, 26), 'moyenne');
  assert.equal(niveauChargeRevue(17, 26), 'moyenne');
  assert.equal(niveauChargeRevue(18, 26), 'forte');
  assert.equal(niveauChargeRevue(26, 26), 'forte');
  assert.equal(niveauChargeRevue(0, 0), 'aucune');
});

test('revue humaine : seuls les critères bloquants signalés de façon fiable sont listés', () => {
  const d = { coverage: { auto: ['9.1'], review: ['6.1', '10.7', '11.9', '8.6'] } };
  const ia = (criterion, confidence) => ({ criterion, source: 'ia', confidence });
  assert.deepEqual(evaluerRevueHumaine(d, []), { bloquants: [] });
  assert.deepEqual(evaluerRevueHumaine(d, [ia('6.1', 0.79), ia('8.6', 0.95), ia('11.9')]), { bloquants: [] });
  assert.deepEqual(
    evaluerRevueHumaine(d, [ia('11.9', 0.8), { criterion: '10.7', source: 'heuristique' }, ia('11.9', 0.9), ia('9.1', 0.99)]),
    { bloquants: ['10.7', '11.9'] }
  );
});

test('critères bloquants : tous dans le périmètre à vérifier, aucun critère déterministe', () => {
  const { auto, review } = coveredCriteria({ ai: true });
  for (const critere of CRITERES_BLOQUANTS) {
    assert.ok(review.includes(critere) && !auto.includes(critere), critere);
  }
});
