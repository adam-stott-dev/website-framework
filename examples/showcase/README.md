# Framework Showcase

An example site built from the template with every framework feature switched on. It's the framework's end-to-end test: CI builds it against the packages in this repository and runs its Playwright and Lighthouse tests on every change. It is never deployed.

What it adds to the starter template:

- `/components/`: every shared component on one page, checked with axe
- `/fr/`: a French home page, with `hreflang` links between the languages
- `/account/` and `/auth/callback/`: Cognito sign-in (PKCE) and private notes
- API routes `/me` and `/notes`, signed in and backed by DynamoDB
- cookie consent, Umami analytics, uptime checks in staging and prod, extra rate-limited paths and example redirects

```sh
# from the repository root
pnpm install
pnpm build:packages
pnpm build:showcase
pnpm --dir examples/showcase test          # API unit tests
pnpm --dir examples/showcase test:e2e      # Playwright, against the built site
pnpm --dir examples/showcase lighthouse
```

See the [example site docs](https://adam-stott-dev.github.io/website-framework/reference/example-site/).
