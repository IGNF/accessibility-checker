import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectAiExtracts } from '../src/custom-checks.js';

function element({ tagName, text, attrs = {}, parent = null, value = '' }) {
  return {
    tagName: tagName.toUpperCase(),
    innerText: text,
    textContent: text,
    value,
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
  const listes = {
    'a[href]': [lien],
    'button, input[type="submit"], input[type="button"], input[type="reset"], [role="button"]': [bouton]
  };
  const win = {
    URL,
    location: { href: 'https://exemple.fr/' },
    axe: {
      commons: {
        text: {
          accessibleText: (el) => el.getAttribute('aria-labelledby')
            ? 'Lien vers la fiche produit'
            : el.getAttribute('aria-label') ?? el.innerText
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
});
