# Website Framework

Build new websites quickly on **Astro**, **AWS S3**, **Cloudflare**, **AWS Lambda** and **Terraform**, with deploys from GitHub Actions. Every site gets the same well-tested foundation, and hosting stays pay as you go: an idle site costs pennies and costs grow with traffic, with no fixed monthly fees.

📖 **Docs:** https://adam-stott-dev.github.io/website-framework/

```sh
npm create @adam-stott-dev/site my-site
cd my-site && pnpm dev
```

## What every site gets

- **Hosting:** static Astro pages in a private S3 bucket that only Cloudflare can read, with Cloudflare DNS, TLS, caching, WAF rules, a rate limit, a Content Security Policy and security headers on the free plan
- **API:** a typed Lambda behind an API Gateway HTTP API on its own domain. Routes are declared once with Zod; the backend validates against them and the frontend client is typed from them
- **Contact form:** SES email from your own domain (DKIM, SPF, DMARC), Cloudflare Turnstile and a honeypot against spam
- **SEO and AI search:** meta and Open Graph tags, JSON-LD, sitemap, robots.txt that welcomes AI crawlers, llms.txt, RSS and optimised images; non-production hosts are never indexed
- **Design:** design tokens with light and dark mode, and accessible components (Button, Card, Alert, Accordion, Breadcrumbs...)
- **Content:** a Markdown blog with a hook for any headless CMS, Pagefind search with no server, a 404 page, and privacy and cookie policy pages written from your config
- **Site switches:** maintenance mode and a `redirects.json` file, both applied by Cloudflare at the edge
- **Privacy:** cookieless analytics (Cloudflare Web Analytics or Umami) and an optional consent banner
- **Infrastructure:** Terraform modules with remote state and dev, staging and prod environments
- **Delivery:** GitHub Actions with AWS OIDC (no stored keys), PR previews, cache purge after deploy, approval-gated production releases
- **Quality:** Playwright tests with axe accessibility checks, Lighthouse CI, Terraform validation, Changesets for releases and Renovate update PRs in every site
- **Operations:** CloudWatch alarms, an uptime check every 5 minutes, a monthly AWS budget alert, structured logs
- **Optional modules:** Cognito sign-in, a DynamoDB table, multiple languages

## Repository layout

```text
packages/
  contract/      @adam-stott-dev/site-contract   route contracts and the typed client
  api/           @adam-stott-dev/site-api        Lambda toolkit
  astro/         @adam-stott-dev/site-astro      Astro integration, components and styles
  infra/         @adam-stott-dev/site-infra      Terraform modules and stacks
  create-site/   @adam-stott-dev/create-site     the CLI that copies template/
template/        the starter site that create-site copies
examples/
  showcase/      an example site with every feature on, used for end-to-end tests
  server/        an example site that renders pages on request
docs/            the Starlight documentation site
.github/workflows/
  ci.yml, release.yml, docs.yml                  this repo's own workflows
  site-ci.yml, site-deploy.yml, site-preview.yml reusable workflows that sites call
```

## Working on the framework

```sh
pnpm install
pnpm build          # packages, then the template site and docs
pnpm typecheck
pnpm test
pnpm dev            # the template site, using the local packages
pnpm dev:docs       # the docs
```

The template and the showcase site use the packages through the workspace, so changes show up in them straight away. CI builds and tests both against every change, including Playwright, Lighthouse and `terraform validate`.

Ideas waiting on a decision are on the [roadmap](docs/src/content/docs/reference/roadmap.md).

## Releasing

Run `pnpm changeset` to describe a change to a package and commit the file it writes. The Release workflow opens a "Version packages" PR; merging it publishes the packages to GitHub Packages. See [Publishing packages](docs/src/content/docs/reference/publishing.md).

## Costs

Everything is billed per use. See [Costs](docs/src/content/docs/reference/costs.md) for the breakdown and the guards that keep it low.
