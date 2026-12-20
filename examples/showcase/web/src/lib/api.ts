import { createApiClient } from '@adam-stott-dev/site-contract';
import { routes } from '@showcase/api/routes';

/** Typed client for this site's API. Input and output types come from api/src/routes.ts. */
export const api = createApiClient(routes, { baseUrl: import.meta.env.PUBLIC_API_URL });
