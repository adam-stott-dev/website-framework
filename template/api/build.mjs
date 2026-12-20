import { buildLambda } from '@adam-stott-dev/site-api/build';

await buildLambda({ entry: 'src/handler.ts', outfile: 'dist/index.mjs' });
console.log('Built dist/index.mjs');
