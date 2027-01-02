// Only a server-issued linkRef belongs in a browser request URL.
const prefix = '#/needs?ref=';

export function needsHref(ref) {
  return typeof ref === 'string' && /^[0-9a-f]{32}$/.test(ref) ? prefix + ref : null;
}

export function parseNeedsHref(hash) {
  if (typeof hash !== 'string' || !hash.startsWith(prefix)) return null;
  const ref = hash.slice(prefix.length);
  return needsHref(ref) === hash ? ref : null;
}
