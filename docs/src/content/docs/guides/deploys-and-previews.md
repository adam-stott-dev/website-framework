---
title: Deploys and previews
description: How a change gets from a pull request to production.
---

| Event | What happens |
| --- | --- |
| Pull request | CI runs type checks, unit tests, the build, Playwright with axe, Lighthouse and Terraform checks. The Preview workflow publishes `https://preview.<domain>/pr-<n>/` and comments the link |
| Merge to `main` | Deploy to dev, then staging |
| Tag `v*` | Deploy to production (after approval, if `prod` has required reviewers) |
| PR closed | The preview is deleted |

Each deploy:

1. builds the API bundle
2. applies the shared Terraform stack, then the environment's stack
3. builds the site with that environment's settings (API URL, Turnstile key, analytics token)
4. uploads to S3: hashed assets cached for a year, HTML cached at Cloudflare's edge for a day and always revalidated by browsers
5. purges the hostname from Cloudflare's cache
6. checks the site and `/health` respond

For a [server-rendered site](../configuration/#server-output), step 4 uploads the assets without deleting any, then publishes a new version of the site's function, starts it once to check it works, and moves the `live` alias to it. Files that are gone from the site are removed from S3 after that. A last check makes sure the server refuses requests that skip Cloudflare.

To roll back, move the alias to the previous version. Each deploy's summary has the exact command. A change to the function's settings or environment variables only reaches visitors with the next deploy, because the alias points at a fixed version.

AWS access uses GitHub's OIDC token, so no AWS keys are stored anywhere. Each environment's role can only be assumed by jobs running in the matching GitHub Environment.

The workflows live in the framework repo and sites call them, so improvements reach every site. Pin `@main` to a tag in your site's workflows to take changes on your own schedule.

Previews use the dev API and are never indexed. Objects in the preview bucket expire after 30 days.
