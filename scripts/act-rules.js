/**
 * Sous-ensemble de règles ACT dont le résultat est directement comparable à
 * une ou plusieurs règles axe-core. Les correspondances sont volontairement
 * explicites : un critère WCAG voisin ne suffit pas à établir une équivalence.
 */
export const ACT_TO_AXE = {
  '674b10': { axe: ['aria-roles'] },
  '6a7281': { axe: ['aria-valid-attr-value'] },
  '5f99a7': { axe: ['aria-valid-attr'] },
  'de46e4': { axe: ['valid-lang'] },
  'bf051a': { axe: ['html-lang-valid'] },
  '97a4e1': { axe: ['button-name'] },
  'e086e5': { axe: ['label', 'select-name', 'aria-input-field-name'] },
  '23a2a8': { axe: ['image-alt', 'svg-img-alt', 'role-img-alt'] },
  'c487ae': { axe: ['link-name'] },
  '4e8ab6': { axe: ['aria-required-attr'] },
  '2t702h': { axe: ['summary-name'] },
};
