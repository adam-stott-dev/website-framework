# @adam-stott-dev/create-site

## 0.3.0

### Minor Changes

- 8375ee9: Redirect extra hostnames, such as www, to the site. List them in `redirectHostnames` under an environment in site.config.json, and the shared stack creates their DNS records and a 301 redirect. New sites redirect www to the main domain.
