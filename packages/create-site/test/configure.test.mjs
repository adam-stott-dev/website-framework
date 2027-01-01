import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { configureSite, slugify } from '../lib/configure.mjs';
import { copyTemplate, templateDir } from '../lib/files.mjs';

test('slugify', () => {
  assert.equal(slugify('Acme Bakery & Café!'), 'acme-bakery-cafe');
});

test('configures a copy of the template', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'create-site-')), 'site');
  copyTemplate(templateDir(), dir);
  configureSite(
    dir,
    { name: 'Acme Bakery', slug: 'acme-bakery', domain: 'acme.test', description: 'Bread.', repository: 'acme/site', region: 'us-east-1', accountId: 'abc' },
    { '@adam-stott-dev/site-api': '1.2.3', '@adam-stott-dev/site-contract': '1.2.3', '@adam-stott-dev/site-astro': '1.2.3', '@adam-stott-dev/site-infra': '1.2.3' },
  );

  const config = JSON.parse(readFileSync(join(dir, 'site.config.json'), 'utf8'));
  assert.equal(config.environments.prod.siteHostname, 'acme.test');
  assert.equal(config.environments.dev.apiHostname, 'api-dev.acme.test');
  assert.deepEqual(config.environments.prod.redirectHostnames, ['www.acme.test']);
  assert.equal(config.aws.stateBucket, 'acme-bakery-tfstate');

  const web = JSON.parse(readFileSync(join(dir, 'web/package.json'), 'utf8'));
  assert.equal(web.dependencies['@adam-stott-dev/site-astro'], '^1.2.3');
  assert.equal(web.dependencies['@site/api'], 'workspace:*');

  const root = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.equal(root.name, 'acme-bakery');
  assert.equal(root.devDependencies['@adam-stott-dev/site-infra'], '^1.2.3');

  assert.match(readFileSync(join(dir, 'pnpm-workspace.yaml'), 'utf8'), /- web/);
  assert.match(readFileSync(join(dir, 'infra/bootstrap/main.tf'), 'utf8'), /acme-bakery-tfstate/);
});
