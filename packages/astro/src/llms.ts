/** Builds /llms.txt (https://llmstxt.org): a plain summary of the site for AI assistants. */
export interface LlmsPage {
  title: string;
  url: string;
  description?: string;
}

export interface LlmsOptions {
  name: string;
  description: string;
  /** Extra paragraphs after the summary: what the site is for, how to cite it. */
  details?: string;
  sections?: Record<string, LlmsPage[]>;
}

export function llmsTxt(options: LlmsOptions): string {
  const out = [`# ${options.name}`, '', `> ${options.description}`, ''];
  if (options.details) out.push(options.details.trim(), '');
  for (const [heading, pages] of Object.entries(options.sections ?? {})) {
    if (!pages.length) continue;
    out.push(`## ${heading}`, '');
    for (const page of pages) out.push(`- [${page.title}](${page.url})${page.description ? `: ${page.description}` : ''}`);
    out.push('');
  }
  return out.join('\n');
}

/** Reads a page's <title> and meta description from built HTML. */
export function pageSummary(html: string): { title?: string; description?: string } {
  const decode = (s: string) =>
    s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1];
  const description = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1];
  return { title: title && decode(title.trim()), description: description && decode(description) };
}
