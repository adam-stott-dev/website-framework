import { createApiClient } from '@adam-stott-dev/site-contract';
import { cognitoAuth } from '@adam-stott-dev/site-astro/client';
import { routes } from '@showcase/api/routes';
import { url } from './url';

const domain = import.meta.env.PUBLIC_COGNITO_DOMAIN;
const clientId = import.meta.env.PUBLIC_COGNITO_CLIENT_ID;

/** Cognito sign-in, or undefined when the build has no Cognito settings (local builds and tests). */
export const auth =
  domain && clientId ? cognitoAuth({ domain, clientId, redirectUri: url('/auth/callback/'), logoutUri: url('/') }) : undefined;

export const accountUrl = url('/account/');

/** API client that sends the signed-in visitor's access token. */
export const api = createApiClient(routes, {
  baseUrl: import.meta.env.PUBLIC_API_URL,
  headers: async (): Promise<Record<string, string>> => {
    const token = await auth?.accessToken();
    return token ? { authorization: `Bearer ${token}` } : {};
  },
});
