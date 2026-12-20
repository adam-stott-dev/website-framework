/**
 * Serves a Lambda handler over plain HTTP for local development, turning each
 * request into an API Gateway v2 event. Not for production.
 *
 *   import { serveLocally } from '@adam-stott-dev/site-api/local';
 *   serveLocally(handler, { port: 8787 });
 */
import { createServer } from 'node:http';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import type { LambdaHandler } from './router.ts';

export function serveLocally(handler: LambdaHandler, options: { port?: number; corsOrigin?: string } = {}) {
  const port = options.port ?? Number(process.env.PORT ?? 8787);
  const allowOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? 'http://localhost:4321';

  return createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);

    res.setHeader('access-control-allow-origin', allowOrigin);
    res.setHeader('access-control-allow-headers', 'content-type,authorization');
    res.setHeader('access-control-allow-methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }

    const event = {
      version: '2.0',
      routeKey: '$default',
      rawPath: url.pathname,
      rawQueryString: url.search.slice(1),
      queryStringParameters: Object.fromEntries(url.searchParams),
      headers: req.headers as Record<string, string>,
      body: chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined,
      isBase64Encoded: false,
      requestContext: {
        requestId: crypto.randomUUID(),
        http: { method: req.method ?? 'GET', path: url.pathname, sourceIp: req.socket.remoteAddress ?? '' },
      },
    } as unknown as APIGatewayProxyEventV2;

    const result = await handler(event);
    res.writeHead(result.statusCode ?? 200, result.headers as Record<string, string>);
    res.end(result.body);
  }).listen(port, () => console.log(`API listening on http://localhost:${port}`));
}
