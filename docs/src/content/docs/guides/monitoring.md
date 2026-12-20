---
title: Monitoring and budgets
description: Alerts for errors and spend.
---

Set `features.monitoring.alarmEmail` to get:

- **CloudWatch alarms** (in the environments listed in `alarmsIn`, default prod) for Lambda errors, Lambda throttling and API 5xx responses, emailed through SNS. Each alarm costs $0.10 a month, so they're off in dev and staging by default.
- **A monthly AWS budget** of `monthlyBudgetUsd` that emails at 80% of actual spend and when the forecast passes 100%. The first budgets in an account are free. Budgets warn; they never switch anything off.

- **An uptime check** (in the environments listed in `uptimeIn`, default prod): a small scheduled Lambda loads each site's home page and `/health` on the API every 5 minutes. It emails once when something goes down and once when it recovers, not every 5 minutes. It keeps its last result in SSM Parameter Store, so it needs no database.

Confirm the SNS subscription email after the first deploy.

Frontend error tracking (such as Sentry) isn't built in yet. It's on the [roadmap](../../reference/roadmap/).

Logs: the function's logs and API access logs are kept for 14 days. Query them with CloudWatch Logs Insights, e.g. `fields @timestamp, message, requestId | filter level = "error"`.

Cost guards that are always on: API Gateway throttling (10 requests a second outside production, 100 in production), Cloudflare's rate limit on the paths in `features.security.rateLimitedPaths`, and the WAF rules. See [Security](../security/).
