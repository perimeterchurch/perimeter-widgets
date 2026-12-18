import { detectMPAppRoot } from '@perimeter/auth';

/** What MP's `<root>/Api/Auth` returns: the pieces of its OAuth authorize URL. */
interface MPAuthConfiguration {
  signInUrl: string;
  responseType: string;
  scope: string;
  clientId: string;
  redirectUrl: string;
  nonce: string;
}

/**
 * The MP widgets app root when the page loads MP's `MPWidgets.js` (as pages
 * with the site's Login link do), else null. Sign-in needs that script: it
 * finishes the sign-in when MP sends the visitor back.
 */
export function mpAppRootOnPage(): string | null {
  return detectMPAppRoot();
}

/** MP's authorize URL, built exactly as MP's own Login link (UserLogin's `SignIn`) builds it. */
export function mpSignInUrl(cfg: MPAuthConfiguration, returnTo: string): string {
  return (
    `${cfg.signInUrl}?response_type=${cfg.responseType}&scope=${cfg.scope}` +
    `&client_id=${cfg.clientId}&redirect_uri=${cfg.redirectUrl}&nonce=${cfg.nonce}` +
    `&state=${encodeURIComponent(returnTo)}`
  );
}

/**
 * Leave for MP's sign-in, as MP's own Login link does. MP sends the visitor
 * back to this page with `?cacheKey=`, which the page's MPWidgets script
 * exchanges for the token the widget is watching for. Resolves false, going
 * nowhere, when MP's sign-in configuration can't be read.
 *
 * Kept in the widget rather than @perimeter/auth so adding this widget
 * changes no shared package.
 */
export async function startMPSignIn(
  mpAppRoot: string,
  navigate: (url: string) => void = (url) => window.location.assign(url),
): Promise<boolean> {
  try {
    const res = await fetch(`${mpAppRoot}/Api/Auth`);
    if (!res.ok) return false;
    const cfg = (await res.json()) as MPAuthConfiguration;
    navigate(mpSignInUrl(cfg, window.location.href));
    return true;
  } catch {
    return false;
  }
}
