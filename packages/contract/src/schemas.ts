import { z } from 'zod';

/** The JSON shape of every error the API returns. */
export const ErrorResponse = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});
export type ApiError = z.output<typeof ErrorResponse>;

export const HealthResponse = z.object({
  status: z.literal('ok'),
  environment: z.string(),
  time: z.iso.datetime(),
});

/** The built-in contact form. Sent by the site's ContactForm and handled by createContactHandler. */
export const ContactRequest = z.object({
  name: z.string().trim().min(1, 'Please enter your name').max(100),
  email: z.email('Please enter a valid email address').max(254),
  message: z.string().trim().min(10, 'Please write a little more').max(5000),
  /** Cloudflare Turnstile token from the widget on the form. */
  turnstileToken: z.string().max(2048).optional(),
  /** Hidden honeypot field: people leave it empty, simple bots fill it in. */
  website: z.string().max(200).optional(),
});
export type ContactRequest = z.output<typeof ContactRequest>;

export const ContactResponse = z.object({
  ok: z.literal(true),
});
