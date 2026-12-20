---
title: Roadmap
description: Ideas that are agreed in principle but still need a decision.
---

## To discuss

- **Frontend error tracking.** Catch JavaScript errors in visitors' browsers. Sentry's free tier is the obvious option. Others to compare include Cloudflare's free browser insights, a small error-reporting route on the site's own API with CloudWatch, and self-hosted options. The choice should stay free or pay as you go.

## Not chosen yet

- RSS feeds as a separate feature (blogs already have one)
- Newsletter signup that reuses the contact form's Lambda and SES
- A teardown command for retired sites
