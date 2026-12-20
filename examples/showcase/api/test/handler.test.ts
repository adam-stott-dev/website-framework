import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { describe, expect, it } from 'vitest';
import { handler } from '../src/handler.ts';

function event(method: string, path: string, body?: unknown): APIGatewayProxyEventV2 {
  return {
    version: '2.0',
    routeKey: '$default',
    rawPath: path,
    rawQueryString: '',
    headers: {},
    body: body === undefined ? undefined : JSON.stringify(body),
    isBase64Encoded: false,
    requestContext: { requestId: 'test', http: { method, path, sourceIp: '203.0.113.1' } },
  } as unknown as APIGatewayProxyEventV2;
}

describe('site API', () => {
  it('answers health checks', async () => {
    const res = await handler(event('GET', '/health'));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body!).status).toBe('ok');
  });

  it('greets with validated input', async () => {
    const res = await handler(event('POST', '/greet', { name: 'Ada' }));
    expect(JSON.parse(res.body!).message).toMatch(/^Hello, Ada!/);
  });

  it('rejects an invalid contact message before sending anything', async () => {
    const res = await handler(event('POST', '/contact', { name: 'Ada', email: 'nope', message: 'hi' }));
    expect(res.statusCode).toBe(400);
    const paths = JSON.parse(res.body!).error.issues.map((i: { path: string }) => i.path);
    expect(paths).toEqual(['email', 'message']);
  });
});
