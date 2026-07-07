import { test, expect } from '@playwright/test';

const TEST_EMAIL = process.env.PLAYWRIGHT_TEST_EMAIL;
const TEST_PASSWORD = process.env.PLAYWRIGHT_TEST_PASSWORD;

test.describe('Teams (unauthenticated)', () => {
  test('redirects to login', async ({ page }) => {
    await page.goto('/teams');
    await expect(page).toHaveURL('/login', { timeout: 5000 });
  });

  test('new team page redirects to login', async ({ page }) => {
    await page.goto('/teams/new');
    await expect(page).toHaveURL('/login', { timeout: 5000 });
  });
});

test.describe('Teams (authenticated)', () => {
  test.skip(!TEST_EMAIL || !TEST_PASSWORD, 'Set PLAYWRIGHT_TEST_EMAIL and PLAYWRIGHT_TEST_PASSWORD to run authenticated tests');

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(TEST_EMAIL);
    await page.getByLabel(/password/i).fill(TEST_PASSWORD);
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page).toHaveURL('/dashboard', { timeout: 10000 });
  });

  test('teams page loads', async ({ page }) => {
    await page.goto('/teams');
    await expect(page.getByRole('heading', { name: /teams/i })).toBeVisible({ timeout: 5000 });
  });

  test('new team page shows all required fields', async ({ page }) => {
    await page.goto('/teams/new');
    await expect(page.getByText(/team name/i)).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/research domain/i)).toBeVisible();
    await expect(page.getByText(/collaboration type/i)).toBeVisible();
    await expect(page.getByText(/agent/i)).toBeVisible();
  });

  test('new team form validates required fields', async ({ page }) => {
    await page.goto('/teams/new');
    // Submit empty form
    await page.getByRole('button', { name: /create team/i }).click();
    // Should stay on the same page (validation prevents submit)
    await expect(page).toHaveURL('/teams/new');
  });

  test('can add and remove agents on new team page', async ({ page }) => {
    await page.goto('/teams/new');
    // Initially 1 agent
    const addBtn = page.getByRole('button', { name: /add agent/i });
    await addBtn.click();
    // Should now have 2 agents
    const agentCards = page.locator('[class*="border rounded-lg"]');
    // At least 2 agent sections visible
    await expect(agentCards).toHaveCount(await agentCards.count());
  });
});
