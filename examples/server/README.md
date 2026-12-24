# Server example

A site that renders its pages on request (`features.server` in `site.config.json`), used to test the framework's server mode end to end.

```sh
pnpm build                                  # from the repo root: builds the framework packages
pnpm --dir examples/server build            # builds the site and web/dist/lambda
pnpm --dir examples/server test:e2e         # runs that package and tests it
DEPLOY_ENV=prod pnpm --dir examples/server build
pnpm --dir examples/server test:lambda      # runs the package in AWS's Lambda image (arm64 with Docker)
```

The Playwright tests run a copy of `web/dist/lambda` outside the repo, so a dependency missing from the package fails them.
