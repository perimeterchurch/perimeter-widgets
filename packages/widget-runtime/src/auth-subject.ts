/**
 * Who a token belongs to, for keying cached data, not for trusting anyone: the
 * API checks the token itself. A signed JWT gives its `sub` claim, so a token
 * refresh for the same person keeps the same subject. Anything that cannot be
 * read as a JWT with a `sub` is its own subject, so a changed token always
 * counts as a different person and nothing cached is shared by mistake.
 */
export function tokenSubject(token: string | null): string | null {
  if (token === null) return null;
  const sub = jwtSub(token);
  return sub === null ? `token:${token}` : `sub:${sub}`;
}

function jwtSub(token: string): string | null {
  const parts = token.split('.');
  const payload = parts[1];
  if (parts.length !== 3 || payload === undefined) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const claims: unknown = JSON.parse(atob(padded));
    if (typeof claims !== 'object' || claims === null || !('sub' in claims)) return null;
    const { sub } = claims;
    return typeof sub === 'string' && sub !== '' ? sub : null;
  } catch {
    return null;
  }
}
