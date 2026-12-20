// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// Published to GitHub Pages at https://adam-stott-dev.github.io/website-framework/ by .github/workflows/docs.yml.
export default defineConfig({
  site: 'https://adam-stott-dev.github.io',
  base: '/website-framework',
  integrations: [
    starlight({
      title: 'Website Framework',
      description: 'Build fast, cheap websites on Astro, AWS and Cloudflare.',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/adam-stott-dev/website-framework' }],
      editLink: { baseUrl: 'https://github.com/adam-stott-dev/website-framework/edit/main/docs/' },
      lastUpdated: true,
      sidebar: [
        { label: 'Getting started', items: [{ autogenerate: { directory: 'getting-started' } }] },
        { label: 'Guides', items: [{ autogenerate: { directory: 'guides' } }] },
        { label: 'Reference', items: [{ autogenerate: { directory: 'reference' } }] },
      ],
    }),
  ],
});
