import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiRequestError, createApiClient } from './client.ts';
import { defineRoutes } from './routes.ts';

const routes = defineRoutes({
  greet: { method: 'POST', path: '/greet', body: z.object({ name: z.string() }), response: z.object({ message: z.string() }) },
  search: { method: 'GET', path: '/search', query: z.object({ q: z.string() }), response: z.array(z.string()) },
  ping: { method: 'GET', path: '/ping', response: z.object({ ok: z.boolean() }) },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('createApiClient', () => {
  it('sends JSON bodies and parses typed responses', async () => {
    const fetch = vi.fn(async () => json(200, { message: 'Hello, Ada!' }));
    const api = createApiClient(routes, { baseUrl: 'https://api.example.com/', fetch });

    const result = await api.call('greet', { name: 'Ada' });

    expect(result.message).toBe('Hello, Ada!');
    expect(fetch).toHaveBeenCalledWith(
      'https://api.example.com/greet',
      expect.objectContaining({ method: 'POST', body: '{"name":"Ada"}' }),
    );
  });

  it('puts query input in the URL and allows routes with no input', async () => {
    const fetch = vi.fn(async (url: string) => (url.includes('search') ? json(200, ['a']) : json(200, { ok: true })));
    const api = createApiClient(routes, { baseUrl: 'https://api.example.com', fetch: fetch as never });

    await api.call('search', { q: 'horror films' });
    await api.call('ping');

    expect(fetch.mock.calls[0]![0]).toBe('https://api.example.com/search?q=horror+films');
    expect(fetch.mock.calls[1]![0]).toBe('https://api.example.com/ping');
  });

  it('throws ApiRequestError with field errors', async () => {
    const fetch = vi.fn(async () =>
      json(400, { error: { code: 'validation_error', message: 'Invalid request', issues: [{ path: 'name', message: 'Required' }] } }),
    );
    const api = createApiClient(routes, { baseUrl: 'https://api.example.com', fetch });

    const error = await api.call('greet', { name: '' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect((error as ApiRequestError).fieldErrors).toEqual({ name: 'Required' });
  });
});
