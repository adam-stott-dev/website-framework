/**
 * The headless CMS hook. Content collections load from Markdown files by
 * default; swap a collection's loader for this one to pull entries from any
 * CMS with a JSON API (Contentful, Sanity, Strapi, WordPress, Payload...).
 *
 *   // src/content.config.ts
 *   const blog = defineCollection({
 *     loader: jsonApiLoader({
 *       url: 'https://cms.example.com/api/posts',
 *       headers: { authorization: `Bearer ${import.meta.env.CMS_TOKEN}` },
 *       map: (post) => ({ id: post.slug, title: post.title, pubDate: post.published_at, body: post.html }),
 *     }),
 *     schema: ...,
 *   });
 *
 * Entries are fetched at build time, so pages stay static and cost nothing to
 * serve. Have the CMS call a deploy webhook (workflow_dispatch) on publish.
 */
export interface JsonApiLoaderOptions<T> {
  url: string;
  headers?: Record<string, string>;
  /** Where the list of items is in the response. Default: the response itself, or its `data` or `items` field. */
  select?: (response: unknown) => T[];
  /** Turns one CMS item into a collection entry. Must return a unique `id`. Put HTML in `body` to render it. */
  map: (item: T) => { id: string; body?: string; [key: string]: unknown };
}

interface LoaderContext {
  store: { clear(): void; set(entry: { id: string; data: Record<string, unknown>; body?: string; rendered?: { html: string } }): boolean };
  parseData(props: { id: string; data: Record<string, unknown> }): Promise<Record<string, unknown>>;
  logger: { info(message: string): void };
}

export function jsonApiLoader<T = Record<string, unknown>>(options: JsonApiLoaderOptions<T>) {
  return {
    name: 'json-api-loader',
    async load({ store, parseData, logger }: LoaderContext) {
      const res = await fetch(options.url, { headers: { accept: 'application/json', ...options.headers } });
      if (!res.ok) throw new Error(`CMS request to ${options.url} failed with ${res.status}`);
      const json: unknown = await res.json();
      const items =
        options.select?.(json) ??
        (Array.isArray(json) ? json : ((json as { data?: T[]; items?: T[] }).data ?? (json as { items?: T[] }).items ?? []));

      store.clear();
      for (const item of items as T[]) {
        const { id, body, ...rest } = options.map(item);
        const data = await parseData({ id, data: rest });
        store.set({ id, data, body, rendered: body ? { html: body } : undefined });
      }
      logger.info(`Loaded ${items.length} entries from ${options.url}`);
    },
  };
}
