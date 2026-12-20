import { ContactRequest, defineRoutes, ContactResponse } from '@adam-stott-dev/site-contract';
import { describe, expect, it, vi } from 'vitest';
import { createContactHandler } from '../src/contact.ts';
import { createRouter } from '../src/router.ts';
import { event } from './helpers.ts';

const routes = defineRoutes({
  contact: { method: 'POST', path: '/contact', body: ContactRequest, response: ContactResponse },
});

function setup(turnstileOk = true) {
  const ses = { send: vi.fn(async () => ({})) };
  const fetch = vi.fn(async () => Response.json({ success: turnstileOk, hostname: 'example.com' }));
  const router = createRouter(routes, {
    contact: createContactHandler({
      to: 'owner@example.com',
      from: 'no-reply@example.com',
      siteName: 'Example',
      turnstileSecret: async () => 'secret',
      allowedHostnames: ['example.com'],
      ses: ses as never,
      fetch: fetch as never,
    }),
  });
  return { ses, fetch, router };
}

const valid = { name: 'Ada', email: 'ada@example.com', message: 'Hello there, I have a question.', turnstileToken: 'tok' };

describe('createContactHandler', () => {
  it('verifies Turnstile and sends the email with Reply-To', async () => {
    const { ses, fetch, router } = setup();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const res = await router(event('POST', '/contact', valid));
    expect(res.statusCode).toBe(200);
    expect(fetch).toHaveBeenCalledOnce();
    const command = (ses.send.mock.calls[0] as unknown[])[0] as { input: Record<string, unknown> };
    expect(command.input.ReplyToAddresses).toEqual(['ada@example.com']);
    expect(command.input.Destination).toEqual({ ToAddresses: ['owner@example.com'] });
  });

  it('refuses when the bot check fails', async () => {
    const { ses, router } = setup(false);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await router(event('POST', '/contact', valid));
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body!).error.code).toBe('bot_check_failed');
    expect(ses.send).not.toHaveBeenCalled();
  });

  it('quietly drops honeypot submissions', async () => {
    const { ses, router } = setup();
    const res = await router(event('POST', '/contact', { ...valid, website: 'spam.example' }));
    expect(res.statusCode).toBe(200);
    expect(ses.send).not.toHaveBeenCalled();
  });

  it('validates the email address', async () => {
    const { router } = setup();
    const res = await router(event('POST', '/contact', { ...valid, email: 'nope' }));
    expect(JSON.parse(res.body!).error.issues[0].path).toBe('email');
  });
});
