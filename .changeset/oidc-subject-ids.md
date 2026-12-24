---
'@adam-stott-dev/site-infra': patch
---

Deploy roles now accept GitHub's new OIDC subject format, used by repositories created, renamed or transferred after 15 July 2026. The roles also check the exact repository and environment. If a site's roles already exist, re-run its bootstrap stack to update them.
