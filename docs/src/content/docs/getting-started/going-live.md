---
title: Going live
description: Bootstrap AWS, connect GitHub and Cloudflare, and deploy.
sidebar:
  order: 2
---

Deploys run from GitHub Actions. You set things up once by hand; after that, pushing to `main` deploys.

## 1. Check site.config.json

Make sure `domain` is a zone in your Cloudflare account, `cloudflare.accountId` is your account id (Cloudflare dashboard → the zone's overview page), and `github.repository` is the repository that will deploy the site. See [Configuration](../../guides/configuration/).

## 2. Bootstrap AWS (once per site)

With admin AWS credentials in your shell:

```sh
cd infra/bootstrap
terraform init
terraform apply
```

This creates the Terraform state bucket and one GitHub deploy role per environment. If the AWS account already has a GitHub OIDC provider (from another site), add `-var create_oidc_provider=false`.

Note the `deploy_role_arns` output. Optionally move the bootstrap state into the new bucket: uncomment the `backend "s3"` block in `infra/bootstrap/main.tf` and run `terraform init -migrate-state`.

## 3. Create a Cloudflare API token

Cloudflare dashboard → My Profile → API Tokens → Create Token → Custom token, with:

| Scope | Permission |
| --- | --- |
| Zone → DNS | Edit |
| Zone → Zone Settings | Edit |
| Zone → Config Rules, Cache Rules, Transform Rules, Single Redirect, Zone WAF | Edit |
| Zone → Cloud Connector | Edit (only for server-rendered sites) |
| Zone → Cache Purge | Purge |
| Account → Turnstile | Edit |
| Account → Account Analytics (Web Analytics) | Edit |

Limit it to the site's zone and your account.

## 4. Set up GitHub

In the site's repository, Settings → Environments, create `dev`, `staging` and `prod`. In each:

- add the variable `AWS_ROLE_ARN` with that environment's role from step 2
- add the secret `CLOUDFLARE_API_TOKEN` (or add it once as a repository secret)

Add required reviewers to `prod` so each production release waits for approval.

## 5. Deploy

Push to `main`. The Deploy workflow deploys dev, then staging. To release to production, tag a version:

```sh
git tag v1.0.0 && git push --tags
```

Or run the Deploy workflow by hand and pick an environment.

## 6. Confirm email sending

The first deploy creates the SES identity for your domain and sends a verification email to the contact form's `toEmail`. Click the link in it. New AWS accounts are in the SES sandbox, which is fine for the contact form because it only sends to that verified address. Request production access in the SES console if you add email that goes to visitors.
