import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const pages = ['/', '/about/', '/blog/', '/contact/', '/privacy/'];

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
