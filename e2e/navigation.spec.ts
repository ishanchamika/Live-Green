import { test, expect } from '@playwright/test';

test('Back protects expense edits and returns to the dashboard period', async ({ page }) => {
  await page.goto('/home');
  await page.getByLabel('View period').selectOption('Yesterday');
  await page.getByRole('link', { name: /Expenses/ }).click();
  await page.getByText('+ Add expense').click();
  await page.getByLabel('Amount (Rs.)').fill('42');
  const back = page.getByRole('button', { name: 'Back', exact: true });
  page.once('dialog', (d) => d.dismiss());
  await back.click();
  await expect(page.getByLabel('Amount (Rs.)')).toHaveValue('42');
  page.once('dialog', (d) => d.accept());
  const handled = await page.evaluate(() => !window.dispatchEvent(new Event('livegreenback', { cancelable: true })));
  expect(handled).toBe(true);
  await expect(page.getByText('+ Add expense')).toBeVisible();
  await back.click();
  await expect(page.getByLabel('View period')).toHaveValue('Yesterday');
});
test('Stock options return to the unfinished item and More options return to More', async ({ page }) => {
  await page.goto('/stock');
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await page.getByText('+ Add item').click();
  await page.getByLabel('Product name').fill('Mint');
  const position = await back.boundingBox();
  await page.getByText('Save item').scrollIntoViewIfNeeded();
  expect(await back.boundingBox()).toEqual(position);
  await page.getByText('Manage categories, sizes & types').click();
  await expect(page.getByLabel('Category name')).toBeVisible();
  await back.click();
  await expect(page.getByLabel('Product name')).toHaveValue('Mint');
  page.once('dialog', (d) => d.accept());
  await back.click();
  await page.goto('/more');
  await page.getByText('Categories, sizes & types').click();
  await back.click();
  await expect(page.getByRole('heading', { name: 'More', exact: true })).toBeVisible();
});

test('Leaving backup protects the password on tab navigation and Back', async ({ page }) => {
  await page.goto('/more/backup');
  const password = page.getByLabel('Backup password');
  await password.fill('unfinished');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('ion-tab-button').filter({ hasText: 'Home' }).click();
  await expect(password).toHaveValue('unfinished');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'More', exact: true })).toBeVisible();
});
