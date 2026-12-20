---
title: Example site
description: The showcase site in the repository, with every feature switched on.
---

`examples/showcase` is a full site built from the template with every feature switched on: the contact form, search, cookie consent, Umami analytics, sign-in with Cognito, a DynamoDB table, French and English pages, extra rate-limited paths, redirects and uptime checks.

It uses the framework packages straight from the workspace, so it tests the packages as they are now, before they're published. CI builds it and runs its Playwright and Lighthouse tests on every push and pull request.

What it adds to the template:

- `/components/`: every shared component on one page, checked for accessibility
- `/fr/`: a French home page with `hreflang` links between the languages
- `/account/` and `/auth/callback/`: Cognito sign-in and private notes, using `cognitoAuth` from `@adam-stott-dev/site-astro/client`
- signed-in API routes, `/me` and `/notes`, that store notes in DynamoDB

Run it locally:

```sh
pnpm install
pnpm build:packages
pnpm --dir examples/showcase build
pnpm --dir examples/showcase test:e2e
```

It's never deployed. Its Terraform is checked with `terraform validate` in CI so the module wiring for every feature stays correct.
