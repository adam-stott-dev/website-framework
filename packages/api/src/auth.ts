import { CognitoJwtVerifier } from 'aws-jwt-verify';

export interface AuthUser {
  /** Cognito user id (the token's `sub`). */
  id: string;
  email?: string;
  groups: string[];
  claims: Record<string, unknown>;
}

export type Authenticate = (authorizationHeader: string | undefined) => Promise<AuthUser | undefined>;

/**
 * Checks Cognito access tokens. Used by the router for routes marked
 * `auth: true`. Verification happens in the function, against Cognito's
 * public keys (cached), so it needs no API Gateway authorizer.
 *
 * Reads COGNITO_USER_POOL_ID and COGNITO_CLIENT_ID, which Terraform sets
 * when the auth feature is on.
 */
export function cognitoAuthenticator(
  options: { userPoolId?: string; clientId?: string } = {},
): Authenticate | undefined {
  const userPoolId = options.userPoolId ?? process.env.COGNITO_USER_POOL_ID;
  const clientId = options.clientId ?? process.env.COGNITO_CLIENT_ID;
  if (!userPoolId || !clientId) return undefined;

  const verifier = CognitoJwtVerifier.create({ userPoolId, clientId, tokenUse: 'access' });

  return async (header) => {
    const token = header?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return undefined;
    try {
      const claims = (await verifier.verify(token)) as Record<string, unknown>;
      return {
        id: String(claims.sub),
        email: typeof claims.email === 'string' ? claims.email : undefined,
        groups: Array.isArray(claims['cognito:groups']) ? (claims['cognito:groups'] as string[]) : [],
        claims,
      };
    } catch {
      return undefined;
    }
  };
}
