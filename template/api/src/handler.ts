import { cognitoAuthenticator, createContactHandler, createRouter, healthHandler } from '@adam-stott-dev/site-api';
import { routes } from './routes.ts';
import { greet } from './routes/greet.ts';

/** The Lambda entry point. Terraform deploys dist/index.mjs, built from this file. */
export const handler = createRouter(
  routes,
  {
    health: healthHandler,
    contact: createContactHandler(),
    greet,
  },
  {
    // Checks Cognito tokens on routes marked `auth: true` when the auth feature is on.
    authenticate: cognitoAuthenticator(),
  },
);
