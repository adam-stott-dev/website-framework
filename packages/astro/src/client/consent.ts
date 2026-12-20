/**
 * Cookie consent, stored in localStorage (so asking doesn't itself set a
 * cookie). The framework's analytics options are cookieless and don't need
 * consent; use this to gate anything that does, like ad or marketing tags:
 *
 *   onConsent('marketing', () => loadMarketingTag());
 */
export type ConsentCategory = 'analytics' | 'marketing';
export type ConsentState = Record<ConsentCategory, boolean>;

const KEY = 'site-consent-v1';
const EVENT = 'site:consent';

export function getConsent(): ConsentState | undefined {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ConsentState) : undefined;
  } catch {
    return undefined;
  }
}

export function setConsent(state: ConsentState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  window.dispatchEvent(new CustomEvent<ConsentState>(EVENT, { detail: state }));
}

/** Runs `callback` once the visitor has allowed `category`, now or later. */
export function onConsent(category: ConsentCategory, callback: () => void) {
  if (getConsent()?.[category]) {
    callback();
    return;
  }
  const listener = (e: Event) => {
    if ((e as CustomEvent<ConsentState>).detail[category]) {
      window.removeEventListener(EVENT, listener);
      callback();
    }
  };
  window.addEventListener(EVENT, listener);
}

/** Opens the consent banner again, e.g. from a "Cookie settings" link in the footer. */
export function reopenConsent() {
  window.dispatchEvent(new CustomEvent('site:consent-open'));
}
