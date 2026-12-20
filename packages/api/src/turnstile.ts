/**
 * Verifies a Cloudflare Turnstile token on the server. Turnstile is free and
 * stops bots without making people solve puzzles.
 * https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 */
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export interface TurnstileResult {
  success: boolean;
  errorCodes: string[];
  hostname?: string;
  action?: string;
}

export async function verifyTurnstile(
  token: string | undefined,
  secret: string,
  options: { remoteIp?: string; fetch?: typeof fetch; expectedHostnames?: string[] } = {},
): Promise<TurnstileResult> {
  if (!token) return { success: false, errorCodes: ['missing-input-response'] };
  const body = new URLSearchParams({ secret, response: token });
  if (options.remoteIp) body.set('remoteip', options.remoteIp);

  const res = await (options.fetch ?? fetch)(VERIFY_URL, { method: 'POST', body });
  const data = (await res.json()) as { success: boolean; 'error-codes'?: string[]; hostname?: string; action?: string };
  const result: TurnstileResult = {
    success: data.success,
    errorCodes: data['error-codes'] ?? [],
    hostname: data.hostname,
    action: data.action,
  };
  if (result.success && options.expectedHostnames?.length && !options.expectedHostnames.includes(result.hostname ?? '')) {
    return { ...result, success: false, errorCodes: ['hostname-mismatch'] };
  }
  return result;
}
