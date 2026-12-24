import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const path of ['/', '/film/nosferatu', '/about']) {
  test(`${path} loads with a title, one h1 and no accessibility violations`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/.+/);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`^https?://[^/]+${path}$`));

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test('pages are rendered on each request', async ({ request }) => {
  const renderedAt = async () => (await (await request.get('/')).text()).match(/data-rendered-at[^>]*>([^<]+)</)?.[1];
  const first = await renderedAt();
  expect(first).toBeTruthy();
  await expect.poll(renderedAt).not.toBe(first);
});

test('unknown films and paths return the 404 page', async ({ page }) => {
  for (const path of ['/film/not-a-film', '/nothing-here']) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.locator('h1')).toHaveText('Page not found');
  }
});

test('API routes run in the same server', async ({ request }) => {
  const response = await request.get('/api/search?q=dead');
  expect(await response.json()).toMatchObject({ results: [{ slug: 'night-of-the-living-dead', title: 'Night of the Living Dead', year: 1968 }] });
});

test("the site's own robots.txt route is served", async ({ request }) => {
  const response = await request.get('/robots.txt');
  expect(response.headers()['content-type']).toContain('text/plain');
  expect(await response.text()).toBe('User-agent: *\nDisallow: /\n');
});

test('assets are in the package', async ({ page, request }) => {
  await page.goto('/film/nosferatu');
  const styles = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => links.map((l) => (l as HTMLLinkElement).href));
  for (const href of [...styles, '/favicon.svg']) expect((await request.get(href)).status()).toBe(200);
});
