import type { APIGatewayProxyEventV2 } from 'aws-lambda';

export function event(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): APIGatewayProxyEventV2 {
  return {
    version: '2.0',
    routeKey: '$default',
    rawPath: path,
    rawQueryString: '',
    headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    isBase64Encoded: false,
    requestContext: { requestId: 'test', http: { method, path, sourceIp: '203.0.113.1' } },
  } as unknown as APIGatewayProxyEventV2;
}
