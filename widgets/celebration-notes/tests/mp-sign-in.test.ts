import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { startMPSignIn } from '../src/mp-sign-in';

const ROOT = 'https://mp.example.org/widgets';
const config = {
  signInUrl: 'https://mp.example.org/ministryplatformapi/oauth/connect/authorize',
  responseType: 'code',
  scope: 'openid',
  clientId: 'TM.Widgets',
  redirectUrl: 'https://mp.example.org/widgets/signin-oidc',
  nonce: 'n0nce',
};
const fetchMock = vi.fn();

function jsonResponse(body: unknown, ok = true): Response {
  return { ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) } as Response;
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('startMPSignIn', () => {
  it("leaves for MP's sign-in as its Login link does, with this page as the state", async () => {
    fetchMock.mockResolvedValue(jsonResponse(config));
    const navigate = vi.fn();
    await expect(startMPSignIn(ROOT, navigate)).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(`${ROOT}/Api/Auth`);
    const url = String(navigate.mock.calls[0]?.[0]);
    expect(url.startsWith(config.signInUrl)).toBe(true);
    expect(url).toContain('client_id=TM.Widgets');
    expect(url).toContain(`redirect_uri=${config.redirectUrl}`);
    expect(url).toContain(`state=${encodeURIComponent(window.location.href)}`);
  });

  it("goes nowhere when MP's sign-in configuration can't be read", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, false));
    const navigate = vi.fn();
    await expect(startMPSignIn(ROOT, navigate)).resolves.toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('goes nowhere when MP is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const navigate = vi.fn();
    await expect(startMPSignIn(ROOT, navigate)).resolves.toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
});
