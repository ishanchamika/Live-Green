import { expect, test } from '@playwright/test';

test('encrypted backup, failed safety save, replacement and recovery', async ({ page }) => {
  test.setTimeout(150000);
  // Substitute only the OS dialog. The application still encrypts, writes and reads real Blob bytes.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async ({ suggestedName }: { suggestedName: string }) => {
        if (sessionStorage.getItem('cancel')) throw new Error('Cancelled');
        let blob = new Blob();
        return {
          name: suggestedName,
          getFile: async () => new File([blob], suggestedName),
          createWritable: async () => ({
            write: async (data: Blob) => {
              blob = data;
            },
            close: async () => {
              const bytes = new Uint8Array(await blob.arrayBuffer());
              let text = '';
              for (const byte of bytes) text += String.fromCharCode(byte);
              sessionStorage.setItem('file', btoa(text));
            },
          }),
        };
      },
    });
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const pass = 'temporary test passphrase';
  const read = async () => Buffer.from((await page.evaluate(() => sessionStorage.getItem('file'))) ?? '', 'base64');
  await page.goto('/stock');
  await page.getByText('+ Add item').click();
  await page.getByLabel('Product name').fill('Private rose');
  await page.getByLabel('Category', { exact: true }).selectOption('Flowers');
  await page.getByLabel('Item code').fill('F21');
  await page.getByLabel('Selling price').fill('50');
  await page.getByLabel('Buying price per unit').fill('20');
  await page.getByLabel('Bought date').fill('2024-02-29');
  await page.getByLabel('Opening quantity').fill('5');
  await page
    .getByLabel('Photo from gallery')
    .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: await page.screenshot() });
  await expect(page.getByAltText('Product preview')).toBeVisible();
  await button('Save item').click();
  await expect(page.getByText('F21 saved.')).toBeVisible();
  await page.goto('/sell');
  await button('Add F21').click();
  await page.getByText('View cart').click();
  await page.getByLabel('Discount (optional)').selectOption('percent');
  await page.getByLabel('Discount percentage').fill('10');
  await page.getByLabel('Customer details').fill('Private customer');
  await button('Exact').click();
  await button('Complete sale').click();
  await button('Confirm sale').click();
  await expect(page.getByText('Cash receipt')).toBeVisible();
  await page.goto('/more/expenses');
  await page.getByText('+ Add expense').click();
  await page.getByLabel('Amount (Rs.)').fill('10');
  await button('Save expense').click();
  await expect(page.locator('.entry')).toContainText('10.00');
  await page.goto('/more');
  await page.getByText('Backup and restore').click();
  const status = page.getByRole('status');
  await button('Prepare backup').click();
  await expect(status).toContainText('10 characters');
  await page.getByLabel('Backup password').fill(pass);
  await page.getByLabel('Repeat password').fill(pass);
  await button('Prepare backup').click();
  await button('Choose destination and save').click();
  await expect(status).toContainText('saved and verified');
  const exported = await read();
  expect(exported.length).toBeGreaterThan(500);
  expect(exported.includes('Private')).toBeFalsy();
  expect(exported.includes(pass)).toBeFalsy();
  await page.goto('/more/expenses');
  await page.locator('.entry').click();
  page.once('dialog', (dialog) => dialog.accept());
  await button('Delete expense').click();
  await expect(page.getByText('No matching expenses.')).toBeVisible();
  await page.goto('/stock');
  await button('Edit F21').click();
  await page.getByLabel('Product name').fill('Changed rose');
  await button('Save changes').click();
  await expect(page.getByText('F21 updated.')).toBeVisible();
  await page.goto('/more/backup');
  await button('Restore').click();
  const open = async (buffer: Buffer, password: string) => {
    await page
      .getByLabel('Backup file')
      .setInputFiles({ name: 'shop.livegreen', mimeType: 'application/octet-stream', buffer });
    await page.getByLabel('Backup password').fill(password);
    await button('Check backup').click();
  };
  await open(exported, 'wrong test password');
  await expect(status).toContainText('Incorrect password');
  const damaged = Buffer.from(exported);
  damaged[damaged.length - 1] ^= 1;
  await open(damaged, pass);
  await expect(status).toContainText('damaged');
  await open(exported, pass);
  await page.evaluate(() => sessionStorage.setItem('cancel', '1'));
  await button('Save safety copy').click();
  await expect(status).toContainText('cancelled');
  await expect(button('Replace all records')).toHaveCount(0);
  await page.evaluate(() => sessionStorage.removeItem('cancel'));
  const replace = async () => {
    await button('Save safety copy').click();
    await expect(status).toContainText('Safety copy saved');
    const copy = await read();
    await page.getByLabel('Type restore').fill('RESTORE');
    await expect(button('Replace all records')).toBeDisabled();
    await page.getByLabel('Type restore').fill('restore');
    await button('Replace all records').click();
    await expect(status).toContainText('Restore complete', { timeout: 15000 });
    return copy;
  };
  const safety = await replace();
  await page.goto('/more/expenses');
  await expect(page.locator('.entry')).toContainText('10.00');
  await page.goto('/stock');
  await expect(page.getByAltText('Private rose F21')).toBeVisible();
  await expect(page.getByText('In stock · 4')).toBeVisible();
  await page.goto('/sell');
  await button('Past bills').click();
  await page.locator('.bill').click();
  await expect(page.getByText('Private customer')).toBeVisible();
  await expect(page.getByText('Discount (10%)')).toBeVisible();
  await page.goto('/more/backup');
  await button('Restore').click();
  await open(safety, pass);
  await replace();
  await page.goto('/stock');
  await expect(page.getByAltText('Changed rose F21')).toBeVisible();
});
