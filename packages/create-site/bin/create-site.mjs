#!/usr/bin/env node
/**
 * Creates a new site from the framework's starter template.
 *
 *   npm create @adam-stott-dev/site my-site
 *   pnpm dlx @adam-stott-dev/create-site my-site --name "My Site" --domain mysite.com
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { configureSite, slugify } from '../lib/configure.mjs';
import { copyTemplate, frameworkVersions, restoreDotfiles, templateDir } from '../lib/files.mjs';

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: 'string' },
    slug: { type: 'string' },
    domain: { type: 'string' },
    description: { type: 'string' },
    repo: { type: 'string' },
    region: { type: 'string' },
    'account-id': { type: 'string' },
    yes: { type: 'boolean', short: 'y', default: false },
    'no-install': { type: 'boolean', default: false },
    'no-git': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (flags.help) {
  console.log(`Usage: create-site <directory> [options]

Options:
  --name <name>            Site name, e.g. "Acme Bakery"
  --domain <domain>        The Cloudflare zone, e.g. acmebakery.com
  --slug <slug>            Short id for AWS resource names (default: from the name)
  --description <text>     One-line description for SEO
  --repo <owner/repo>      GitHub repository that will deploy the site
  --region <region>        AWS region (default: eu-west-2)
  --account-id <id>        Cloudflare account id
  -y, --yes                Accept defaults instead of asking
  --no-install             Skip pnpm install
  --no-git                 Skip git init`);
  process.exit(0);
}

const rl = process.stdin.isTTY && !flags.yes ? createInterface({ input: process.stdin, output: process.stdout }) : undefined;
async function ask(question, fallback) {
  if (!rl) return fallback;
  const answer = (await rl.question(`${question}${fallback ? ` (${fallback})` : ''}: `)).trim();
  return answer || fallback;
}

const target = resolve(positionals[0] ?? (await ask('Directory for the new site', 'my-site')));
if (existsSync(target) && readdirSync(target).length > 0) {
  console.error(`${target} already exists and is not empty.`);
  process.exit(1);
}

const name = flags.name ?? (await ask('Site name', 'My Site'));
const slug = slugify(flags.slug ?? name);
const domain = (flags.domain ?? (await ask('Domain (a zone in your Cloudflare account)', `${slug}.com`))).toLowerCase();
const description = flags.description ?? (await ask('One-line description', `The website of ${name}.`));
const repository = flags.repo ?? (await ask('GitHub repository (owner/repo)', `your-org/${slug}`));
const region = flags.region ?? (await ask('AWS region', 'eu-west-2'));
const accountId = flags['account-id'] ?? (await ask('Cloudflare account id', '00000000000000000000000000000000'));
rl?.close();

if (slug.length < 3) {
  console.error('The site name must give a slug of at least 3 letters or digits. Pass --slug.');
  process.exit(1);
}

copyTemplate(templateDir(), target);
restoreDotfiles(target);
configureSite(target, { name, slug, domain, description, repository, region, accountId }, frameworkVersions());
console.log(`\nCreated ${name} in ${target}`);

const run = (cmd, args) => execFileSync(cmd, args, { cwd: target, stdio: 'inherit' });
if (!flags['no-git']) {
  try {
    run('git', ['init', '-q', '-b', 'main']);
  } catch {
    console.warn('git init failed; skipping.');
  }
}
if (!flags['no-install']) {
  try {
    run('pnpm', ['install']);
  } catch {
    console.warn('pnpm install failed. Check your GitHub Packages login (see .npmrc), then run pnpm install.');
  }
}

console.log(`
Next steps:
  cd ${positionals[0] ?? target}
  pnpm dev            # the site on http://localhost:4321
  pnpm dev:api        # the API on http://localhost:8787

Then follow "Going live" in README.md: bootstrap AWS, add GitHub
environments and secrets, and push to main to deploy.
`);
