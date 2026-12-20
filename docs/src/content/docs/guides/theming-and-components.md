---
title: Theming and components
description: Design tokens and accessible components.
---

## Re-theming

Styles are built on CSS custom properties in `@adam-stott-dev/site-astro/styles/tokens.css`: colours (light and dark), fonts, type scale, spacing, radii and shadows. Override any of them in `web/src/styles/theme.css`:

```css
:root {
  --color-brand: #a01919;
  --color-brand-strong: #7e1313;
  --font-display: 'Archivo', system-ui, sans-serif;
}
```

`base.css` sits in a `framework` cascade layer, so your own CSS always wins without fighting specificity.

## Components

Import from `@adam-stott-dev/site-astro/components/<Name>.astro`:

| Component | Use |
| --- | --- |
| `Seo` | Meta, Open Graph and JSON-LD (in `<head>`) |
| `SkipLink` | Keyboard users can skip the header |
| `Button` | A button, or a link styled as one with `href` |
| `Card` | A card; with `href` the whole card is one link |
| `Alert` | Info, success, warning or danger messages |
| `Accordion` | Questions and answers on `<details>`, optional FAQ schema |
| `Breadcrumbs` | Breadcrumb nav with structured data |
| `ContactForm` | The contact form |
| `Analytics` | Cloudflare Web Analytics or Umami |
| `CookieConsent` | The consent banner |

Each meets WCAG 2.1 AA: visible focus, labelled controls, errors announced to screen readers, and colours with AA contrast in light and dark mode. The starter site's Playwright tests run axe on every main page.
