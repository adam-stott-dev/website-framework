---
title: Contact form
description: How the built-in contact form works and how to change it.
---

The starter site's `/contact/` page uses `<ContactForm>` from `@adam-stott-dev/site-astro`. A submission:

1. is checked in the browser against the same Zod schema the API uses, with errors next to each field
2. gets a Cloudflare Turnstile token (free; most people never see a challenge)
3. is posted to the API's `/contact` route, where Cloudflare allows five posts per IP every ten seconds
4. is checked again on the server: schema, honeypot field, then the Turnstile token against Cloudflare
5. is emailed through SES from `fromEmail` to `toEmail`, with the visitor's address as Reply-To

Terraform creates the Turnstile widget, stores its secret in SSM, sets up SES with DKIM, SPF (custom MAIL FROM) and a monitoring-only DMARC record, and adds every DNS record in Cloudflare.

## Changing it

- Labels and messages: props on `<ContactForm>` (`submitLabel`, `successMessage`).
- More fields: extend `ContactRequest` in your own route file and pass your own handler, using `createContactHandler` as a starting point.
- Several recipients: comma-separate `toEmail`.
- Existing DMARC record: set `create_dmarc_record = false` on the `ses-domain` module.
