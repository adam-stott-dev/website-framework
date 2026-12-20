/**
 * Prefixes a site path with the base path, so links keep working when a pull
 * request preview is served from /pr-42/. Use it for every internal link.
 */
export function url(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

/** The current path without the base, for comparing against nav links. */
export function pathWithoutBase(pathname: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return base && pathname.startsWith(base) ? pathname.slice(base.length) || '/' : pathname;
}
