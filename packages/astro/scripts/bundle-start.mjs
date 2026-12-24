// Bundles the script that starts a server-rendered site in Lambda, with the
// parts of the AWS SDK it uses, so sites can copy one file into their package.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/server/start.ts'],
  outfile: 'dist/server/start.mjs',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  minify: true,
  legalComments: 'none',
  // Lets the SDK's CommonJS parts call require() inside an ES module.
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
});
