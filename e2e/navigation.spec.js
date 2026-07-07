import { test, expect } from '@playwright/test';

test.describe('Navigation', () => {
  test('login page has all required elements', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByLabel(/password/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
  });

  test('register page has all required elements', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByLabel(/name/i)).toBeVisible();
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByLabel(/password/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /create account/i })).toBeVisible();
  });

  test('public landing page renders', async ({ page }) => {
    await page.goto('/public');
    await expect(page.locator('body')).toBeVisible();
  });

  test('unauthenticated users are redirected to login from protected pages', async ({ page }) => {
    const protectedRoutes = ['/dashboard', '/teams', '/knowledge', '/chat', '/history', '/analytics', '/profile', '/settings'];
    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL('/login', { timeout: 5000 });
    }
  });
});

test.describe('Login page interactions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
  });

  test('shows validation errors on empty submit', async ({ page }) => {
    await page.getByRole('button', { name: /sign in/i }).click();
    // Browser native validation or custom error
    const emailInput = page.getByLabel(/email/i);
    const validity = await emailInput.evaluate(el => el.validity.valid);
    expect(validity).toBe(false);
  });

  test('has a link to register page', async ({ page }) => {
    await expect(page.getByText(/sign up/i)).toBeVisible();
    await page.getByText(/sign up/i).click();
    await expect(page).toHaveURL('/register');
  });

  test('password field is obscured', async ({ page }) => {
    const pwInput = page.getByLabel(/password/i);
    const type = await pwInput.getAttribute('type');
    expect(type).toBe('password');
  });
});

test.describe('Register page interactions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/register');
  });

  test('has a link back to login', async ({ page }) => {
    await expect(page.getByText(/sign in/i)).toBeVisible();
    await page.getByText(/sign in/i).click();
    await expect(page).toHaveURL('/login');
  });

  test('shows validation on empty submit', async ({ page }) => {
    await page.getByRole('button', { name: /create account/i }).click();
    const emailInput = page.getByLabel(/email/i);
    const validity = await emailInput.evaluate(el => el.validity.valid);
    expect(validity).toBe(false);
  });
});
