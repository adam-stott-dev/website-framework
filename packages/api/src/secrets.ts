import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';

/**
 * Reads secrets from SSM Parameter Store (SecureString, encrypted with the
 * free AWS-managed key). Standard parameters and their API calls cost nothing,
 * unlike Secrets Manager's monthly fee per secret.
 *
 * Values are cached for the life of the Lambda instance (five minutes by
 * default), so a warm function doesn't call SSM on every request.
 */
let client: SSMClient | undefined;
const cache = new Map<string, { value: string; expires: number }>();

export interface GetSecretOptions {
  /** How long to keep the value in memory, in milliseconds. */
  ttlMs?: number;
}

export async function getSecret(name: string, options: GetSecretOptions = {}): Promise<string> {
  const now = Date.now();
  const hit = cache.get(name);
  if (hit && hit.expires > now) return hit.value;

  client ??= new SSMClient({});
  const res = await client.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
  const value = res.Parameter?.Value;
  if (value === undefined) throw new Error(`SSM parameter ${name} has no value`);
  cache.set(name, { value, expires: now + (options.ttlMs ?? 5 * 60_000) });
  return value;
}

/** Reads a secret named by an environment variable, e.g. env TURNSTILE_SECRET_PARAM=/site/dev/turnstile-secret. */
export async function getSecretFromEnv(envVar: string, options?: GetSecretOptions): Promise<string | undefined> {
  const name = process.env[envVar];
  return name ? getSecret(name, options) : undefined;
}

/** For tests. */
export function clearSecretCache() {
  cache.clear();
}
