/** Critères à vérifier hors critères déterministes. */
const criteresAVerifier = (d) => new Set(d.coverage.review.filter((critere) => !d.coverage.auto.includes(critere)));

export function couvertureGlobale(d, signalements) {
  const auto = new Set(d.coverage.auto);
  const aVerifier = criteresAVerifier(d);
  return {
    auto: auto.size,
    aVerifier: aVerifier.size,
    signales: new Set(signalements.map((f) => f.criterion).filter((c) => aVerifier.has(c))).size
  };
}

export function classeResultatDeterministe(taux) {
  return taux > 70 ? 'deterministe-ok' : 'deterministe-a-corriger';
}

export function niveauChargeRevue(signales, total) {
  if (signales <= 0 || total <= 0) return 'aucune';
  if (signales <= Math.floor(total / 3)) return 'faible';
  if (signales <= Math.floor((2 * total) / 3)) return 'moyenne';
  return 'forte';
}

/**
 * Critères « à vérifier » dont un défaut peut empêcher l'accès à un contenu ou à une fonction :
 * information d'image perdue (1.3, 1.6), média sans transcription (4.1), destination de lien
 * incompréhensible (6.1), position du focus invisible (10.7), champ ou bouton non identifiable
 * (11.2, 11.9), erreur de saisie non signalée (11.10), piège au clavier (12.9).
 * Les autres critères couverts sont considérés comme gênants.
 */
export const CRITERES_BLOQUANTS = new Set(['1.3', '1.6', '4.1', '6.1', '10.7', '11.2', '11.9', '11.10', '12.9']);
export const SEUIL_CONFIANCE_IA = 0.8;

const signalementFiable = (f) => f.source !== 'ia' || (typeof f.confidence === 'number' && f.confidence >= SEUIL_CONFIANCE_IA);

/** Critères bloquants signalés par une heuristique, par axe-core ou par l'IA avec une confiance suffisante, triés. */
export function evaluerRevueHumaine(d, signalements) {
  const aVerifier = criteresAVerifier(d);
  const retenus = signalements.filter((f) => aVerifier.has(f.criterion));
  const bloquants = [...new Set(retenus.filter((f) => CRITERES_BLOQUANTS.has(f.criterion) && signalementFiable(f)).map((f) => f.criterion))]
    .sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  return { bloquants };
}
