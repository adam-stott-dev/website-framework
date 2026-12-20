---
title: Costs
description: What a site costs to run, and why it stays pay as you go.
---

The framework only uses services billed per use. There's no server, load balancer, NAT gateway, CloudFront distribution, Secrets Manager secret or customer-managed KMS key, all of which charge by the month whether or not anyone visits.

| Piece | Service | How it's billed |
| --- | --- | --- |
| Pages and assets | Amazon S3 | Per GB stored and per request. Cloudflare caches pages, so most visits never reach S3 |
| CDN, TLS, DNS, WAF, rate limit, Turnstile, Web Analytics | Cloudflare free plan | Free |
| API | API Gateway HTTP API + Lambda (arm64) | Per request and per GB-second. Lambda has a permanent free tier |
| Email | Amazon SES | Per email sent |
| Secrets | SSM Parameter Store (standard) | Free |
| Sign-in (optional) | Cognito Lite tier | Free up to 10,000 monthly active users |
| Data (optional) | DynamoDB on-demand | Per read and write, and per GB stored |
| Logs | CloudWatch Logs, 14-day retention | Per GB ingested |
| Alarms (optional) | CloudWatch | $0.10 per alarm per month, prod only by default |
| Uptime check (optional) | Lambda + EventBridge schedule | Per run, about 9,000 runs a month, inside the free tier |
| Search | Pagefind, built into the static files | Free, no server |
| Terraform state | S3 | A few KB |

For a small site this usually comes to well under a dollar a month, and much of it falls inside AWS's free tiers. Check current prices on the [Lambda](https://aws.amazon.com/lambda/pricing/), [API Gateway](https://aws.amazon.com/api-gateway/pricing/), [S3](https://aws.amazon.com/s3/pricing/), [SES](https://aws.amazon.com/ses/pricing/), [DynamoDB](https://aws.amazon.com/dynamodb/pricing/) and [Cognito](https://aws.amazon.com/cognito/pricing/) pricing pages.

## Keeping it that way

- API throttling caps runaway request rates (and so runaway bills) per environment.
- Cloudflare caches HTML as well as assets, so traffic spikes are served from the edge.
- The budget alert emails before spend surprises you.
- Site buckets keep no old file versions, since every site lives in git and a redeploy is the rollback. Previews expire after 30 days, and old Terraform state versions after 90.
- The uptime check runs every 5 minutes on 128 MB of arm64 Lambda, well inside the free tier.
