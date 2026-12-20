import { ContactRequest, ContactResponse, defineRoutes, HealthResponse } from '@adam-stott-dev/site-contract';
import { z } from 'zod';

/**
 * This site's API. The Lambda validates requests and responses against these
 * schemas, and the web app's client takes its types from them.
 *
 * To add an endpoint: add it here, add a handler in src/routes/, and register
 * it in src/handler.ts. TypeScript tells you if anything is missing.
 */
export const routes = defineRoutes({
  health: { method: 'GET', path: '/health', response: HealthResponse },

  contact: { method: 'POST', path: '/contact', body: ContactRequest, response: ContactResponse },

  /** An example to copy. Delete it once you have real routes. */
  greet: {
    method: 'POST',
    path: '/greet',
    body: z.object({ name: z.string().trim().min(1, 'Name is required').max(100) }),
    response: z.object({ message: z.string() }),
  },
});

export type SiteRoutes = typeof routes;
