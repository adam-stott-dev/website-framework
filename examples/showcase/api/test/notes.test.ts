import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { createRouter } from '@adam-stott-dev/site-api';
import { describe, expect, it, vi } from 'vitest';
import { routes } from '../src/routes.ts';
import { greet } from '../src/routes/greet.ts';
import { addNote, listNotes, setDbClient } from '../src/routes/notes.ts';

function event(method: string, path: string, body?: unknown, token?: string): APIGatewayProxyEventV2 {
  return {
    version: '2.0',
    rawPath: path,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
    isBase64Encoded: false,
    requestContext: { requestId: 'test', http: { method, path, sourceIp: '203.0.113.1' } },
  } as unknown as APIGatewayProxyEventV2;
}

const send = vi.fn(async (command: { constructor: { name: string } }) =>
  command.constructor.name === 'QueryCommand'
    ? { Items: [{ id: 'n1', text: 'Saved', createdAt: '2026-12-20T10:00:00.000Z' }] }
    : {},
);
setDbClient({ send } as never);
process.env.TABLE_NAME = 'fw-showcase-dev-data';

const router = createRouter(
  routes,
  {
    health: () => ({ status: 'ok' as const, environment: 'test', time: new Date().toISOString() }),
    contact: () => ({ ok: true as const }),
    greet,
    me: ({ user }) => ({ id: user!.id, email: user!.email }),
    listNotes,
    addNote,
  },
  { authenticate: async (h) => (h === 'Bearer good' ? { id: 'user-1', email: 'ada@example.com', groups: [], claims: {} } : undefined) },
);

describe('signed-in routes', () => {
  it('refuses requests without a valid token', async () => {
    expect((await router(event('GET', '/notes'))).statusCode).toBe(401);
    expect((await router(event('GET', '/me', undefined, 'bad'))).statusCode).toBe(401);
  });

  it('returns the signed-in user', async () => {
    const res = await router(event('GET', '/me', undefined, 'good'));
    expect(JSON.parse(res.body!)).toEqual({ id: 'user-1', email: 'ada@example.com' });
  });

  it("stores and lists the user's notes", async () => {
    const added = await router(event('POST', '/notes', { text: ' Hello ' }, 'good'));
    expect(JSON.parse(added.body!).text).toBe('Hello');
    const put = send.mock.calls.find(([c]) => c.constructor.name === 'PutCommand')![0] as unknown as { input: { Item: { pk: string } } };
    expect(put.input.Item.pk).toBe('USER#user-1');

    const listed = await router(event('GET', '/notes', undefined, 'good'));
    expect(JSON.parse(listed.body!).notes).toHaveLength(1);
  });
});
