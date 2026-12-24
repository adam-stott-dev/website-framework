---
title: Architecture
description: How the pieces fit together.
---

```text
                 visitors
                    │ HTTPS
         ┌──────────▼───────────┐
         │      Cloudflare       │  DNS · TLS · WAF · cache · rate limit
         │  (free plan, proxied) │  security headers · Turnstile · analytics
         └──────┬─────────┬──────┘
   example.com  │         │  api.example.com
                │         │
     ┌──────────▼──┐   ┌──▼──────────────────────┐
     │  S3 website │   │ API Gateway (HTTP API)  │  custom domain, ACM cert,
     │   bucket    │   │  throttled, CORS        │  execute-api URL disabled
     │ (Cloudflare │   └──┬──────────────────────┘
     │   IPs only) │      │
     └─────────────┘   ┌──▼─────────┐   SES (email)   SSM (secrets)
                       │   Lambda   │── Cognito (optional)
                       │ (Node, ARM)│── DynamoDB (optional)
                       └────────────┘
```

For a server-rendered site (`features.server`), the site's hostname points at API Gateway instead:

```text
   example.com ── Cloudflare ─┬─ /_astro/*, web/public files ── S3 website bucket
                              │    (Cloud Connector rule)
                              └─ everything else ── API Gateway ── Lambda (Astro server)
                                   (+ secret header)  (throttled)    (checks the secret)
```

## Terraform stacks

| Stack | Applied | Contains |
| --- | --- | --- |
| `bootstrap` | once, by hand | State bucket, GitHub OIDC deploy roles |
| `shared` | every deploy | Cloudflare zone settings and rules, SES domain, Turnstile, Web Analytics, budget |
| `site` | every deploy, per environment | Site bucket and DNS, API, optional Cognito, DynamoDB and alarms; previews in dev |

Cloudflare allows one ruleset per phase in a zone, so the rules for every environment live in the shared stack together.

## Packages

| Package | Contents |
| --- | --- |
| `@adam-stott-dev/site-contract` | `defineRoutes`, shared schemas, the typed fetch client |
| `@adam-stott-dev/site-api` | Lambda router, errors, logger, SSM secrets, Turnstile, contact handler, Cognito auth, local server, bundler |
| `@adam-stott-dev/site-astro` | Astro integration (sitemap, robots.txt, llms.txt), components, design tokens, browser helpers, CMS loader |
| `@adam-stott-dev/site-infra` | Terraform modules and stacks, and the site.config JSON schema |
| `@adam-stott-dev/create-site` | The CLI and starter template |
