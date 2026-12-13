import { expect, test } from '@playwright/test';

test.describe('SkyLab smoke flows', () => {
  test('public landing page and test catalogue load', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Book a home collection' }).first()).toBeVisible();

    await page.goto('/tests');
    await expect(page.getByRole('heading', { name: /find the right test/i }).first()).toBeVisible();
    await expect(page.getByText('Complete Blood Count (CBC)').first()).toBeVisible();
  });

  test('anonymous visitors are redirected to sign-in from the patient portal', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /welcome to skylab/i })).toBeVisible();
  });

  test('demo patient can sign in and open their dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Shayan Khan/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('heading', { name: /good to see you, shayan/i })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Published reports' }).first()).toBeVisible();
  });

  test('administrator can sign in and see the operations dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Laboratory administrator/i }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { name: /laboratory overview/i })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Pending review' })).toBeVisible();
  });

  test('patient can open the Easypaisa payments workspace', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Shayan Khan/i }).click();
    await page.goto('/dashboard/payments');
    await expect(page.getByRole('heading', { name: /easypaisa payments/i })).toBeVisible();
    await expect(page.getByText(/amounts are calculated on the server/i)).toBeVisible();
  });

  test('administrator can open payment verification', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Laboratory administrator/i }).click();
    await page.goto('/admin/payments');
    await expect(page.getByRole('heading', { name: /payment verification/i })).toBeVisible();
    await expect(page.getByText(/review Easypaisa transfers/i)).toBeVisible();
  });
});
