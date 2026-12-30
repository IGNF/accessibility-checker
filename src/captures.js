/**
 * Captures d'écran des éléments fautifs (preuves visuelles des rapports).
 * S'exécute dans la page auditée : fait défiler jusqu'à l'élément, l'encadre et
 * calcule la zone à capturer. Le cadre est un calque posé à l'extérieur de la boîte
 * de l'élément, dans la couche supérieure (popover) pour rester visible au-dessus
 * d'une modale : les pixels de l'élément, donc ses couleurs et son contraste, ne
 * sont pas modifiés.
 */

const MARGE = 24; // contexte visible autour de l'élément (px)
const LARGEUR_MIN = 200;
const HAUTEUR_MIN = 80;
const ECART = 2; // espace entre l'élément et le cadre, qui ne doit pas le recouvrir
const TRAIT = 3;

/** Élément visé par une cible axe, ou null s'il n'est pas capturable (invisible, hors <body>…). */
function elementCapturable(doc, target) {
  let el = null;
  try {
    el = doc.querySelector(target);
  } catch {
    return null; // cible dans un cadre ou un shadow DOM : sélecteur non résoluble ici
  }
  if (!el || el === doc.documentElement || el === doc.body || !doc.body?.contains(el)) return null;
  if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
    return null;
  }
  return el;
}

/** Élargit [debut, fin] à `min` autour de son centre puis le borne à [0, max]. */
function borner(debut, fin, min, max) {
  if (fin - debut < min) {
    const centre = (debut + fin) / 2;
    debut = centre - min / 2;
    fin = centre + min / 2;
  }
  if (debut < 0) { fin -= debut; debut = 0; }
  if (fin > max) { debut -= fin - max; fin = max; }
  return [Math.max(0, Math.floor(debut)), Math.min(max, Math.ceil(fin))];
}

/**
 * Prépare la capture de l'élément visé par `target` : défilement, cadre et zone à
 * capturer (coordonnées du viewport). Retourne null si l'élément n'est pas visible ;
 * sinon `cleanup()` doit être appelé après la capture pour retirer le cadre.
 */
export function prepareCapture(win, target) {
  const doc = win.document;
  const el = elementCapturable(doc, target);
  if (!el) return null;

  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  const largeur = win.innerWidth;
  const hauteur = win.innerHeight;
  const gauche = Math.max(r.left, 0);
  const haut = Math.max(r.top, 0);
  const droite = Math.min(r.right, largeur);
  const bas = Math.min(r.bottom, hauteur);
  if (droite - gauche < 2 || bas - haut < 2) return null;

  const [x0, x1] = borner(gauche - MARGE, droite + MARGE, LARGEUR_MIN, largeur);
  const [y0, y1] = borner(haut - MARGE, bas + MARGE, HAUTEUR_MIN, hauteur);

  const d = ECART + TRAIT;
  const cadre = doc.createElement('div');
  cadre.setAttribute('aria-hidden', 'true');
  cadre.setAttribute('data-rgaa-capture', '');
  cadre.style.cssText = [
    'position:fixed', 'inset:auto', `left:${r.left - d}px`, `top:${r.top - d}px`,
    `width:${r.width + 2 * d}px`, `height:${r.height + 2 * d}px`, 'margin:0', 'padding:0',
    'box-sizing:border-box', `border:${TRAIT}px solid #e1000f`, 'outline:1px solid #fff',
    'background:transparent', 'overflow:visible', 'pointer-events:none', 'z-index:2147483647'
  ].join(';');
  (doc.body ?? doc.documentElement).appendChild(cadre);
  // Couche supérieure : un <dialog> modal masquerait sinon le cadre, quel que soit son z-index
  if (typeof cadre.showPopover === 'function') {
    cadre.popover = 'manual';
    try { cadre.showPopover(); } catch { cadre.removeAttribute('popover'); }
  }

  return {
    clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
    cleanup() {
      try { cadre.hidePopover?.(); } catch { /* déjà masqué */ }
      cadre.remove();
    }
  };
}

/** Cible d'un défaut global à la page (lang, titre, <main> absent…) : illustré par une vue de la page. */
export function estCibleDePage(target) {
  return ['html', 'body', ':root'].includes(String(target ?? '').trim());
}

/** Données de contraste d'une occurrence axe « color-contrast », pour les légendes des rapports. */
export function contrastData(node) {
  const data = node.any?.find((c) => c.id === 'color-contrast')?.data;
  if (!data || typeof data.contrastRatio !== 'number') return null;
  return {
    ratio: data.contrastRatio,
    expected: data.expectedContrastRatio,
    fg: data.fgColor,
    bg: data.bgColor
  };
}

/** Légende d'un contraste mesuré, ex. « contraste 2,32:1 (attendu 4,5:1) · #aaaaaa sur #ffffff ». */
export function contrastLabel(c) {
  if (!c) return '';
  const nombre = (x) => String(x ?? '').replace('.', ',');
  const ratio = `${c.ratio.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}:1`;
  return `contraste ${ratio}${c.expected ? ` (attendu ${nombre(c.expected)})` : ''}${c.fg && c.bg ? ` · ${c.fg} sur ${c.bg}` : ''}`;
}
