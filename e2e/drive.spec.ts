import { expect, test } from '@playwright/test';

test('automatic Drive snapshot opens in manual restore', async ({ page }) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    let data = '';
    Object.assign(window, {
      LiveGreenDrive: {
        enabled: () => !!localStorage.getItem('on'),
        connect: () => {
          localStorage.setItem('on', '1');
          return true;
        },
        disable: () => localStorage.removeItem('on'),
        append: (chunk: string, first: boolean) => {
          data = (first ? '' : data) + chunk;
          return true;
        },
        queue: () => {
          localStorage.setItem('snapshot', data);
          localStorage.setItem('status', '0|Waiting|queued');
          return true;
        },
        status: () => localStorage.getItem('status') ?? '0|Waiting|',
      },
    });
  });
  await page.goto('/more/backup');
  await page.locator('summary').click();
  await page.getByLabel('Apps Script URL').fill('https://script.google.com/macros/s/test/exec');
  await page.getByLabel('Upload key').fill('a'.repeat(64));
  const password = 'test drive backup';
  await page.getByLabel('Drive backup password', { exact: true }).fill(password);
  await page.getByLabel('Repeat backup password', { exact: true }).fill(password);
  await page.getByText('Connect and back up').click();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const change = async (value: string) => page.evaluate((v) => localStorage.setItem('status', v), value);
  await expect(page.getByText('Backup queued')).toBeVisible({ timeout: 20000 });
  await page.reload();
  await page.locator('summary').click();
  await expect(button('Backup pending…')).toBeDisabled();
  await change('1000|Verified|success');
  await expect(page.getByText('✓ Backup successful')).toBeVisible();
  await button('Back up now').click();
  await button('Cancel').click();
  await expect(button('Back up now')).toBeEnabled();
  await button('Back up now').click();
  await button('Create backup').click();
  await expect(page.getByText('Backup queued')).toBeVisible();
  await change('1000|Uploading|uploading');
  await expect(page.getByText('Uploading to Google Drive…')).toBeVisible();
  await expect(button('Backup pending…')).toBeDisabled();
  await change('1000|Android will retry|retry');
  await expect(page.getByText('Backup not confirmed')).toBeVisible();
  await expect(button('Backup pending…')).toBeDisabled();
  await change('2000|Verified|success');
  await expect(page.getByText('✓ Backup successful')).toBeVisible();
  const buffer = Buffer.from(await page.evaluate(() => localStorage.getItem('snapshot') ?? ''), 'base64');
  expect(buffer.subarray(0, 10).toString()).toBe('LIVEGREEN1');
  await button('Disconnect Drive').click();
  await button('Cancel').click();
  await button('Disconnect Drive').click();
  await button('Disconnect').click();
  await expect(page.getByText(/Drive disconnected/)).toBeVisible();
  await page.locator('summary').click();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'snapshot.livegreen', mimeType: 'application/octet-stream', buffer });
  await page.getByLabel('Backup password', { exact: true }).fill(password);
  await page.getByText('Check backup', { exact: true }).click();
  await expect(page.locator('p[role=status]')).toContainText('Backup checked', { timeout: 20000 });
});
