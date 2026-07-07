import { test, expect } from '@playwright/test';

// These tests require an authenticated session.
// Set PLAYWRIGHT_TEST_EMAIL and PLAYWRIGHT_TEST_PASSWORD env vars,
// or they will be skipped.

const TEST_EMAIL = process.env.PLAYWRIGHT_TEST_EMAIL;
const TEST_PASSWORD = process.env.PLAYWRIGHT_TEST_PASSWORD;

test.describe('Knowledge Base (unauthenticated)', () => {
  test('redirects to login when not authenticated', async ({ page }) => {
    await page.goto('/knowledge');
    await expect(page).toHaveURL('/login', { timeout: 5000 });
  });
});

test.describe('Knowledge Base (authenticated)', () => {
  test.skip(!TEST_EMAIL || !TEST_PASSWORD, 'Set PLAYWRIGHT_TEST_EMAIL and PLAYWRIGHT_TEST_PASSWORD to run authenticated tests');

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(TEST_EMAIL);
    await page.getByLabel(/password/i).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL('/dashboard', { timeout: 10000 });
    await page.goto('/knowledge');
  });

  test('knowledge page renders upload zone', async ({ page }) => {
    await expect(page.getByText(/drop files here|click to upload/i)).toBeVisible({ timeout: 5000 });
  });

  test('shows accepted file types', async ({ page }) => {
    await expect(page.getByText(/PDF|PNG|JPG|TXT/i)).toBeVisible();
  });

  test('shows 25MB limit', async ({ page }) => {
    await expect(page.getByText(/25MB/i)).toBeVisible();
  });
});
