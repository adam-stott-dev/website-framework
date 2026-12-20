/**
 * Bundles a site's Lambda handler into one ESM file for Terraform to zip.
 *
 *   import { buildLambda } from '@adam-stott-dev/site-api/build';
 *   await buildLambda({ entry: 'src/handler.ts', outfile: 'dist/index.mjs' });
 */
export async function buildLambda(options: { entry: string; outfile: string; minify?: boolean }) {
  const { build } = await import('esbuild');
  await build({
    entryPoints: [options.entry],
    outfile: options.outfile,
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    minify: options.minify ?? true,
    sourcemap: 'linked',
    legalComments: 'none',
    // The AWS SDK v3 ships with the Lambda Node.js runtime, so leave it out of the bundle.
    external: ['@aws-sdk/*'],
    banner: {
      // Lets bundled CommonJS dependencies call require() inside an ES module.
      js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
    },
  });
}
