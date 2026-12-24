---
'@adam-stott-dev/site-astro': minor
'@adam-stott-dev/site-infra': minor
---

Route visitors to server-rendered sites. Pages go through a throttled API Gateway on the site's own hostname, assets come from S3 through a Cloudflare Cloud Connector rule, and the server refuses requests without the secret header Cloudflare adds. The deploy workflow uploads assets before it switches the function. `apiHostname` is now optional.

To turn server mode on in an existing site, copy `infra/shared/main.tf` and `infra/site/main.tf` from the template again for the new input and outputs, and add the Cloud Connector permission to the Cloudflare token. Static sites need no change.
