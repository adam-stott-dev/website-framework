import type { APIRoute } from 'astro';
import { films } from '../../films';

export const GET: APIRoute = ({ url }) => {
  const query = url.searchParams.get('q')?.trim().toLowerCase() ?? '';
  return Response.json({ origin: url.origin, results: query ? films.filter((f) => f.title.toLowerCase().includes(query)) : [] });
};
