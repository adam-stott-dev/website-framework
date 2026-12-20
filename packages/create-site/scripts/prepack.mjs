// Bundles the repo's template/ and the current framework versions into the package before it is packed.
import { rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyTemplate, frameworkVersions, packDotfiles } from '../lib/files.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'template');
rmSync(target, { recursive: true, force: true });
rmSync(join(root, 'versions.json'), { force: true });
const versions = frameworkVersions();
copyTemplate(join(root, '..', '..', 'template'), target);
packDotfiles(target);
writeFileSync(join(root, 'versions.json'), `${JSON.stringify(versions, null, 2)}\n`);
console.log('Bundled the template with', versions);
