export const VERSION_RGAA_4_1 = '4.1';
export const LIBELLE_RGAA_4_1 = `RGAA ${VERSION_RGAA_4_1} (critères automatisables via axe-core/Cypress)`;

export function verifierRapportRgaa4(rapport, libelle = 'Rapport') {
  if (!rapport || typeof rapport !== 'object' || Array.isArray(rapport)) {
    throw new Error(`${libelle} invalide : un objet JSON est attendu.`);
  }
  const { rgaaVersion, referential } = rapport;
  if (rgaaVersion !== undefined) {
    if (rgaaVersion === VERSION_RGAA_4_1) return;
  } else if (referential === undefined || referential === LIBELLE_RGAA_4_1 ||
             referential === 'RGAA 4.1' || referential === 'RGAA 4.1.2') {
    // Les anciens rapports pouvaient n'avoir qu'un libellé, voire aucune version.
    return;
  }
  const reference = rgaaVersion === undefined ? referential : rgaaVersion;
  throw new Error(`${libelle} : référentiel incompatible (${JSON.stringify(reference)}). Seul le RGAA ${VERSION_RGAA_4_1} est pris en charge.`);
}
