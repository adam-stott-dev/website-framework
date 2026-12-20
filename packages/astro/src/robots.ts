/**
 * Search and AI crawlers named in robots.txt so it's clear they're welcome.
 * Answer engines (OAI-SearchBot, PerplexityBot, Claude-SearchBot...) fetch pages
 * to cite them; the others collect training data, which helps assistants know
 * the site. Remove any you'd rather block.
 */
export const AI_CRAWLERS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'GPTBot',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
  'ClaudeBot',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
  'Amazonbot',
  'meta-externalagent',
  'DuckAssistBot',
  'MistralAI-User',
];

export interface RobotsOptions {
  siteUrl: string;
  indexable: boolean;
  disallow?: string[];
  /** Set false to leave AI crawlers out of robots.txt (they then follow the * group). */
  namedCrawlers?: string[] | false;
  sitemap?: boolean;
}

export function robotsTxt(options: RobotsOptions): string {
  if (!options.indexable) {
    // Dev, staging and previews must never be indexed. Cloudflare also sends X-Robots-Tag: noindex for them.
    return 'User-agent: *\nDisallow: /\n';
  }
  const agents = ['*', ...(options.namedCrawlers === false ? [] : (options.namedCrawlers ?? AI_CRAWLERS))];
  const disallow = options.disallow ?? [];
  // A crawler with its own group ignores the * group, so each group repeats the rules.
  const groups = agents.map((agent) =>
    [`User-agent: ${agent}`, 'Allow: /', ...disallow.map((p) => `Disallow: ${p}`)].join('\n'),
  );
  const lines = [groups.join('\n\n')];
  if (options.sitemap !== false) lines.push(`Sitemap: ${new URL('/sitemap-index.xml', options.siteUrl).href}`);
  return `${lines.join('\n\n')}\n`;
}
