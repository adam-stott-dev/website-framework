import type { APIRoute } from 'astro';
import { robotsTxt } from '@adam-stott-dev/site-astro/robots';

// A route of the same name replaces the file the framework would write at build time.
export const GET: APIRoute = ({ site }) =>
  new Response(robotsTxt({ siteUrl: site!.href, indexable: import.meta.env.PUBLIC_DEPLOY_ENV === 'prod', sitemap: false }), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
