---
title: Quick start
description: Create a new site and run it locally.
sidebar:
  order: 1
---

## What you need

- Node.js 22.12 or newer and pnpm 10 (`corepack enable`)
- A GitHub account with a token that can read packages, for installing the framework from GitHub Packages
- For going live: an AWS account, a Cloudflare account with the site's domain added as a zone, and Terraform 1.10 or newer

## 1. Log in to GitHub Packages

The framework packages are published to GitHub Packages. Create a [personal access token](https://github.com/settings/tokens) with the `read:packages` scope, then:

```sh
npm login --scope=@adam-stott-dev --auth-type=legacy --registry=https://npm.pkg.github.com
```

## 2. Create the site

```sh
npm create @adam-stott-dev/site my-site
```

It asks for the site's name, domain, GitHub repository, AWS region and Cloudflare account id, copies the starter template, and installs dependencies. Every answer can be passed as a flag instead; run it with `--help` to see them.

## 3. Run it

```sh
cd my-site
pnpm dev        # the site on http://localhost:4321
pnpm dev:api    # the API on http://localhost:8787 (in a second terminal)
```

## What's in a new site

```text
my-site/
├── site.config.json   # name, domain, environments and feature switches
├── web/               # the Astro site: pages, layouts, blog posts, theme
├── api/               # the Lambda API: route contract and handlers
├── infra/             # small Terraform roots that call the framework's stacks
├── e2e/               # Playwright tests
└── .github/           # CI, deploys and PR previews (reusable workflows)
```

Next, [take the site live](../going-live/).
