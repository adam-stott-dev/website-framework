---
'@adam-stott-dev/site-astro': minor
'@adam-stott-dev/site-infra': minor
---

Add the first part of server-rendered sites. With `features.server.enabled` in site.config.json, the Astro integration builds the site as a Node server and packages it for Lambda, and the site stack creates an arm64 function with the Lambda Web Adapter. Deploy workflows don't support it yet. Static sites are unchanged.
