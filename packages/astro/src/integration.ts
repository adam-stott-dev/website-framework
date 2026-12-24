import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sitemap from '@astrojs/sitemap';
import type { AstroIntegration } from 'astro';
import type { ResolvedEnvironment, SiteConfig } from './config.ts';
import { llmsTxt, pageSummary, type LlmsPage } from './llms.ts';
import { robotsTxt } from './robots.ts';
import { serverModeConfig, serverPackager } from './server-build.ts';

export interface SiteFrameworkOptions {
  config: SiteConfig;
  environment: ResolvedEnvironment;
  robots?: {
    /** Paths crawlers should skip, e.g. ['/account', '/search']. */
    disallow?: string[];
    /** Override the AI crawlers named in robots.txt, or false to name none. */
    namedCrawlers?: string[] | false;
  };
  /** Settings for the generated /llms.txt, or false to skip it. */
  llms?:
    | false
    | {
        details?: string;
        /** Group pages under headings by path prefix, e.g. { 'Blog posts': '/blog/' }. Other pages go under "Pages". */
        sections?: Record<string, string>;
        /** Paths to leave out. 404 pages are always left out. */
        exclude?: string[];
      };
  /** Options passed to @astrojs/sitemap, or false to skip the sitemap. */
  sitemap?: false | Parameters<typeof sitemap>[0];
  /**
   * Build a Pagefind search index into /pagefind/ after the build (default true).
   * Pages are indexed from the element marked data-pagefind-body; see <Search>.
   */
  search?: boolean;
}

/**
 * Adds the framework's build-time SEO to an Astro site: a sitemap, a
 * robots.txt that welcomes search and AI crawlers (and blocks everything
 * outside production), and an llms.txt built from the pages' titles and
 * descriptions. A robots.txt or llms.txt in public/ wins over the generated one,
 * and so does a route of the same name in src/pages.
 *
 * With features.server on in site.config.json, it also switches the site to
 * server output and packages the build for Lambda in dist/lambda.
 */
export function siteFramework(options: SiteFrameworkOptions): AstroIntegration {
  const { config, environment } = options;
  const serverMode = config.features?.server?.enabled === true;
  let routePatterns = new Set<string>();

  return {
    name: '@adam-stott-dev/site-astro',
    hooks: {
      'astro:config:setup': async ({ updateConfig, config: astroConfig }) => {
        if (serverMode) updateConfig(await serverModeConfig(astroConfig, environment));
        if (options.sitemap !== false) {
          updateConfig({
            integrations: [
              sitemap({
                filter: (page) => !/\/404\/?$/.test(page),
                ...options.sitemap,
              }),
            ],
          });
        }
        // Last, so the package includes the files the integrations above write.
        if (serverMode) updateConfig({ integrations: [serverPackager()] });
      },

      'astro:routes:resolved': ({ routes }) => {
        routePatterns = new Set(routes.map((route) => route.pattern));
      },

      'astro:build:done': async ({ dir, pages, logger }) => {
        const out = (file: string) => fileURLToPath(new URL(file, dir));
        const siteRoot = new URL(environment.base, environment.siteUrl);

        if (!existsSync(out('robots.txt')) && !routePatterns.has('/robots.txt')) {
          await writeFile(
            out('robots.txt'),
            robotsTxt({
              siteUrl: siteRoot.href,
              indexable: environment.indexable,
              disallow: options.robots?.disallow,
              namedCrawlers: options.robots?.namedCrawlers,
              sitemap: options.sitemap !== false,
            }),
          );
          logger.info(`robots.txt written (${environment.indexable ? 'indexable' : 'noindex'})`);
        }

        if (options.llms !== false && !existsSync(out('llms.txt')) && !routePatterns.has('/llms.txt')) {
          const sections = options.llms?.sections ?? {};
          const exclude = options.llms?.exclude ?? [];
          const grouped: Record<string, LlmsPage[]> = { Pages: [] };
          for (const heading of Object.keys(sections)) grouped[heading] = [];

          for (const { pathname } of [...pages].sort((a, b) => a.pathname.localeCompare(b.pathname))) {
            const path = `/${pathname}`.replace(/\/+/g, '/');
            if (/^\/?404\/?$/.test(pathname) || exclude.some((e) => path.startsWith(e))) continue;
            const file = out(`${pathname ? `${pathname.replace(/\/$/, '')}/` : ''}index.html`);
            if (!existsSync(file)) continue;
            const summary = pageSummary(await readFile(file, 'utf8'));
            const heading = Object.entries(sections).find(([, prefix]) => path.startsWith(prefix))?.[0] ?? 'Pages';
            grouped[heading]!.push({
              title: summary.title ?? path,
              url: new URL(path.replace(/^\//, ''), siteRoot).href,
              description: summary.description,
            });
          }

          await writeFile(
            out('llms.txt'),
            llmsTxt({ name: config.name, description: config.description, details: options.llms?.details, sections: grouped }),
          );
          logger.info('llms.txt written');
        }

        // A server site with no prerendered pages has nothing for Pagefind to index.
        if (options.search !== false && !(serverMode && pages.length === 0)) {
          // Static search: Pagefind indexes the built HTML into small files the
          // browser fetches on demand, so search needs no server or service.
          const pagefind = await import('pagefind');
          const { index, errors } = await pagefind.createIndex({});
          if (!index) throw new Error(`Pagefind failed: ${errors.join(', ')}`);
          const { page_count } = await index.addDirectory({ path: fileURLToPath(dir) });
          await index.writeFiles({ outputPath: out('pagefind') });
          await pagefind.close();
          logger.info(`Search index built (${page_count} pages)`);
        }
      },
    },
  };
}
