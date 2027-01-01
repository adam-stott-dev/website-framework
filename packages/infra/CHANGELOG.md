# @adam-stott-dev/site-infra

## 0.3.0

### Minor Changes

- 8375ee9: Redirect extra hostnames, such as www, to the site. List them in `redirectHostnames` under an environment in site.config.json, and the shared stack creates their DNS records and a 301 redirect. New sites redirect www to the main domain.

## 0.2.0

### Minor Changes

- dc2623b: Add the first part of server-rendered sites. With `features.server.enabled` in site.config.json, the Astro integration builds the site as a Node server and packages it for Lambda, and the site stack creates an arm64 function with the Lambda Web Adapter. Deploy workflows don't support it yet. Static sites are unchanged.
