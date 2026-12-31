import { expect, test } from '@playwright/test';

test('opening cash and payment sources persist and recalculate', async ({ page }) => {
  await page.goto('/more');
  await page.getByText('Expenses', { exact: true }).click();
  await page.getByText('Set opening cash').click();
  await page.getByLabel('Opening cash (Rs.)').fill('500');
  await page.getByText('Save opening cash').click();
  const expected = page.locator('app-cash section').filter({ hasText: 'Expected shop cash' });
  await expect(expected).toContainText('500.00');
  for (const source of ['Shop cash', 'Personal money', 'Bank account']) {
    await page.getByText('+ Add expense').click();
    await page.getByLabel('Amount (Rs.)').fill('125.50');
    await page.getByLabel('Payment source').selectOption(source);
    await page.getByText('Save expense').click();
  }
  await expect(page.locator('.total')).toContainText('376.50');
  await expect(expected).toContainText('374.50');
  await page.goto('/home');
  await expect(expected).toContainText('374.50');
  await page.goto('/more/expenses');
  await page.locator('.entry').filter({ hasText: 'Shop cash' }).click();
  await page.getByLabel('Amount (Rs.)').fill('50');
  await page.getByText('Save expense').click();
  await expect(expected).toContainText('450.00');
  await page.locator('.entry').filter({ hasText: 'Shop cash' }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByText('Delete expense').click();
  await expect(expected).toContainText('500.00');
});

test('backdated expenses use their own daily opening and category', async ({ page }) => {
  await page.goto('/more/expenses');
  await page.getByText('Manage expense categories').click();
  await page.getByLabel('Category name').fill('Garden tools');
  await page.getByText('Add category').click();
  await expect(page.getByLabel('Category name')).toHaveValue('');
  await page.getByText('+ Add expense').click();
  await page.getByText('Category · Food').click();
  await page.getByRole('button', { name: 'Garden tools' }).click();
  await expect(page.getByText('Category · Garden tools')).toBeVisible();
  await page.getByLabel('Amount (Rs.)').fill('35.75');
  await page.getByLabel('Expense date').fill('2024-02-29');
  await page.getByText('Save expense').click();
  await expect(page.locator('.entry')).toContainText('Garden tools');
  await expect(page.locator('app-cash')).toContainText('-35.75');
  await page.getByText('Set opening cash').click();
  await page.getByLabel('Opening cash (Rs.)').fill('100');
  await page.getByText('Save opening cash').click();
  await expect(page.locator('app-cash')).toContainText('64.25');
  await page.getByLabel('Period').selectOption('Today');
  await expect(page.getByText('No matching expenses.')).toBeVisible();
  await expect(page.locator('app-cash')).not.toContainText('64.25');
});

test('dashboard filters historical costs and shows daily cash only for one day', async ({ page }) => {
  await page.goto('/more/expenses');
  await page.getByText('+ Add expense').click();
  await page.getByLabel('Amount (Rs.)').fill('125.50');
  await page.getByLabel('Payment source').selectOption('Bank account');
  await page.getByLabel('Expense date').fill('2024-02-29');
  await page.getByText('Save expense').click();
  await expect(page.locator('.entry')).toContainText('125.50');
  await page.goto('/home');
  await page.getByLabel('View period').selectOption('Custom range');
  await page.getByLabel('From', { exact: true }).fill('2024-02-01');
  await page.getByLabel('To', { exact: true }).fill('2024-02-29');
  await expect(page.locator('.net')).toContainText('− Rs. 125.50');
  await expect(page.locator('app-cash')).not.toContainText('Opening cash');
  await page.getByRole('button', { name: /Total expenses/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Bank account');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByLabel('From', { exact: true }).fill('2024-03-01');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('View period').selectOption('Today');
  await expect(page.locator('app-cash')).toContainText('Opening cash');
  await expect(page.locator('.net')).toContainText('Rs. 0.00');
  await page.getByLabel('Choose day').fill('2024-02-29');
  await expect(page.locator('.net')).toContainText('− Rs. 125.50');
  await page.getByRole('link', { name: /Expenses/ }).click();
  await expect(page.locator('.entry')).toContainText('125.50');
});
