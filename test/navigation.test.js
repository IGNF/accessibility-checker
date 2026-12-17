import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliserRedirectionHsts } from '../src/navigation.js';

test('HSTS : conserve HTTPS pour une redirection HTTP vers le même hôte', () => {
  assert.equal(
    normaliserRedirectionHsts('https://exemple.fr/sip/', 'http://exemple.fr/login?retour=%2Fsip%2F#connexion', 'max-age=16000000; includeSubDomains; preload'),
    'https://exemple.fr/login?retour=%2Fsip%2F#connexion'
  );
});

test('HSTS : accepte la casse et les espaces des directives', () => {
  assert.equal(
    normaliserRedirectionHsts('https://exemple.fr/', 'http://exemple.fr/login', 'includeSubDomains; MAX-AGE = 31536000'),
    'https://exemple.fr/login'
  );
});

test('HSTS : ne modifie pas les redirections hors de son périmètre', () => {
  const cas = [
    ['https://exemple.fr/', 'http://exemple.fr/login', undefined],
    ['https://exemple.fr/', 'http://exemple.fr/login', 'max-age=0'],
    ['https://exemple.fr/', 'http://exemple.fr/login', 'max-age=invalide'],
    ['https://exemple.fr/', 'http://exemple.fr/login', 'autre-max-age=100'],
    ['https://exemple.fr/', 'http://sso.exemple.fr/login', 'max-age=100'],
    ['http://exemple.fr/', 'http://exemple.fr/login', 'max-age=100'],
    ['https://exemple.fr/', '/login', 'max-age=100'],
    ['https://exemple.fr/', 'https://exemple.fr/login', 'max-age=100'],
    ['https://exemple.fr/', undefined, 'max-age=100']
  ];
  for (const [url, location, hsts] of cas) {
    assert.equal(normaliserRedirectionHsts(url, location, hsts), location, JSON.stringify({ url, location, hsts }));
  }
});