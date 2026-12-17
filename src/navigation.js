/**
 * Maintient HTTPS pour une redirection HTTP vers le même hôte si la réponse impose HSTS.
 * Ne reproduit pas tout le cache HSTS du navigateur : seule cette réponse est examinée.
 */
export function normaliserRedirectionHsts(url, location, hsts) {
  if (typeof location !== 'string' || typeof hsts !== 'string') return location;
  // Une directive max-age absente, invalide ou nulle n'active pas HSTS.
  const maxAge = hsts.match(/(?:^|;)\s*max-age\s*=\s*(\d+)\s*(?:;|$)/i);
  if (!(Number(maxAge?.[1]) > 0)) return location;

  const source = new URL(url);
  const destination = new URL(location, source);
  // Ne change ni les redirections vers un autre hôte, ni celles reçues en HTTP.
  if (source.protocol !== 'https:' || destination.protocol !== 'http:' || destination.hostname !== source.hostname) {
    return location;
  }
  destination.protocol = 'https:';
  return destination.href;
}