import { readFileSync } from 'node:fs';

/** The shape of a site's site.config.json. See site.config.schema.json in @adam-stott-dev/site-infra. */
export interface SiteConfig {
  name: string;
  slug: string;
  description: string;
  domain: string;
  locale?: string;
  github: { repository: string };
  aws: { region: string; stateBucket: string };
  cloudflare: { accountId: string };
  /** apiHostname can be left out when a server-rendered site serves its own API routes. */
  environments: Record<string, { siteHostname: string; apiHostname?: string }>;
  legal?: SiteLegal;
  features?: SiteFeatures;
}

/** Details the privacy and cookie policy templates fill in. */
export interface SiteLegal {
  operator: string;
  contactEmail: string;
  postalAddress?: string;
  jurisdiction?: string;
  lastUpdated: string;
}

/** Server-rendered pages: the site runs as a Node server in Lambda instead of static files. */
export interface ServerFeature {
  enabled: boolean;
  /** Lambda memory in MB, which also sets its share of CPU. Default 1024. */
  memoryMb?: number;
  /** Longest a request may take, in seconds. Default 15. API Gateway gives up after 30. */
  timeoutSeconds?: number;
  /** Most copies of the function that may run at once. Null or left out means no limit of its own. */
  reservedConcurrency?: number | null;
  /** Requests a second API Gateway lets through in production. Default 25. Other environments get at most 10. */
  requestsPerSecond?: number;
  /** How far a short spike may go above requestsPerSecond. Default 50. Other environments get at most 20. */
  burst?: number;
  /** Which of the two origin secrets Cloudflare sends. Switch it to replace the other one. Default a. */
  originSecret?: 'a' | 'b';
}

export interface SiteFeatures {
  server?: ServerFeature;
  contactForm?: { enabled: boolean; toEmail: string; fromEmail: string };
  search?: { enabled: boolean };
  maintenance?: { environments: string[] };
  security?: {
    rateLimitedPaths?: string[];
    rateLimitPerTenSeconds?: number;
    /** A full Content-Security-Policy to use instead of the generated one, or "off". */
    contentSecurityPolicy?: string;
    cspExtraSources?: Partial<Record<'script' | 'style' | 'img' | 'font' | 'connect' | 'frame', string[]>>;
  };
  analytics?: { provider: 'cloudflare' | 'umami' | 'none'; umamiWebsiteId?: string; umamiScriptUrl?: string };
  cookieConsent?: { enabled: boolean };
  previews?: { enabled: boolean; hostname: string };
  monitoring?: { alarmEmail: string; alarmsIn?: string[]; uptimeIn?: string[]; monthlyBudgetUsd?: number };
  auth?: { enabled: boolean };
  database?: { enabled: boolean };
  i18n?: { defaultLocale: string; locales: string[] };
}

/** Reads and lightly checks site.config.json. */
export function loadSiteConfig(path: string | URL): SiteConfig {
  const config = JSON.parse(readFileSync(path, 'utf8')) as SiteConfig;
  for (const key of ['name', 'slug', 'domain', 'environments'] as const) {
    if (!config[key]) throw new Error(`site.config.json is missing "${key}"`);
  }
  return config;
}

export interface ResolvedEnvironment {
  /** dev, staging, prod, preview or local. */
  name: string;
  siteUrl: string;
  /** The separate API's address, or the site's own when it has none. */
  apiUrl: string;
  /** Path the site is served under, e.g. /pr-42/ for a pull request preview. */
  base: string;
  /** Only production is indexed by search engines. */
  indexable: boolean;
}

/**
 * Works out where this build will be served, from env vars the deploy
 * pipeline sets: DEPLOY_ENV (dev, staging, prod or preview), PREVIEW_PATH
 * (e.g. pr-42) and optionally PUBLIC_API_URL. Local builds point at the
 * local API on port 8787.
 */
export function resolveEnvironment(config: SiteConfig, env: NodeJS.ProcessEnv = process.env): ResolvedEnvironment {
  const name = env.DEPLOY_ENV ?? 'local';

  if (name === 'local') {
    return {
      name,
      siteUrl: 'http://localhost:4321',
      apiUrl: env.PUBLIC_API_URL ?? 'http://localhost:8787',
      base: '/',
      indexable: false,
    };
  }

  if (name === 'preview') {
    const preview = config.features?.previews;
    const dev = config.environments.dev;
    if (!preview?.enabled || !dev) throw new Error('Previews need features.previews and a dev environment in site.config.json');
    const path = (env.PREVIEW_PATH ?? '').replace(/^\/+|\/+$/g, '');
    if (!path) throw new Error('PREVIEW_PATH must be set for preview builds, e.g. pr-42');
    return {
      name,
      siteUrl: `https://${preview.hostname}`,
      apiUrl: env.PUBLIC_API_URL ?? `https://${dev.apiHostname ?? preview.hostname}`,
      base: `/${path}/`,
      indexable: false,
    };
  }

  const target = config.environments[name];
  if (!target) throw new Error(`Unknown DEPLOY_ENV "${name}". Add it to environments in site.config.json.`);
  return {
    name,
    siteUrl: `https://${target.siteHostname}`,
    apiUrl: env.PUBLIC_API_URL ?? `https://${target.apiHostname ?? target.siteHostname}`,
    base: '/',
    indexable: name === 'prod',
  };
}
