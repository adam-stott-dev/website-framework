import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import type { RouteMap, RouteOutput, RouteParsedInput } from '@adam-stott-dev/site-contract';
import type { z } from 'zod';
import type { AuthUser, Authenticate } from './auth.ts';
import { HttpError } from './errors.ts';
import { logger, type Logger } from './logger.ts';

export interface RouteContext<I> {
  input: I;
  event: APIGatewayProxyEventV2;
  requestId: string;
  /** The visitor's IP, as Cloudflare reports it. */
  ip: string | undefined;
  /** The signed-in user, on routes marked `auth: true`. */
  user: AuthUser | undefined;
  log: Logger;
}

export type Handler<R extends RouteMap, N extends keyof R> = (
  ctx: RouteContext<RouteParsedInput<R[N]>>,
) => Promise<z.input<R[N]['response']>> | z.input<R[N]['response']>;

export type Handlers<R extends RouteMap> = { [N in keyof R]: Handler<R, N> };

export interface RouterOptions {
  /** Largest request body accepted, in bytes. Default 64 KB. */
  maxBodyBytes?: number;
  /** Checks the Authorization header on routes marked `auth: true`. See cognitoAuthenticator(). */
  authenticate?: Authenticate;
}

export type LambdaHandler = (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyStructuredResultV2>;

function json(status: number, body: unknown): APIGatewayProxyStructuredResultV2 {
  return {
    statusCode: status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    body: body === undefined ? '' : JSON.stringify(body),
  };
}

const toIssues = (error: z.ZodError) => error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));

function header(event: APIGatewayProxyEventV2, name: string): string | undefined {
  return event.headers?.[name] ?? event.headers?.[name.toLowerCase()];
}

function parseBody(event: APIGatewayProxyEventV2, maxBytes: number): unknown {
  if (!event.body) return undefined;
  const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
  if (Buffer.byteLength(raw) > maxBytes) throw new HttpError(413, 'payload_too_large', 'Request body is too large');
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'invalid_json', 'Request body must be valid JSON');
  }
}

/**
 * Turns a site's route contract and handlers into one Lambda handler for an
 * API Gateway HTTP API (payload v2). Requests are validated against the
 * contract before the handler runs, and responses are validated after, so the
 * frontend can trust the types it receives. TypeScript fails the build if a
 * route has no handler or a handler returns the wrong shape.
 */
export function createRouter<R extends RouteMap>(routes: R, handlers: Handlers<R>, options: RouterOptions = {}): LambdaHandler {
  const maxBodyBytes = options.maxBodyBytes ?? 64 * 1024;
  const table = Object.entries(routes).map(([name, route]) => ({ name, route }));

  return async (event) => {
    const requestId = event.requestContext.requestId;
    const method = event.requestContext.http.method;
    const path = event.rawPath.replace(/\/+$/, '') || '/';
    const ip = header(event, 'cf-connecting-ip') ?? event.requestContext.http.sourceIp;
    const log = {
      debug: (m: string, f?: Record<string, unknown>) => logger.debug(m, { requestId, path, ...f }),
      info: (m: string, f?: Record<string, unknown>) => logger.info(m, { requestId, path, ...f }),
      warn: (m: string, f?: Record<string, unknown>) => logger.warn(m, { requestId, path, ...f }),
      error: (m: string, f?: Record<string, unknown>) => logger.error(m, { requestId, path, ...f }),
    };

    // API Gateway's catch-all route passes CORS preflight requests here and adds
    // the CORS headers to the reply. Browsers only accept a 2xx status.
    if (method === 'OPTIONS') return { statusCode: 204 };

    try {
      const matches = table.filter((r) => r.route.path === path);
      if (matches.length === 0) throw new HttpError(404, 'not_found', `No route for ${path}`);
      const match = matches.find((r) => r.route.method === method);
      if (!match) throw new HttpError(405, 'method_not_allowed', `${method} is not allowed on ${path}`);
      const { route, name } = match;

      let user: AuthUser | undefined;
      if (route.auth) {
        if (!options.authenticate) throw new HttpError(500, 'auth_not_configured', 'Sign-in is not set up for this API');
        user = await options.authenticate(header(event, 'authorization'));
        if (!user) throw HttpError.unauthorized();
      }

      let input: unknown;
      if (route.body) {
        const parsed = route.body.safeParse(parseBody(event, maxBodyBytes));
        if (!parsed.success) throw new HttpError(400, 'validation_error', 'Please check the highlighted fields', toIssues(parsed.error));
        input = parsed.data;
      } else if (route.query) {
        const parsed = route.query.safeParse(event.queryStringParameters ?? {});
        if (!parsed.success) throw new HttpError(400, 'validation_error', 'Invalid query', toIssues(parsed.error));
        input = parsed.data;
      }

      const handler = handlers[name as keyof R] as Handler<RouteMap, string>;
      const result = await handler({ input: input as never, event, requestId, ip, user, log });
      const output: RouteOutput<typeof route> = route.response.parse(result);
      return json(200, output);
    } catch (err) {
      if (err instanceof HttpError) {
        if (err.status >= 500) log.error('request failed', { err });
        return json(err.status, { error: { code: err.code, message: err.message, issues: err.issues } });
      }
      log.error('unhandled error', { method, err });
      return json(500, { error: { code: 'internal_error', message: 'Something went wrong' } });
    }
  };
}
