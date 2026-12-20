---
title: Publishing packages
description: How framework releases are versioned and published.
---

The framework's packages are versioned with [Changesets](https://github.com/changesets/changesets) and published to GitHub Packages by the Release workflow.

1. Make a change, then run `pnpm changeset`, pick the packages and the kind of change (patch, minor, major) and describe it.
2. Commit the change and the changeset file, and push to `main`.
3. The Release workflow opens a "Version packages" pull request that bumps versions and updates changelogs.
4. Merge it: the workflow publishes the new versions and tags them.

Sites pick up new versions through Renovate. Each site has a Renovate workflow that runs daily and opens a PR as soon as a new framework version is published. Other dependencies are grouped into one PR a week. CI checks each PR before you merge.

Renovate needs a repository secret, `RENOVATE_TOKEN`: a fine-grained GitHub token for the site's repository with Contents, Pull requests, Issues and Workflows set to read and write. If the framework packages are private, the token also needs `read:packages`.

## Versioning with Changesets

When you change a package, run `pnpm changeset` and describe the change. On main, the Release workflow opens a "Version packages" PR that bumps versions and writes changelogs. Merging it publishes the new versions to GitHub Packages. All `@adam-stott-dev/*` packages are linked, so they move together.

## Publishing to npmjs.com instead

GitHub Packages needs a token even to install public packages. To make installs open to anyone:

1. Create the `@adam-stott-dev` scope on npmjs.com (or rename the packages to a scope you own).
2. Change `publishConfig.registry` in each package to `https://registry.npmjs.org`.
3. Set up [trusted publishing](https://docs.npmjs.com/trusted-publishers) for this repository and drop `registry-url` and `NODE_AUTH_TOKEN` from the Release workflow.
4. Remove the scope line from sites' `.npmrc`.

## Dependency updates in the framework repo

The framework repository runs Renovate on itself every Monday. Its PRs are approved and merged automatically by the `Renovate auto-merge` workflow, but only after CI passes on the PR's latest commit, including the unit tests, the builds, the Playwright end-to-end tests for the template and the showcase site, Lighthouse and Terraform validation. A PR that fails anything stays open for you to look at. Renovate rebases its PRs when main moves on, so each one is tested against the current main before it merges.

This needs two settings in the repository: the `RENOVATE_TOKEN` secret, which also does the merge so that the push to main triggers Release and Docs, and Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests".
