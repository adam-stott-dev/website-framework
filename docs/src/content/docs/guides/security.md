---
title: Security headers and rate limiting
description: The Content Security Policy, security headers, WAF and rate limits every site gets.
---

All of this runs on Cloudflare's free plan and API Gateway, so none of it adds a monthly fee.

## Security headers

The shared stack adds these headers to every page through a Cloudflare response header rule:

- `Content-Security-Policy` (see below)
- `Strict-Transport-Security` (HSTS)
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`, which switches off the camera, microphone, location and similar features
- `X-Robots-Tag: noindex` on dev, staging and previews, so search engines only see production

## Content Security Policy

The policy is generated from `site.config.json`, so it allows exactly what the site's features need: the site itself, its API hostnames, Turnstile when the contact form is on, and Cloudflare Web Analytics or Umami when analytics is on. Pagefind needs `'wasm-unsafe-eval'`, so that's included too.

To allow another source, such as an embedded video or a font host, add it to `features.security.cspExtraSources`:

```json
"security": {
  "cspExtraSources": {
    "frame": ["https://www.youtube-nocookie.com"],
    "font": ["https://fonts.gstatic.com"]
  }
}
```

The keys are `script`, `style`, `img`, `font`, `connect` and `frame`. To write the whole policy yourself, set `contentSecurityPolicy` to it. To leave the header off, set it to `"off"`.

After a change, apply the shared stack (`pnpm tf shared apply`). The stack prints the policy it set as the `content_security_policy` output.

## Rate limiting

There are two layers:

1. **API Gateway throttling** on every API: 10 requests a second outside production, 100 in production. This caps how fast a runaway client can run up the Lambda bill.
2. **A Cloudflare rate limiting rule** on the API paths in `features.security.rateLimitedPaths` (default `["/contact"]`). Each visitor IP can make `rateLimitPerTenSeconds` requests (default 5) in 10 seconds, then is blocked for 10 seconds.

The free plan allows one rate limiting rule per zone that matches on path only, with a 10 second window, so the rule covers every environment of the site. For longer windows or more rules you'd need a paid Cloudflare plan.

## The origin secret

A server-rendered site's API Gateway address is reachable from the internet, so the server only answers requests that carry a secret header Cloudflare adds. Anything else gets a 403 before the site runs. API Gateway can't check the header itself, so a refused request still costs one very short Lambda run, and the `requestsPerSecond` limit covers those too.

Terraform makes two secrets for each environment and keeps them in SSM. Cloudflare sends one and the server accepts both. To replace the one in use without refusing any visitors:

1. Set `features.server.originSecret` to `"b"` and apply the shared stack.
2. Replace the old one: `pnpm tf shared apply -replace='module.shared.random_password.origin["prod-a"]'`.

Next time, go from `b` to `a`. Running copies of the server pick up a new secret within a minute of first seeing it.

## WAF rules

Custom WAF rules block requests that a static site never needs: methods other than `GET` and `HEAD` on static site hostnames, and common probe paths such as `/wp-admin`, `/.env` and `/.git`.
