---
'@adam-stott-dev/site-astro': minor
'@adam-stott-dev/site-infra': minor
'@adam-stott-dev/create-site': minor
---

Redirect extra hostnames, such as www, to the site. List them in `redirectHostnames` under an environment in site.config.json, and the shared stack creates their DNS records and a 301 redirect. New sites redirect www to the main domain.
