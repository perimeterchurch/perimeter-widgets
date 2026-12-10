import { describe, it, expect } from 'vitest';
import { tokenSubject } from '../src/auth-subject';

function jwt(claims: Record<string, unknown>): string {
  const encode = (v: unknown) =>
    btoa(JSON.stringify(v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'RS256' })}.${encode(claims)}.signature`;
}

describe('tokenSubject', () => {
  it('is null when signed out', () => {
    expect(tokenSubject(null)).toBeNull();
  });

  it('is the sub claim, so a refreshed token for the same person keeps it', () => {
    const a = jwt({ sub: 'user-1', exp: 1 });
    const b = jwt({ sub: 'user-1', exp: 2 });
    expect(tokenSubject(a)).toBe('sub:user-1');
    expect(tokenSubject(b)).toBe(tokenSubject(a));
  });

  it('differs for a different person', () => {
    expect(tokenSubject(jwt({ sub: 'user-1' }))).not.toBe(tokenSubject(jwt({ sub: 'user-2' })));
  });

  it('treats an unreadable token as its own subject', () => {
    expect(tokenSubject('opaque-a')).toBe('token:opaque-a');
    expect(tokenSubject('opaque-a')).not.toBe(tokenSubject('opaque-b'));
    expect(tokenSubject(jwt({ name: 'no sub' }))).toMatch(/^token:/);
    expect(tokenSubject('a.!!!.c')).toBe('token:a.!!!.c');
  });
});
