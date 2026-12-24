mock_provider "cloudflare" {}

variables {
  zone_id             = "0123456789abcdef0123456789abcdef"
  site_hostnames      = ["dev.example.com", "example.com"]
  api_hostnames       = ["api.example.com"]
  indexable_hostnames = ["example.com"]
}

run "static_sites" {
  command = plan

  assert {
    condition     = cloudflare_ruleset.config.rules[0].expression == "(http.host in {\"dev.example.com\" \"example.com\"})"
    error_message = "Every static hostname needs the S3 origin SSL mode."
  }
  assert {
    condition     = [for r in cloudflare_ruleset.cache.rules : r.ref] == ["cache_static_sites", "bypass_api"]
    error_message = "Static sites keep their two cache rules."
  }
  assert {
    condition     = [for r in cloudflare_ruleset.waf.rules : r.ref] == ["static_methods", "probe_paths"]
    error_message = "Static sites keep their two WAF rules."
  }
  assert {
    condition     = length(cloudflare_cloud_connector_rules.assets) + length(cloudflare_ruleset.origin_secret) == 0
    error_message = "Static sites need no server rules."
  }
}

run "server_sites" {
  command = plan

  variables {
    api_hostnames      = []
    server_sites       = { for h in ["dev.example.com", "example.com"] : h => { asset_host = "${h}.s3-website.eu-west-2.amazonaws.com" } }
    server_asset_paths = ["/_astro/", "/favicon.svg"]
    origin_secrets     = { "dev.example.com" = "dev-secret", "example.com" = "prod-secret" }
  }

  assert {
    condition     = length(cloudflare_ruleset.config.rules) == 0 && length(cloudflare_ruleset.cache.rules) == 0
    error_message = "Server-rendered hosts must not get the static origin or caching rules."
  }
  assert {
    condition     = [for r in cloudflare_ruleset.waf.rules : r.ref] == ["probe_paths"]
    error_message = "Server-rendered hosts must accept POST."
  }
  assert {
    condition     = cloudflare_cloud_connector_rules.assets[0].rules[1].expression == "(http.host eq \"example.com\" and (starts_with(http.request.uri.path, \"/_astro/\") or http.request.uri.path in {\"/favicon.svg\"}))"
    error_message = "Asset paths go to S3."
  }
  assert {
    condition     = cloudflare_ruleset.origin_secret[0].rules[1].expression == "(http.host eq \"example.com\" and not (starts_with(http.request.uri.path, \"/_astro/\") or http.request.uri.path in {\"/favicon.svg\"}))"
    error_message = "The secret is only sent to the server, never to S3."
  }
  assert {
    condition     = nonsensitive(cloudflare_ruleset.origin_secret[0].rules[1].action_parameters.headers["X-Origin-Secret"].value) == "prod-secret"
    error_message = "Each host gets its own environment's secret."
  }
}
