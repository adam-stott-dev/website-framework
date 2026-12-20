/**
 * Custom events. Sent to Umami when it's the analytics provider; does nothing
 * otherwise (Cloudflare Web Analytics only counts page views). Never send
 * personal details: send what happened, not who did it.
 */
export type EventData = Record<string, string | number | boolean>;

declare global {
  interface Window {
    umami?: { track: (event: string, data?: EventData) => void | Promise<unknown> };
  }
}

export function track(event: string, data?: EventData) {
  try {
    void window.umami?.track(event, data);
  } catch {
    // Analytics must never break the page.
  }
}
