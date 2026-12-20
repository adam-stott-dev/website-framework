// @ts-check
import { defineConfig } from 'astro/config';
import { loadSiteConfig, resolveEnvironment, siteFramework } from '@adam-stott-dev/site-astro';

const config = loadSiteConfig(new URL('../site.config.json', import.meta.url));
// Where this build will be served: set by DEPLOY_ENV (dev, staging, prod, preview) in the pipeline.
const environment = resolveEnvironment(config);
const i18n = config.features?.i18n;

export default defineConfig({
  site: environment.siteUrl,
  base: environment.base,
  output: 'static',
  trailingSlash: 'always',
  build: {
    // /about/ is served from /about/index.html, which S3 website hosting resolves.
    format: 'directory',
  },
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  ...(i18n && i18n.locales.length > 1
    ? { i18n: { defaultLocale: i18n.defaultLocale, locales: i18n.locales, routing: { prefixDefaultLocale: false } } }
    : {}),
  integrations: [
    siteFramework({
      config,
      environment,
      robots: { disallow: ['/account/', '/auth/', '/search/', '/maintenance/'] },
      search: config.features?.search?.enabled !== false,
      llms: {
        sections: { 'Blog posts': '/blog/' },
        exclude: ['/account/', '/auth/', '/components/', '/search/', '/maintenance/', '/privacy/', '/cookies/'],
      },
    }),
  ],
  vite: {
    define: {
      'import.meta.env.PUBLIC_API_URL': JSON.stringify(environment.apiUrl),
      'import.meta.env.PUBLIC_DEPLOY_ENV': JSON.stringify(environment.name),
    },
  },
});
