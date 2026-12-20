// Serves web/dist the way the S3 website endpoint does: /about/ → /about/index.html,
// /about → redirect to /about/, unknown paths → 404.html with status 404.
// Used by the Playwright tests; `pnpm --filter @showcase/web preview` works for browsing too.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../web/dist/', import.meta.url));
const port = Number(process.env.PORT ?? 4321);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const send = (res, status, file) => {
  res.writeHead(status, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
};

createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) return send(res, 404, join(root, '404.html'));
  if (existsSync(file) && statSync(file).isFile()) return send(res, 200, file);
  if (existsSync(join(file, 'index.html'))) {
    if (!path.endsWith('/')) {
      res.writeHead(302, { location: `${path}/` }).end();
      return;
    }
    return send(res, 200, join(file, 'index.html'));
  }
  send(res, 404, join(root, '404.html'));
}).listen(port, () => console.log(`Serving web/dist on http://localhost:${port}`));
