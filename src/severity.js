const HOTES_SEVERITE_ADAPTEE = new Set([
  'catalogue-archivage.ign.fr',
  'prod-si-patrimoine-app.ign.fr'
]);
const REGLES_MODEREES = new Set(['color-contrast', 'html-has-lang']);

export function appliquerSeveriteMetier(url, violation) {
  if (violation.impact !== 'serious' || !REGLES_MODEREES.has(violation.rule)) return violation;
  if (!HOTES_SEVERITE_ADAPTEE.has(new URL(url).hostname)) return violation;
  return { ...violation, impactOriginal: violation.impact, impact: 'moderate' };
}