import { cpSync, existsSync, readFileSync, renameSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** Build output, installs and caches never belong in a new site. */
export const IGNORED = new Set([
  'node_modules',
  'dist',
  '.astro',
  '.terraform',
  '.terraform.lock.hcl',
  'test-results',
  'playwright-report',
  '.lighthouseci',
]);

export function copyTemplate(from, to) {
  cpSync(from, to, {
    recursive: true,
    filter: (src) => !IGNORED.has(basename(src)) && !src.endsWith('.tfstate'),
  });
}

/** The template: bundled in the published package, or the repo's template/ during development. */
export function templateDir() {
  const packed = join(here, '..', 'template');
  if (existsSync(join(packed, 'site.config.json'))) return packed;
  const repo = join(here, '..', '..', '..', 'template');
  if (existsSync(join(repo, 'site.config.json'))) return repo;
  throw new Error('Could not find the site template');
}

/** Versions of the framework packages to depend on, e.g. { '@adam-stott-dev/site-api': '0.3.1' }. */
export function frameworkVersions() {
  const file = join(here, '..', 'versions.json');
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const packages = join(here, '..', '..');
  const versions = {};
  for (const dir of ['contract', 'api', 'astro', 'infra']) {
    const pkg = JSON.parse(readFileSync(join(packages, dir, 'package.json'), 'utf8'));
    versions[pkg.name] = pkg.version;
  }
  return versions;
}

/** npm never publishes .gitignore or .npmrc, so the packed template stores them under these names. */
export const PACKED_DOTFILES = { _gitignore: '.gitignore', _npmrc: '.npmrc' };

export function packDotfiles(dir) {
  for (const [packed, real] of Object.entries(PACKED_DOTFILES)) {
    if (existsSync(join(dir, real))) renameSync(join(dir, real), join(dir, packed));
  }
}

export function restoreDotfiles(dir) {
  for (const [packed, real] of Object.entries(PACKED_DOTFILES)) {
    if (existsSync(join(dir, packed))) renameSync(join(dir, packed), join(dir, real));
  }
}
