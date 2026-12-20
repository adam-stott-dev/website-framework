---
title: Blog and CMS
description: Write posts in Markdown, or pull them from a headless CMS.
---

Blog posts are Markdown files in `web/src/content/blog/`. Each gets a page, a card on the blog index, an RSS entry, a sitemap entry, a line in llms.txt and Article structured data. Set `draft: true` to leave a post out.

## Using a headless CMS

Swap the collection's loader in `web/src/content.config.ts` for `jsonApiLoader`, which works with any CMS that has a JSON API:

```ts
import { jsonApiLoader } from '@adam-stott-dev/site-astro/loaders';

const blog = defineCollection({
  loader: jsonApiLoader({
    url: 'https://cms.example.com/api/posts',
    headers: { authorization: `Bearer ${import.meta.env.CMS_TOKEN}` },
    map: (post) => ({ id: post.slug, title: post.title, description: post.excerpt, pubDate: post.published_at, body: post.html }),
  }),
  schema: /* same schema */,
});
```

Content is fetched at build time, so pages stay static and free to serve. To publish without a code change, have the CMS trigger the Deploy workflow (a `workflow_dispatch` call to the GitHub API) when content changes.
