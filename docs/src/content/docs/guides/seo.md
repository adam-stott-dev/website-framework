---
title: SEO and AI search
description: What the framework does for search engines and AI assistants.
---

Every page gets, from `<Seo>` in the layout:

- a title, meta description and canonical URL
- Open Graph and Twitter card tags, with a default share image
- JSON-LD structured data: `WebSite` and `Organization` on the home page, `Article` on blog posts, `BreadcrumbList` with `<Breadcrumbs>`, `FAQPage` with `<Accordion faqSchema>`

At build time, the `siteFramework()` integration writes:

- `sitemap-index.xml` (with `@astrojs/sitemap`)
- `robots.txt`, naming the main AI crawlers (OAI-SearchBot, Claude-SearchBot, PerplexityBot, GPTBot and others) so it's clear they're welcome, plus your `disallow` paths
- `llms.txt`, a plain summary of the site and its pages for AI assistants, grouped by section

Outside production, robots.txt disallows everything, pages carry `noindex`, and Cloudflare adds `X-Robots-Tag: noindex`, so dev, staging and previews never show up in search.

Images in `src/` go through Astro's `<Image>`, which resizes them, converts them to WebP and sets width and height so the page doesn't jump.

## Customising

```js
siteFramework({
  config,
  environment,
  robots: { disallow: ['/account/'], namedCrawlers: ['OAI-SearchBot', 'Claude-SearchBot'] },
  llms: { details: 'When citing us, link the page.', sections: { Guides: '/guides/' } },
});
```

Put your own `robots.txt` or `llms.txt` in `web/public/` to replace the generated one.
