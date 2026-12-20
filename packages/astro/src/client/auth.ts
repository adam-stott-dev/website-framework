/**
 * Browser sign-in with Cognito's hosted page, using the authorization code
 * flow with PKCE (no client secret, nothing stored in cookies). Tokens live in
 * sessionStorage, so closing the tab signs the visitor out.
 *
 *   const auth = cognitoAuth({ domain: import.meta.env.PUBLIC_COGNITO_DOMAIN, clientId: ..., redirectUri: url('/auth/callback/') });
 *   button.onclick = () => auth.signIn();
 *   // on /auth/callback/:  await auth.handleCallback(); location.assign('/account/');
 *   const token = await auth.accessToken(); // send as Authorization: Bearer <token>
 */
export interface CognitoAuthOptions {
  /** Hosted UI base URL, e.g. https://mysite-prod.auth.eu-west-2.amazoncognito.com */
  domain: string;
  clientId: string;
  /** Absolute or site-relative callback URL registered on the app client. */
  redirectUri: string;
  /** Where to land after signing out. Defaults to the site root. */
  logoutUri?: string;
  scopes?: string[];
}

interface Tokens {
  accessToken: string;
  idToken: string;
  refreshToken?: string;
  expiresAt: number;
}

const STORE = 'site-auth-v1';
const VERIFIER = 'site-auth-verifier';
const STATE = 'site-auth-state';

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function randomString(length = 48) {
  return base64Url(crypto.getRandomValues(new Uint8Array(length)));
}

async function challenge(verifier: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

function decodeJwt(token: string): Record<string, unknown> {
  const payload = token.split('.')[1] ?? '';
  return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;
}

export function cognitoAuth(options: CognitoAuthOptions) {
  const domain = options.domain.replace(/\/+$/, '');
  const absolute = (u: string) => new URL(u, location.origin).href;
  const redirectUri = () => absolute(options.redirectUri);

  const read = (): Tokens | undefined => {
    const raw = sessionStorage.getItem(STORE);
    return raw ? (JSON.parse(raw) as Tokens) : undefined;
  };
  const save = (t: { access_token: string; id_token: string; refresh_token?: string; expires_in: number }, previous?: Tokens) => {
    const tokens: Tokens = {
      accessToken: t.access_token,
      idToken: t.id_token,
      refreshToken: t.refresh_token ?? previous?.refreshToken,
      expiresAt: Date.now() + t.expires_in * 1000,
    };
    sessionStorage.setItem(STORE, JSON.stringify(tokens));
    return tokens;
  };

  async function token(body: Record<string, string>) {
    const res = await fetch(`${domain}/oauth2/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: options.clientId, ...body }),
    });
    if (!res.ok) throw new Error(`Sign-in failed (${res.status})`);
    return res.json();
  }

  return {
    /** Sends the visitor to the hosted sign-in page. */
    async signIn() {
      const verifier = randomString();
      const state = randomString(16);
      sessionStorage.setItem(VERIFIER, verifier);
      sessionStorage.setItem(STATE, state);
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: options.clientId,
        redirect_uri: redirectUri(),
        scope: (options.scopes ?? ['openid', 'email', 'profile']).join(' '),
        state,
        code_challenge: await challenge(verifier),
        code_challenge_method: 'S256',
      });
      location.assign(`${domain}/oauth2/authorize?${params}`);
    },

    /** Call on the callback page: swaps the code in the URL for tokens. */
    async handleCallback() {
      const params = new URLSearchParams(location.search);
      const code = params.get('code');
      if (!code) throw new Error(params.get('error_description') ?? 'No sign-in code in the URL');
      if (params.get('state') !== sessionStorage.getItem(STATE)) throw new Error('Sign-in state did not match');
      const verifier = sessionStorage.getItem(VERIFIER) ?? '';
      sessionStorage.removeItem(VERIFIER);
      sessionStorage.removeItem(STATE);
      save(await token({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), code_verifier: verifier }));
    },

    /** A valid access token, refreshed if it has expired, or undefined when signed out. */
    async accessToken(): Promise<string | undefined> {
      const current = read();
      if (!current) return undefined;
      if (current.expiresAt - 60_000 > Date.now()) return current.accessToken;
      if (!current.refreshToken) return undefined;
      try {
        return save(await token({ grant_type: 'refresh_token', refresh_token: current.refreshToken }), current).accessToken;
      } catch {
        sessionStorage.removeItem(STORE);
        return undefined;
      }
    },

    /** The signed-in user's email and id, from the ID token. */
    user(): { id: string; email?: string } | undefined {
      const current = read();
      if (!current) return undefined;
      const claims = decodeJwt(current.idToken);
      return { id: String(claims.sub), email: typeof claims.email === 'string' ? claims.email : undefined };
    },

    signOut() {
      sessionStorage.removeItem(STORE);
      const params = new URLSearchParams({ client_id: options.clientId, logout_uri: absolute(options.logoutUri ?? '/') });
      location.assign(`${domain}/logout?${params}`);
    },
  };
}

export type CognitoAuth = ReturnType<typeof cognitoAuth>;
