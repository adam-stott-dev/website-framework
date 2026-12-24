// @ts-check
import { defineConfig } from 'astro/config';
import { loadSiteConfig, resolveEnvironment, siteFramework } from '@adam-stott-dev/site-astro';

const config = loadSiteConfig(new URL('../site.config.json', import.meta.url));
const environment = resolveEnvironment(config);

// features.server in site.config.json makes siteFramework set the server output and adapter.
export default defineConfig({
  site: environment.siteUrl,
  trailingSlash: 'never',
  integrations: [siteFramework({ config, environment, search: false })],
  vite: {
    define: {
      'import.meta.env.PUBLIC_DEPLOY_ENV': JSON.stringify(environment.name),
    },
  },
});
