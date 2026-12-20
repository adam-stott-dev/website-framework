/** Helpers that build schema.org JSON-LD objects for the <Seo jsonLd> prop. */
type Thing = Record<string, unknown>;

export const jsonLd = {
  organization(o: { name: string; url: string; logo?: string; sameAs?: string[]; email?: string }): Thing {
    return { '@context': 'https://schema.org', '@type': 'Organization', ...o };
  },
  website(o: { name: string; url: string; description?: string }): Thing {
    return { '@context': 'https://schema.org', '@type': 'WebSite', ...o };
  },
  article(o: {
    headline: string;
    url: string;
    datePublished: Date | string;
    dateModified?: Date | string;
    image?: string;
    description?: string;
    author?: string;
  }): Thing {
    const iso = (d?: Date | string) => (d instanceof Date ? d.toISOString() : d);
    return {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: o.headline,
      url: o.url,
      mainEntityOfPage: o.url,
      datePublished: iso(o.datePublished),
      dateModified: iso(o.dateModified ?? o.datePublished),
      image: o.image,
      description: o.description,
      author: o.author ? { '@type': 'Person', name: o.author } : undefined,
    };
  },
  breadcrumbs(items: { name: string; url: string }[]): Thing {
    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: item.url })),
    };
  },
  faq(items: { question: string; answer: string }[]): Thing {
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: items.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })),
    };
  },
};

/** Safe JSON for a <script type="application/ld+json"> block (no "</script>" breakout). */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
