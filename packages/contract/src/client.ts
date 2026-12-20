import { ErrorResponse, type ApiError } from './schemas.ts';
import type { RouteInput, RouteMap, RouteOutput } from './routes.ts';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiError | undefined,
  ) {
    super(body?.error.message ?? `Request failed with status ${status}`);
    this.name = 'ApiRequestError';
  }

  /** Field-level messages from a validation error, keyed by field path. */
  get fieldErrors(): Record<string, string> {
    return Object.fromEntries((this.body?.error.issues ?? []).map((i) => [i.path, i.message]));
  }
}

export interface ApiClientOptions {
  /** Base URL of the API, e.g. https://api.example.com */
  baseUrl: string;
  fetch?: typeof fetch;
  /** Extra headers, or a function that returns them per request (e.g. an Authorization header). */
  headers?: Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>);
}

/**
 * A typed client for a site's routes.
 *
 *   const api = createApiClient(routes, { baseUrl: import.meta.env.PUBLIC_API_URL });
 *   const { message } = await api.call('greet', { name: 'Ada' });
 */
export function createApiClient<R extends RouteMap>(routes: R, options: ApiClientOptions) {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const baseUrl = options.baseUrl.replace(/\/+$/, '');

  async function call<N extends keyof R & string>(
    name: N,
    ...args: RouteInput<R[N]> extends undefined ? [] : [input: RouteInput<R[N]>]
  ): Promise<RouteOutput<R[N]>> {
    const route = routes[name]!;
    const input = args[0];
    let url = `${baseUrl}${route.path}`;
    const extra = typeof options.headers === 'function' ? await options.headers() : options.headers;
    const headers: Record<string, string> = { accept: 'application/json', ...extra };
    const init: RequestInit = { method: route.method, headers };

    if (route.body) {
      init.body = JSON.stringify(input);
      headers['content-type'] = 'application/json';
    } else if (route.query && input) {
      url += `?${new URLSearchParams(input as Record<string, string>).toString()}`;
    }

    const res = await doFetch(url, init);
    const json: unknown = await res.json().catch(() => undefined);

    if (!res.ok) {
      const parsed = ErrorResponse.safeParse(json);
      throw new ApiRequestError(res.status, parsed.success ? parsed.data : undefined);
    }
    return route.response.parse(json) as RouteOutput<R[N]>;
  }

  return { call };
}

export type ApiClient<R extends RouteMap> = ReturnType<typeof createApiClient<R>>;
