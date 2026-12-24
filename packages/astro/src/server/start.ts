/**
 * Starts the site's server inside Lambda. Bundled on its own at framework build
 * time and copied into each site's package as start.mjs, next to server/ and client/.
 */
import { createServer } from 'node:http';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { guardOrigin, type Handler } from './origin.ts';

const { ORIGIN_SECRETS, ORIGIN_SECRETS_PARAM, AWS_LAMBDA_FUNCTION_NAME, PORT = '8080', HOST = '127.0.0.1' } = process.env;

async function loadSecrets(): Promise<string[]> {
  if (!ORIGIN_SECRETS_PARAM) return (ORIGIN_SECRETS ?? '').split(',');
  const { Parameter } = await new SSMClient({}).send(new GetParameterCommand({ Name: ORIGIN_SECRETS_PARAM, WithDecryption: true }));
  return (Parameter?.Value ?? '').split(',');
}

// The adapter's entry would otherwise start listening by itself, without the check below.
process.env.ASTRO_NODE_AUTOSTART = 'disabled';
const entry = new URL('./server/entry.mjs', import.meta.url).href;

const site = import(entry) as Promise<{ handler: Handler }>;
// In Lambda the check is always on: with no secret set, every request is refused.
const guarded = AWS_LAMBDA_FUNCTION_NAME || ORIGIN_SECRETS || ORIGIN_SECRETS_PARAM;
const handler = guarded ? await guardOrigin(async (req, res) => (await site).handler(req, res), { loadSecrets }) : (await site).handler;
await site;

createServer((req, res) => void handler(req, res)).listen(Number(PORT), HOST, () => console.log(`Listening on http://${HOST}:${PORT}`));
