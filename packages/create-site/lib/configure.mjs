import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function slugify(text) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/, '');
}

function edit(file, change) {
  const before = readFileSync(file, 'utf8');
  writeFileSync(file, change(before));
}

function editJson(file, change) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  change(data);
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

/** Points a fresh copy of the template at a new site's name, domain and accounts. */
export function configureSite(dir, answers, versions) {
  const { name, slug, domain, repository, region, accountId, description } = answers;

  editJson(join(dir, 'site.config.json'), (c) => {
    c.name = name;
    c.slug = slug;
    c.description = description;
    c.domain = domain;
    c.github.repository = repository;
    c.aws.region = region;
    c.aws.stateBucket = `${slug}-tfstate`;
    c.cloudflare.accountId = accountId;
    c.environments = {
      dev: { siteHostname: `dev.${domain}`, apiHostname: `api-dev.${domain}` },
      staging: { siteHostname: `staging.${domain}`, apiHostname: `api-staging.${domain}` },
      prod: { siteHostname: domain, apiHostname: `api.${domain}`, redirectHostnames: [`www.${domain}`] },
    };
    c.features.contactForm.toEmail = `hello@${domain}`;
    c.features.contactForm.fromEmail = `no-reply@${domain}`;
    c.features.previews.hostname = `preview.${domain}`;
  });

  // Swap workspace links for the published framework versions.
  const pin = (deps) => {
    for (const key of Object.keys(deps ?? {})) {
      if (deps[key].startsWith('workspace:') && versions[key]) deps[key] = `^${versions[key]}`;
      else if (deps[key].startsWith('workspace:')) deps[key] = '*';
    }
  };
  for (const pkg of ['package.json', 'web/package.json', 'api/package.json']) {
    editJson(join(dir, pkg), (p) => {
      if (pkg === 'package.json') p.name = slug;
      pin(p.dependencies);
      pin(p.devDependencies);
    });
  }
  // The site's own packages link to each other inside its workspace.
  editJson(join(dir, 'web/package.json'), (p) => {
    p.dependencies['@site/api'] = 'workspace:*';
  });

  writeFileSync(
    join(dir, 'pnpm-workspace.yaml'),
    'packages:\n  - web\n  - api\n\nonlyBuiltDependencies:\n  - esbuild\n  - sharp\n',
  );

  editJson(join(dir, 'web/public/site.webmanifest'), (m) => {
    m.name = name;
    m.short_name = name.length > 12 ? name.split(/\s+/)[0] : name;
  });

  edit(join(dir, 'infra/bootstrap/main.tf'), (s) =>
    s.replaceAll('example-site-tfstate', `${slug}-tfstate`).replaceAll('example-site/', `${slug}/`).replace('"eu-west-2"', `"${region}"`),
  );

  edit(join(dir, 'README.md'), (s) => s.replaceAll('Example Site', name));
}
