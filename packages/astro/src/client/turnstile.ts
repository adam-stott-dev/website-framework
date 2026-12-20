/** Loads Cloudflare Turnstile and renders an invisible-unless-needed widget. */
interface TurnstileApi {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  getResponse(widgetId: string): string | undefined;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | undefined;

export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not load')));
    script.onerror = () => reject(new Error('Turnstile did not load'));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

export interface TurnstileWidget {
  /** Waits for a token, up to `timeoutMs`. */
  token(timeoutMs?: number): Promise<string | undefined>;
  reset(): void;
}

export async function renderTurnstile(element: HTMLElement, siteKey: string, action = 'submit'): Promise<TurnstileWidget> {
  const api = await loadTurnstile();
  let current: string | undefined;
  const waiters: ((token: string) => void)[] = [];
  const id = api.render(element, {
    sitekey: siteKey,
    action,
    appearance: 'interaction-only',
    size: 'flexible',
    callback: (token: string) => {
      current = token;
      waiters.splice(0).forEach((w) => w(token));
    },
    'expired-callback': () => (current = undefined),
  });

  return {
    token: (timeoutMs = 15_000) =>
      current
        ? Promise.resolve(current)
        : new Promise((resolve) => {
            waiters.push(resolve);
            setTimeout(() => resolve(undefined), timeoutMs);
          }),
    reset: () => {
      current = undefined;
      api.reset(id);
    },
  };
}
