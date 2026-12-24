---
title: Configuration
description: Every setting in site.config.json.
---

`site.config.json` is the single source of truth for a site. Astro, Terraform, the deploy workflows and the create-site CLI all read it. Editors that understand JSON Schema autocomplete it from `@adam-stott-dev/site-infra/site.config.schema.json`.

| Key | What it does |
| --- | --- |
| `name`, `description` | Used in titles, meta tags, structured data, llms.txt and emails |
| `slug` | Short id used to name AWS resources (`<slug>-prod-api`) |
| `domain` | The Cloudflare zone |
| `locale` | e.g. `en_GB`, for `og:locale`, `<html lang>` and dates |
| `github.repository` | The `owner/repo` allowed to assume the deploy roles |
| `aws.region`, `aws.stateBucket` | Where everything lives and where Terraform state goes |
| `cloudflare.accountId` | For Turnstile and Web Analytics |
| `environments.<env>` | `siteHostname` and `apiHostname` for each of dev, staging and prod. A server-rendered site that serves its own API routes can leave `apiHostname` out |
| `legal` | `operator`, `contactEmail`, `postalAddress`, `jurisdiction`, `lastUpdated`: fills the privacy and cookie policy pages. See [Site features](../site-features/#privacy-and-cookie-policies) |

## Feature switches

| Feature | Default | Notes |
| --- | --- | --- |
| `contactForm` | on | `toEmail` receives messages, `fromEmail` must be on `domain`. See [Contact form](../contact-form/) |
| `analytics.provider` | `cloudflare` | `cloudflare`, `umami` (set `umamiWebsiteId`) or `none` |
| `cookieConsent` | off | Shows the consent banner. Only needed if you add cookies |
| `previews` | on | PR previews on `hostname`, e.g. `preview.example.com/pr-12/` |
| `search` | on | Pagefind search at `/search/`. See [Site features](../site-features/#search) |
| `maintenance` | off | `environments` that show the maintenance page. See [Site features](../site-features/#maintenance-mode) |
| `security` | on | `rateLimitedPaths`, `rateLimitPerTenSeconds`, `contentSecurityPolicy`, `cspExtraSources`. See [Security](../security/) |
| `monitoring` | budget only | `alarmEmail`, `alarmsIn` (default `["prod"]`), `uptimeIn` (default `["prod"]`), `monthlyBudgetUsd` |
| `auth` | off | Cognito sign-in. See [API](../api/#signed-in-users) |
| `database` | off | A DynamoDB table. See [API](../api/#storing-data) |
| `server` | off | Renders pages on request in Lambda. See [Server output](#server-output) |
| `i18n` | `en` only | List more `locales` to turn on Astro's i18n routing |

Hostnames should stay one level below the domain (`api-dev.example.com`, not `api.dev.example.com`): Cloudflare's free certificate covers only one level of subdomain.

## Server output

Static sites don't need any of this. Setting `features.server.enabled` to `true` makes the framework build the site as a Node server and package it for Lambda in `web/dist/lambda`. The site also needs the adapter: `pnpm --filter @site/web add @astrojs/node`.

:::caution
Server mode is being built in stages. Pages aren't cached at Cloudflare yet, so every visit runs the function, and pull request previews are switched off.
:::

| Setting | Default | Notes |
| --- | --- | --- |
| `memoryMb` | `1024` | More memory also means more CPU |
| `timeoutSeconds` | `15` | At most 30, which is when API Gateway gives up |
| `reservedConcurrency` | none | Most copies that may run at once. AWS keeps 100 of an account's concurrency unreserved, so a new account may not be able to set it |
| `requestsPerSecond` | `25` | Above this, API Gateway answers 429. Other environments get at most 10 |
| `burst` | `50` | How far a short spike may go above that. Other environments get at most 20 |
| `originSecret` | `a` | Which origin secret Cloudflare sends. See [Security](../security/#the-origin-secret) |

- Pages render on request unless they set `export const prerender = true`.
- A `robots.txt` or `llms.txt` route in `src/pages` replaces the generated file.
- Astro sessions are off unless you set a session driver, because a function's own files are read-only.
- `examples/server` in the framework repo is a small working site.
