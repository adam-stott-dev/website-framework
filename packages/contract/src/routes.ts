import type { z } from 'zod';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * One API route. The backend validates `body` (or `query`) and the response
 * against these schemas, and the frontend client infers its types from them.
 */
export interface RouteDefinition {
  method: HttpMethod;
  path: `/${string}`;
  body?: z.ZodType;
  query?: z.ZodType;
  response: z.ZodType;
  /** Needs a signed-in user (Cognito). The API rejects the request without a valid token. */
  auth?: boolean;
}

export type RouteMap = Record<string, RouteDefinition>;

/** Declares a site's API routes, keeping their literal types for inference. */
export function defineRoutes<const R extends RouteMap>(routes: R): R {
  return routes;
}

export type RouteInput<R extends RouteDefinition> = R extends { body: z.ZodType }
  ? z.input<R['body']>
  : R extends { query: z.ZodType }
    ? z.input<R['query']>
    : undefined;

/** Parsed input a handler receives, after validation and defaults. */
export type RouteParsedInput<R extends RouteDefinition> = R extends { body: z.ZodType }
  ? z.output<R['body']>
  : R extends { query: z.ZodType }
    ? z.output<R['query']>
    : undefined;

export type RouteOutput<R extends RouteDefinition> = z.output<R['response']>;
