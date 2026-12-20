---
title: Site features
description: Search, the 404 page, maintenance mode, redirects and the privacy and cookie policies.
---

## Search

`features.search.enabled` adds a search page at `/search/`, built with [Pagefind](https://pagefind.app/). At build time Pagefind indexes every page and writes a small index next to the site's files. The browser loads only the parts of the index it needs, so search works with no server and costs nothing.

Pages are indexed when they use `BaseLayout`. Pass `searchable={false}` to leave a page out. Use the `Search` component from `@adam-stott-dev/site-astro/components/Search.astro` to put a search box anywhere. Links such as `/search/?q=pricing` open with results already showing.

Search needs a build: in `pnpm dev` the search page explains that it works after `pnpm build`.

## The 404 page

`src/pages/404.astro` becomes `404.html`, which S3 serves with a 404 status for any unknown path. It offers search and links to the main pages. Edit it like any other page.

## Maintenance mode

To show a maintenance page instead of the site, list the environments in `features.maintenance.environments` and apply the shared stack:

```json
"maintenance": { "environments": ["prod"] }
```

```sh
pnpm tf shared apply
```

A Cloudflare redirect rule then sends every visitor to `/maintenance/` with a temporary (302) redirect, so search engines keep the real pages. Images, styles and scripts still load. Set the list back to `[]` and apply again to bring the site back. The API keeps running.

Edit the wording in `src/pages/maintenance.astro`.

## Redirects

List redirects in `redirects.json` at the root of the site:

```json
{
  "redirects": [
    { "from": "/old-page/", "to": "/new-page/" },
    { "from": "/news/*", "to": "/blog/${1}", "status": 301 }
  ]
}
```

The shared stack turns them into Cloudflare redirect rules, so they run at the edge before anything reaches S3. A `*` at the end of `from` matches the rest of the path, and `${1}` puts it into `to`. `status` defaults to 301 (permanent). They apply on every environment's hostname. This is useful when you move an old site onto the framework.

The free Cloudflare plan allows 10 dynamic redirect rules per zone, and maintenance mode uses one when it's on. For hundreds of redirects, use Cloudflare's Bulk Redirects instead.

## Privacy and cookie policies

New sites have `/privacy/` and `/cookies/` pages written from `legal` in `site.config.json`:

```json
"legal": {
  "operator": "Example Ltd",
  "contactEmail": "privacy@example.com",
  "postalAddress": "1 Example Street, London",
  "jurisdiction": "the United Kingdom",
  "lastUpdated": "2026-12-20"
}
```

They describe what the framework actually does: what the contact form collects and where it goes, how long logs are kept, cookieless analytics, Turnstile, Cloudflare's security processing and, when sign-in is on, Cognito. They change with your feature switches.

They're a starting point, not legal advice. Read them, adjust them to your business, and get them checked if you handle anything sensitive.
