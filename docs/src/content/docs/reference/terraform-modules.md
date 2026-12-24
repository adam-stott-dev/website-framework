---
title: Terraform modules
description: The building blocks in @adam-stott-dev/site-infra.
---

Sites use the three stacks, but every module can be used on its own from `node_modules/@adam-stott-dev/site-infra/modules/<name>`.

| Module | Creates |
| --- | --- |
| `state-backend` | Versioned, encrypted, private S3 bucket for state (S3 native locking, no DynamoDB) |
| `github-oidc` | GitHub OIDC provider and a deploy role per environment |
| `static-site` | S3 website bucket readable only from Cloudflare's IPs, versioning and lifecycle |
| `site-dns` | A proxied Cloudflare record |
| `cloudflare-zone` | TLS settings, origin SSL, cache rules, security headers, noindex for non-prod, WAF rules, rate limit |
| `lambda-api` | Lambda, IAM, logs, HTTP API, throttling, ACM certificate, custom domain and DNS |
| `server-function` | arm64 Lambda with the Web Adapter that runs a server-rendered site (`features.server`), IAM, logs |
| `ses-domain` | SES domain identity, DKIM, MAIL FROM, DMARC, verified recipients |
| `turnstile` | Turnstile widget with its secret in SSM |
| `web-analytics` | Cloudflare Web Analytics site |
| `monitoring` | SNS topic and email alarms for the API |
| `budget` | Monthly AWS budget with email alerts |
| `cognito-auth` | Cognito user pool (Lite), web client with PKCE, hosted sign-in domain |
| `dynamodb-table` | On-demand table with TTL |

Run any stack locally with `pnpm tf shared plan` or `pnpm tf site dev plan` (needs AWS credentials and `CLOUDFLARE_API_TOKEN`).
