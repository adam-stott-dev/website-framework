import { chmod, copyFile, cp, mkdir, rm, writeFile } from 'node:fs/promises';
import type { AstroConfig, AstroIntegration } from 'astro';
import type { ResolvedEnvironment } from './config.ts';

/** The port the Astro server listens on inside Lambda. The Web Adapter forwards requests to it. */
const PORT = 8080;

/**
 * Lambda runs this script as the function's handler. The Lambda Web Adapter
 * layer waits for the port to open, then passes each request on as plain HTTP.
 */
const RUN_SCRIPT = `#!/bin/bash
export PORT="\${PORT:-${PORT}}" HOST="\${HOST:-127.0.0.1}" NODE_ENV=production
cd "$(dirname "$0")"
exec node start.mjs
`;

/** Astro settings for a site that renders pages on request. */
export async function serverModeConfig(current: Pick<AstroConfig, 'session'>, environment: ResolvedEnvironment) {
  let node: typeof import('@astrojs/node').default;
  try {
    ({ default: node } = await import('@astrojs/node'));
  } catch (cause) {
    throw new Error('features.server is on in site.config.json, so the site needs @astrojs/node: pnpm --filter ./web add @astrojs/node', { cause });
  }

  const adapter = node({ mode: 'standalone' });
  const site = new URL(environment.siteUrl);
  return {
    output: 'server' as const,
    adapter,
    // Astro only runs the hooks of an adapter that was in the config from the
    // start, so one added here has to be listed as an integration as well.
    integrations: [adapter],
    // The adapter would store sessions on disk, but a Lambda function's files are
    // read-only and each copy has its own. A site that sets its own driver keeps it.
    ...(current.session ? {} : { session: false as const }),
    // Trust the forwarded protocol for the site's own hostname. TLS ends before the
    // Node server, so without this Astro.url would be http:// and Astro's
    // cross-site form check would refuse real form posts.
    ...(site.protocol === 'https:' ? { security: { allowedDomains: [{ hostname: site.hostname, protocol: 'https' }] } } : {}),
    // Bundle dependencies into the server build, so the package needs no node_modules.
    vite: { ssr: { noExternal: true as const } },
  };
}

/**
 * Copies a server build into dist/lambda, the directory that is zipped for
 * Lambda: the server, the client files it can fall back to, and the start
 * script that checks requests came through Cloudflare.
 */
export async function packageServer(dist: URL): Promise<void> {
  const out = new URL('lambda/', dist);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(new URL('server/', dist), new URL('server/', out), { recursive: true });
  await cp(new URL('client/', dist), new URL('client/', out), { recursive: true });
  await writeFile(new URL('package.json', out), '{ "type": "module" }\n');
  await copyFile(new URL('../dist/server/start.mjs', import.meta.url), new URL('start.mjs', out));
  await writeFile(new URL('run.sh', out), RUN_SCRIPT);
  await chmod(new URL('run.sh', out), 0o755);
}

/** Runs packageServer once the build has finished. */
export function serverPackager(): AstroIntegration {
  return {
    name: '@adam-stott-dev/site-astro/server-package',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        // dir is dist/client in a server build.
        await packageServer(new URL('../', dir));
        logger.info('Lambda package written to dist/lambda');
      },
    },
  };
}
