import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { guardOrigin } from './origin.ts';

let server: Server | undefined;
afterEach(() => void server?.close());

async function start(options: Parameters<typeof guardOrigin>[1]) {
  const handler = await guardOrigin((req, res) => void res.end(JSON.stringify(req.headers)), options);
  server = createServer((req, res) => void handler(req, res));
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  return (headers: Record<string, string> = {}) => fetch(url, { headers });
}

describe('guardOrigin', () => {
  it('accepts either secret and refuses everything else', async () => {
    const get = await start({ loadSecrets: async () => ['one', 'two'] });
    expect((await get({ 'x-origin-secret': 'one' })).status).toBe(200);
    expect((await get({ 'x-origin-secret': 'two' })).status).toBe(200);
    expect((await get({ 'x-origin-secret': 'three' })).status).toBe(403);
    expect((await get()).status).toBe(403);
  });

  it('refuses everything when no secret is set', async () => {
    const get = await start({ loadSecrets: async () => [''] });
    expect((await get({ 'x-origin-secret': '' })).status).toBe(403);
  });

  it("hides the secret from the site and passes on the visitor's real address", async () => {
    const get = await start({ loadSecrets: async () => ['one'] });
    const headers = await (await get({ 'x-origin-secret': 'one', 'x-forwarded-for': '1.1.1.1', 'cf-connecting-ip': '192.0.2.7' })).json();
    expect(headers).not.toHaveProperty('x-origin-secret');
    expect(headers).toMatchObject({ 'x-forwarded-for': '192.0.2.7' });
  });

  it('picks up a replaced secret, reloading at most once a minute', async () => {
    let time = 0;
    const loadSecrets = vi.fn().mockResolvedValueOnce(['old']).mockResolvedValue(['new']);
    const get = await start({ loadSecrets, now: () => time });
    expect((await get({ 'x-origin-secret': 'new' })).status).toBe(403);
    time = 61_000;
    expect((await get({ 'x-origin-secret': 'new' })).status).toBe(200);
    expect((await get({ 'x-origin-secret': 'wrong' })).status).toBe(403);
    expect(loadSecrets).toHaveBeenCalledTimes(2);
  });
});
