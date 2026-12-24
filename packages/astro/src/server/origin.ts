import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** The header Cloudflare adds to every request it sends to the server. */
export const ORIGIN_SECRET_HEADER = 'x-origin-secret';

export type Handler = (req: IncomingMessage, res: ServerResponse) => unknown;

const digest = (value: string) => createHash('sha256').update(value).digest();

export interface OriginGuardOptions {
  /** Returns the accepted secrets. Called again, at most once a minute, when a request's secret isn't one of them. */
  loadSecrets: () => Promise<string[]>;
  reloadAfterMs?: number;
  now?: () => number;
}

/**
 * Refuses requests that didn't come through Cloudflare, before the site does
 * any work for them. Otherwise anyone who found the origin's address could skip
 * the cache, the WAF and the rate limit.
 */
export async function guardOrigin(handler: Handler, options: OriginGuardOptions): Promise<Handler> {
  const { loadSecrets, reloadAfterMs = 60_000, now = Date.now } = options;
  const load = async () => (await loadSecrets()).filter(Boolean).map(digest);
  let accepted = await load();
  let loadedAt = now();

  const matches = (header: string | string[] | undefined) => {
    if (typeof header !== 'string') return false;
    const given = digest(header);
    return accepted.some((secret) => timingSafeEqual(secret, given));
  };

  return async (req, res) => {
    const header = req.headers[ORIGIN_SECRET_HEADER];
    let ok = matches(header);
    // A copy that has been running since before a secret was replaced picks up the new one.
    if (!ok && header && now() - loadedAt > reloadAfterMs) {
      loadedAt = now();
      try {
        accepted = await load();
        ok = matches(header);
      } catch (error) {
        console.error('Could not reload the origin secrets', error);
      }
    }
    if (!ok) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }).end('Forbidden');
      return;
    }

    // The site has no use for the secret, so it can't log it or send it on by mistake.
    delete req.headers[ORIGIN_SECRET_HEADER];
    // Visitors can put anything in X-Forwarded-For. Cloudflare sets this one itself.
    const visitor = req.headers['cf-connecting-ip'];
    if (typeof visitor === 'string') req.headers['x-forwarded-for'] = visitor;
    return handler(req, res);
  };
}
