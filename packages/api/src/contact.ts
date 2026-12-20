import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import type { ContactRequest } from '@adam-stott-dev/site-contract';
import { HttpError } from './errors.ts';
import type { RouteContext } from './router.ts';
import { getSecretFromEnv } from './secrets.ts';
import { verifyTurnstile } from './turnstile.ts';

export interface ContactHandlerOptions {
  /** Where messages go. Default: env CONTACT_TO_EMAIL. */
  to?: string;
  /** The sender, on the site's SES-verified domain. Default: env CONTACT_FROM_EMAIL. */
  from?: string;
  siteName?: string;
  /** Turnstile secret. Default: read from the SSM parameter named by env TURNSTILE_SECRET_PARAM. */
  turnstileSecret?: () => Promise<string | undefined>;
  /** Hostnames the Turnstile token must come from. Default: env TURNSTILE_HOSTNAMES (comma separated). */
  allowedHostnames?: string[];
  ses?: Pick<SESv2Client, 'send'>;
  fetch?: typeof fetch;
}

let defaultSes: SESv2Client | undefined;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * The contact form backend: checks the Turnstile token, drops honeypot
 * submissions, then emails the message through SES with the visitor's address
 * as Reply-To. SES costs $0.10 per 1,000 emails, with no monthly fee.
 */
export function createContactHandler(options: ContactHandlerOptions = {}) {
  return async ({ input, ip, log }: RouteContext<ContactRequest>): Promise<{ ok: true }> => {
    // Bots fill in every field. Pretend it worked so they don't adapt.
    if (input.website) {
      log.info('contact honeypot triggered');
      return { ok: true };
    }

    const to = options.to ?? process.env.CONTACT_TO_EMAIL;
    const from = options.from ?? process.env.CONTACT_FROM_EMAIL;
    if (!to || !from) throw new HttpError(500, 'contact_not_configured', 'The contact form is not set up yet');

    const secret = await (options.turnstileSecret ?? (() => getSecretFromEnv('TURNSTILE_SECRET_PARAM')))();
    if (secret) {
      const hostnames = options.allowedHostnames ?? process.env.TURNSTILE_HOSTNAMES?.split(',').filter(Boolean);
      const check = await verifyTurnstile(input.turnstileToken, secret, { remoteIp: ip, fetch: options.fetch, expectedHostnames: hostnames });
      if (!check.success) {
        log.warn('turnstile failed', { errorCodes: check.errorCodes });
        throw new HttpError(400, 'bot_check_failed', 'We could not confirm you are human. Please try again.');
      }
    } else {
      log.warn('turnstile secret not set, skipping bot check');
    }

    const siteName = options.siteName ?? process.env.SITE_NAME ?? 'your website';
    const subject = `New message from ${input.name} via ${siteName}`;
    const text = `${input.message}\n\n— ${input.name} <${input.email}>`;
    const html = `<p>${escapeHtml(input.message).replace(/\n/g, '<br>')}</p><p>— ${escapeHtml(input.name)} &lt;${escapeHtml(input.email)}&gt;</p>`;

    defaultSes ??= options.ses ? undefined : new SESv2Client({});
    const ses = options.ses ?? defaultSes!;
    await ses.send(
      new SendEmailCommand({
        FromEmailAddress: from,
        Destination: { ToAddresses: to.split(',').map((s) => s.trim()) },
        ReplyToAddresses: [input.email],
        Content: {
          Simple: {
            Subject: { Data: subject, Charset: 'UTF-8' },
            Body: { Text: { Data: text, Charset: 'UTF-8' }, Html: { Data: html, Charset: 'UTF-8' } },
          },
        },
      }),
    );
    log.info('contact message sent');
    return { ok: true };
  };
}
