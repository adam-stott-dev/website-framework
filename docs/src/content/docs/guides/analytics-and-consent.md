---
title: Analytics and cookie consent
description: Privacy-friendly analytics, and a consent banner for anything else.
---

## Analytics

Set `features.analytics.provider`:

- **`cloudflare`**: Cloudflare Web Analytics. Free, cookieless, no personal data. Terraform creates it and the deploy passes its token to the build.
- **`umami`**: [Umami](https://umami.is), cookieless, with custom events. Set `umamiWebsiteId`. Query strings are trimmed to campaign tags before sending.
- **`none`**

Analytics only load in production. Send custom events (Umami) with:

```ts
import { track } from '@adam-stott-dev/site-astro/client';
track('signup', { plan: 'free' });
```

## Cookie consent

Both analytics options are cookieless, so they need no banner. If you add something that sets cookies, such as ads or a marketing pixel, turn on `features.cookieConsent` and load it through `onConsent`:

```ts
import { onConsent } from '@adam-stott-dev/site-astro/client';
onConsent('marketing', () => loadPixel());
```

Choices are stored in localStorage. The footer gets a "Cookie settings" link that reopens the banner.
