import { defineRoutes } from '@adam-stott-dev/site-contract';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createRouter } from '../src/router.ts';
import { event } from './helpers.ts';

const routes = defineRoutes({
  greet: {
    method: 'POST',
    path: '/greet',
    body: z.object({ name: z.string().trim().min(1) }),
    response: z.object({ message: z.string() }),
  },
  me: { method: 'GET', path: '/me', auth: true, response: z.object({ id: z.string() }) },
  broken: { method: 'GET', path: '/broken', response: z.object({ n: z.number() }) },
});

const router = createRouter(
  routes,
  {
    greet: ({ input }) => ({ message: `Hello, ${input.name}!` }),
    me: ({ user }) => ({ id: user!.id }),
    broken: () => ({ n: 'not a number' }) as never,
  },
  {
    maxBodyBytes: 100,
    authenticate: async (h) => (h === 'Bearer good' ? { id: 'user-1', groups: [], claims: {} } : undefined),
  },
);

async function call(method: string, path: string, body?: unknown, headers?: Record<string, string>) {
  const res = await router(event(method, path, body, headers));
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : undefined };
}

describe('createRouter', () => {
  it('validates input and runs the handler', async () => {
    const res = await call('POST', '/greet', { name: '  Ada ' });
    expect(res).toEqual({ status: 200, body: { message: 'Hello, Ada!' } });
  });

  it('returns field issues for invalid input', async () => {
    const res = await call('POST', '/greet', { name: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(res.body.error.issues[0].path).toBe('name');
  });

  it('rejects malformed JSON and large bodies', async () => {
    expect((await call('POST', '/greet', '{nope')).body.error.code).toBe('invalid_json');
    expect((await call('POST', '/greet', { name: 'x'.repeat(200) })).status).toBe(413);
  });

  it('returns 404 and 405', async () => {
    expect((await call('GET', '/missing')).status).toBe(404);
    expect((await call('GET', '/greet')).status).toBe(405);
  });

  it('accepts CORS preflight requests', async () => {
    expect((await call('OPTIONS', '/greet')).status).toBe(204);
    expect((await call('OPTIONS', '/me')).status).toBe(204);
  });

  it('protects auth routes', async () => {
    expect((await call('GET', '/me')).status).toBe(401);
    expect(await call('GET', '/me', undefined, { authorization: 'Bearer good' })).toEqual({ status: 200, body: { id: 'user-1' } });
  });

  it('hides unexpected errors behind a 500', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await call('GET', '/broken');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('internal_error');
    spy.mockRestore();
  });
});
