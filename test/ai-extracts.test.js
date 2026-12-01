import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectAiExtracts } from '../src/custom-checks.js';

function element({ tagName, text, attrs = {}, parent = null, value = '', masque = false }) {
  return {
    tagName: tagName.toUpperCase(),
    innerText: text,
    textContent: text,
    value,
    masque,
    getAttribute: (name) => attrs[name] ?? null,
    getBoundingClientRect: () => ({ width: 20, height: 20 }),
    closest: () => parent
  };
}

test('extraits IA : utilise le nom accessible et préserve les espaces visibles', () => {
  const contexteLien = { innerText: 'Fiche produit\nVoir la fiche' };
  const lien = element({
    tagName: 'a',
    text: 'Voir',
    attrs: { href: '/fiche', 'aria-labelledby': 'nom-lien' },
    parent: contexteLien
  });
  const bouton = element({
    tagName: 'button',
    text: '1',
    attrs: { 'aria-label': 'Ma sélection de cartes' },
    parent: { innerText: 'Cartes sélectionnées\n1' }
  });
  // Bouton d'une modale DSFR fermée (visibility: hidden) : boîte non nulle mais imperceptible
  const boutonMasque = element({ tagName: 'button', text: 'Fermer', parent: { innerText: 'Fermer' }, masque: true });
  const passageAnglais = element({
    tagName: 'p',
    text: 'Our organization provides consulting services.',
    attrs: { lang: 'en' }
  });
  const listes = {
    'a[href]': [lien],
    'button, input[type="submit"], input[type="button"], input[type="reset"], [role="button"]': [bouton, boutonMasque],
    '[lang]': [passageAnglais]
  };
  let arbreAxe = null;
  const win = {
    URL,
    location: { href: 'https://exemple.fr/' },
    axe: {
      setup: () => { arbreAxe = {}; },
      teardown: () => { arbreAxe = null; },
      utils: { getNodeFromTree: (el) => el },
      commons: {
        dom: { isVisibleToScreenReaders: (el) => !el.masque },
        text: {
          accessibleText: (el) => {
            // Comme axe-core : hors axe.run ou axe.setup, l'arbre virtuel est absent
            if (!arbreAxe) throw new TypeError("Cannot read properties of null (reading 'props')");
            return el.getAttribute('aria-labelledby')
              ? 'Lien vers la fiche produit'
              : el.getAttribute('aria-label') ?? el.innerText;
          }
        }
      }
    },
    document: {
      title: 'Exemple',
      documentElement: { lang: 'fr' },
      body: { innerText: 'Contenu' },
      querySelector: () => null,
      querySelectorAll: (selector) => listes[selector] ?? []
    }
  };

  const extracts = collectAiExtracts(win);
  assert.equal(extracts.liens[0].texte, 'Lien vers la fiche produit');
  assert.equal(extracts.liens[0].contexte, 'Fiche produit Voir la fiche');
  assert.equal(extracts.boutons[0].intitule, 'Ma sélection de cartes');
  assert.equal(extracts.boutons.length, 1, 'un bouton masqué ne doit pas être soumis à l’IA');
  assert.deepEqual(extracts.languesBalisees, [
    { lang: 'en', texte: 'Our organization provides consulting services.' }
  ]);
  assert.equal(arbreAxe, null, 'axe.teardown doit libérer l’arbre pour les analyses axe suivantes');
});
