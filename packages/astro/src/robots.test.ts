import { describe, expect, it } from 'vitest';
import { resolveEnvironment, type SiteConfig } from './config.ts';
import { llmsTxt, pageSummary } from './llms.ts';
import { robotsTxt } from './robots.ts';
import { serializeJsonLd } from './seo.ts';

const config: SiteConfig = {
  name: 'Example',
  slug: 'example',
  description: 'An example site.',
  domain: 'example.com',
  github: { repository: 'me/example' },
  aws: { region: 'eu-west-2', stateBucket: 'example-tfstate' },
  cloudflare: { accountId: 'abc' },
  environments: {
    dev: { siteHostname: 'dev.example.com', apiHostname: 'api-dev.example.com' },
    prod: { siteHostname: 'example.com', apiHostname: 'api.example.com' },
  },
  features: { previews: { enabled: true, hostname: 'preview.example.com' } },
};

describe('robotsTxt', () => {
  it('blocks everything outside production', () => {
    expect(robotsTxt({ siteUrl: 'https://dev.example.com', indexable: false })).toBe('User-agent: *\nDisallow: /\n');
  });

  it('names AI crawlers and repeats disallow rules per group', () => {
    const txt = robotsTxt({ siteUrl: 'https://example.com/', indexable: true, disallow: ['/account'] });
    expect(txt).toContain('User-agent: GPTBot\nAllow: /\nDisallow: /account');
    expect(txt).toContain('Sitemap: https://example.com/sitemap-index.xml');
  });
});

describe('resolveEnvironment', () => {
  it('resolves prod as indexable', () => {
    expect(resolveEnvironment(config, { DEPLOY_ENV: 'prod' })).toMatchObject({
      siteUrl: 'https://example.com',
      apiUrl: 'https://api.example.com',
      indexable: true,
    });
  });

  it('resolves previews under a path on the dev API', () => {
    expect(resolveEnvironment(config, { DEPLOY_ENV: 'preview', PREVIEW_PATH: 'pr-7' })).toMatchObject({
      siteUrl: 'https://preview.example.com',
      apiUrl: 'https://api-dev.example.com',
      base: '/pr-7/',
      indexable: false,
    });
  });

  it('rejects unknown environments', () => {
    expect(() => resolveEnvironment(config, { DEPLOY_ENV: 'qa' })).toThrow(/Unknown DEPLOY_ENV/);
  });
});

describe('llms.txt and JSON-LD', () => {
  it('builds llms.txt sections', () => {
    const txt = llmsTxt({ name: 'Example', description: 'Desc', sections: { Pages: [{ title: 'About', url: 'https://example.com/about/' }] } });
    expect(txt).toBe('# Example\n\n> Desc\n\n## Pages\n\n- [About](https://example.com/about/)\n');
  });

  it('reads page titles', () => {
    expect(pageSummary('<title>About &amp; more</title><meta name="description" content="Hi">')).toEqual({ title: 'About & more', description: 'Hi' });
  });

  it('escapes script breakouts in JSON-LD', () => {
    expect(serializeJsonLd({ a: '</script>' })).toBe('{"a":"\\u003c/script>"}');
  });
});
