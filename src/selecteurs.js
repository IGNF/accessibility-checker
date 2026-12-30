/**
 * Lecture des sélecteurs CSS produits par axe-core, pour les rapports destinés aux
 * développeurs : retire ce qui change à chaque build ou d'un élément à l'autre
 * (empreintes styled-components, identifiants React, index nth-child, numéros dans
 * les attributs) afin de regrouper les éléments issus d'un même composant.
 */

const STYLED = /-sc-[0-9a-f]{6,10}-\d+$/i;
const EMPREINTE_STYLED = /^[a-z]{6}$/i;

/** Classes d'un sélecteur composé (sans combinateur), déséchappées sommairement. */
const classes = (compose) => [...compose.matchAll(/\.((?:\\.|[\w-])+)/g)].map((m) => m[1]);

/** Retire les classes générées d'un sélecteur composé (ex. `.Nom-sc-96666b84-5.bcHGYA`). */
function nettoyerCompose(compose) {
  const avecStyled = classes(compose).some((c) => STYLED.test(c));
  return compose.replace(/\.((?:\\.|[\w-])+)/g, (tout, c) => {
    if (STYLED.test(c)) return `.${c.replace(STYLED, '')}`;
    // Classe aléatoire de styled-components, toujours accolée à une classe « -sc- »
    if (avecStyled && EMPREINTE_STYLED.test(c)) return '';
    return tout;
  });
}

/**
 * Motif stable d'un sélecteur : même motif pour les éléments répétés d'un même composant.
 * Ex. `a[target="file-adresses-02.csv.gz"] > .DataEntry-styled__ExplorerLinkDate-sc-96666b84-7.daxtix`
 * → `a[target="file-adresses-N.csv.gz"] > .DataEntry-styled__ExplorerLinkDate`.
 */
export function motifSelecteur(target) {
  return String(target ?? '')
    .split(/(\s*[>+~]\s*|\s+)/)
    .map((part, i) => (i % 2 ? part : nettoyerCompose(part)))
    .join('')
    .replace(/\\3(\d) /g, '$1') // chiffre initial d'un id échappé (#\34 cad…)
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>')
    .replace(/_r_[0-9a-z]+_/gi, '<id>')
    .replace(/:nth-(child|of-type|last-child|last-of-type)\(\d+\)/g, ':nth-$1(n)')
    .replace(/="([^"]*)"/g, (_, v) => `="${v.replace(/\d+/g, 'N')}"`)
    .replace(/#[\w-]*\d[\w-]*/g, (id) => id.replace(/\d+/g, 'N'));
}

/**
 * Nom de composant le plus parlant d'un sélecteur, ou '' : dernière classe nommée
 * à la manière d'un composant (`Bloc__Element`, `Nom-styles__…`, `fr-…`), sinon dernier
 * élément personnalisé (`gn-ui-button`).
 */
export function composantSelecteur(target) {
  const composes = motifSelecteur(target).split(/\s*[>+~]\s*|\s+/).reverse();
  for (const compose of composes) {
    const nommee = classes(compose).reverse().find((c) => c.includes('__') || /^fr-[a-z]/.test(c));
    if (nommee) return nommee;
  }
  for (const compose of composes) {
    const balise = compose.match(/^([a-z][a-z0-9]*-[a-z0-9-]+)/)?.[1];
    if (balise) return balise;
  }
  return '';
}

/**
 * Regroupe des cibles par motif : [{ motif, composant, cibles }], du plus fréquent au
 * moins fréquent. Une cible unique reste lisible telle quelle.
 */
export function grouperCibles(cibles) {
  const groupes = new Map();
  for (const cible of new Set(cibles)) {
    const motif = motifSelecteur(cible);
    const groupe = groupes.get(motif) ?? { motif, composant: composantSelecteur(cible), cibles: [] };
    groupe.cibles.push(cible);
    groupes.set(motif, groupe);
  }
  return [...groupes.values()].sort((a, b) => b.cibles.length - a.cibles.length || a.motif.localeCompare(b.motif));
}

/**
 * Résumé textuel de cibles pour un tableur : une seule cible est donnée telle quelle ;
 * sinon chaque motif avec son nombre d'éléments, son composant et un exemple.
 */
export function resumerCibles(cibles, max = 4) {
  const liste = [...new Set(cibles)];
  if (liste.length <= 1) return liste[0] ?? '';
  const groupes = grouperCibles(liste);
  const texte = groupes.slice(0, max).map((g) => g.cibles.length === 1
    ? g.cibles[0]
    : `${g.cibles.length} éléments${g.composant ? ` du composant ${g.composant}` : ''}, motif ${g.motif} (ex. : ${g.cibles[0]})`);
  if (groupes.length > max) texte.push(`+${groupes.length - max} autre(s) motif(s)`);
  return `${liste.length} éléments : ${texte.join(' ; ')}`;
}
