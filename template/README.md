# Example Site

Built with the [website framework](https://github.com/adam-stott-dev/website-framework): Astro on S3 behind Cloudflare, a Lambda API, Terraform and GitHub Actions. Full docs: https://adam-stott-dev.github.io/website-framework/

## Develop

```sh
pnpm install
pnpm dev          # site on http://localhost:4321
pnpm dev:api      # API on http://localhost:8787
pnpm test         # API unit tests
pnpm build && pnpm test:e2e   # Playwright tests against the built site
```

| Where | What |
| --- | --- |
| `site.config.json` | Name, domain, environments and feature switches |
| `web/src/pages/` | Pages: each file is a route |
| `web/src/content/blog/` | Blog posts in Markdown |
| `web/src/styles/theme.css` | Brand colours and fonts (design tokens) |
| `api/src/routes.ts` | The API contract; handlers in `api/src/routes/` and `api/src/handler.ts` |
| `infra/` | Terraform roots calling the framework's stacks |

## Going live

1. Check `domain`, `cloudflare.accountId` and `github.repository` in `site.config.json`.
2. Bootstrap AWS once, with admin credentials: `cd infra/bootstrap && terraform init && terraform apply`. Note the `deploy_role_arns` output.
3. Create a Cloudflare API token for the zone and account (DNS, Zone Settings, Config/Cache/Transform Rules, Zone WAF, Cache Purge, Single Redirect, Turnstile, Web Analytics: edit).
4. In GitHub → Settings → Environments, create `dev`, `staging` and `prod`. In each, add the variable `AWS_ROLE_ARN` (from step 2) and the secret `CLOUDFLARE_API_TOKEN`. Add required reviewers to `prod`.
5. Push to `main` to deploy dev and staging. Tag `v1.0.0` to release to production.
6. Click the SES verification email sent to the contact form's address.
7. For dependency updates, add a repository secret `RENOVATE_TOKEN` (see `.github/workflows/renovate.yml`).

## Everyday switches

- **Redirects:** add them to `redirects.json`, then `pnpm tf shared apply`.
- **Maintenance mode:** set `features.maintenance.environments` to e.g. `["prod"]`, then `pnpm tf shared apply`. Set it back to `[]` to finish.
- **Privacy and cookie pages:** fill in `legal` in `site.config.json` and read `web/src/pages/privacy.astro` and `cookies.astro` before going live.

See [Going live](https://adam-stott-dev.github.io/website-framework/getting-started/going-live/) for the details.
