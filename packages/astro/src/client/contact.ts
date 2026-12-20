import { ApiRequestError, ContactRequest, ContactResponse, createApiClient, defineRoutes } from '@adam-stott-dev/site-contract';
import { track } from './analytics.ts';
import { renderTurnstile, type TurnstileWidget } from './turnstile.ts';

const routes = defineRoutes({
  contact: { method: 'POST', path: '/contact', body: ContactRequest, response: ContactResponse },
});

export interface ContactFormOptions {
  apiUrl: string;
  turnstileSiteKey?: string;
}

/**
 * Wires up a <ContactForm>: checks fields in the browser with the same schema
 * the API uses, gets a Turnstile token, posts to /contact and shows errors
 * next to the right field.
 */
export function initContactForm(form: HTMLFormElement, options: ContactFormOptions) {
  const api = createApiClient(routes, { baseUrl: options.apiUrl });
  const status = form.querySelector<HTMLElement>('[data-status]')!;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const widgetEl = form.querySelector<HTMLElement>('[data-turnstile]');
  let widget: Promise<TurnstileWidget> | undefined;
  if (options.turnstileSiteKey && widgetEl) widget = renderTurnstile(widgetEl, options.turnstileSiteKey, 'contact');

  const showErrors = (errors: Record<string, string>) => {
    for (const el of form.querySelectorAll<HTMLElement>('[data-error-for]')) {
      const field = el.dataset.errorFor!;
      const input = form.elements.namedItem(field) as HTMLInputElement | null;
      el.textContent = errors[field] ?? '';
      input?.setAttribute('aria-invalid', errors[field] ? 'true' : 'false');
    }
    const first = Object.keys(errors)[0];
    if (first) (form.elements.namedItem(first) as HTMLElement | null)?.focus();
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const parsed = ContactRequest.safeParse(data);
    if (!parsed.success) {
      showErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    showErrors({});
    button.disabled = true;
    status.dataset.state = 'pending';
    status.textContent = 'Sending…';

    try {
      const w = await widget?.catch(() => undefined);
      const turnstileToken = await w?.token();
      await api.call('contact', { ...parsed.data, turnstileToken });
      form.reset();
      w?.reset();
      status.dataset.state = 'success';
      status.textContent = form.dataset.successMessage ?? 'Thanks, your message has been sent.';
      track('contact-sent');
    } catch (err) {
      status.dataset.state = 'error';
      if (err instanceof ApiRequestError) {
        showErrors(err.fieldErrors);
        status.textContent = err.message;
      } else {
        status.textContent = 'Your message could not be sent. Please check your connection and try again.';
      }
      (await widget?.catch(() => undefined))?.reset();
      track('contact-failed');
    } finally {
      button.disabled = false;
    }
  });
}
