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
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Garden tools');
  await expect(page.getByRole('combobox', { name: 'Category', exact: true })).toHaveValue('Garden tools');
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
