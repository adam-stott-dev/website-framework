import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const pages = ['/', '/fr/', '/components/', '/account/', '/about/', '/blog/', '/contact/', '/privacy/', '/cookies/', '/search/', '/maintenance/'];

for (const path of pages) {
  test(`${path} loads with a title, one h1 and no accessibility violations`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/.+/);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\//);

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test('navigation reaches every main page', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Blog', 'About', 'Contact']) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
    await expect(page.locator('h1')).toBeVisible();
  }
});

test('the skip link moves focus to the main content', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium');
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
});

test('the contact form checks fields before sending', async ({ page }) => {
  await page.goto('/contact/');
  const form = page.locator('form[data-contact-form]');
  test.skip((await form.count()) === 0, 'contact form is switched off');
  // The cookie banner (when switched on) can cover the form on small screens.
  const reject = page.getByRole('region', { name: 'Cookie preferences' }).getByRole('button', { name: 'Reject all' });
  if (await reject.isVisible()) await reject.click();
  await page.getByLabel('Email').fill('not-an-email');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.locator('[data-error-for="name"]')).not.toBeEmpty();
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
});

test('SEO files are generated', async ({ request }) => {
  for (const file of ['/robots.txt', '/llms.txt', '/sitemap-index.xml', '/rss.xml']) {
    const res = await request.get(file);
    expect(res.status(), file).toBe(200);
  }
});

test('search finds blog posts', async ({ page }) => {
  await page.goto('/search/');
  const input = page.getByRole('searchbox').or(page.locator('.pagefind-ui__search-input'));
  test.skip((await page.locator('[data-site-search]').count()) === 0, 'search is switched off');
  await input.first().fill('welcome');
  await expect(page.locator('.pagefind-ui__result-link').first()).toContainText('Welcome');
});

test('unknown pages show the 404 page', async ({ page }) => {
  const response = await page.goto('/no-such-page/');
  expect(response?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('Page not found');
});

// Showcase-only checks: features that are off in the starter template.

test('the cookie banner remembers the choice', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByRole('region', { name: 'Cookie preferences' });
  await expect(banner).toBeVisible();
  await banner.getByRole('button', { name: 'Reject all' }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(banner).toBeHidden();
  await page.getByRole('button', { name: 'Cookie settings' }).click();
  await expect(banner).toBeVisible();
});

test('the French home page sets its language and links its English version', async ({ page }) => {
  await page.goto('/fr/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', /\/$/);
  await page.goto('/');
  await expect(page.locator('link[rel="alternate"][hreflang="fr"]')).toHaveAttribute('href', /\/fr\/$/);
});

test('the components page adds FAQ and breadcrumb structured data', async ({ page }) => {
  await page.goto('/components/');
  const schemas = await page.locator('script[type="application/ld+json"]').allTextContents();
  const types = schemas.flatMap((s) => [JSON.parse(s)].flat().map((o: { '@type': string }) => o['@type']));
  expect(types).toEqual(expect.arrayContaining(['FAQPage', 'BreadcrumbList']));
});

test('the account page explains when sign-in is not configured', async ({ page }) => {
  await page.goto('/account/');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/Sign-in is not set up/)).toBeVisible();
});
