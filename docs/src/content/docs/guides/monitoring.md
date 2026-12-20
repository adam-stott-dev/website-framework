---
title: Monitoring and budgets
description: Alerts for errors and spend.
---

Set `features.monitoring.alarmEmail` to get:

- **CloudWatch alarms** (in the environments listed in `alarmsIn`, default prod) for Lambda errors, Lambda throttling and API 5xx responses, emailed through SNS. Each alarm costs $0.10 a month, so they're off in dev and staging by default.
- **A monthly AWS budget** of `monthlyBudgetUsd` that emails at 80% of actual spend and when the forecast passes 100%. The first budgets in an account are free. Budgets warn; they never switch anything off.

Confirm the SNS subscription email after the first deploy.

Logs: the function's logs and API access logs are kept for 14 days. Query them with CloudWatch Logs Insights, e.g. `fields @timestamp, message, requestId | filter level = "error"`.

Cost guards that are always on: API Gateway throttling (10 requests a second outside production, 100 in production), Cloudflare's rate limit on `/contact`, and the WAF rules.
