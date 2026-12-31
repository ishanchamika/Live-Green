import { expect, test } from '@playwright/test';

test('Drive snapshots support manual restore and first-launch recovery after clearing data', async ({ page }) => {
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
  await page.goto('/');
  await page.getByText('Start fresh').click();
  await expect(page.getByText('Shop overview')).toBeVisible();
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
  await page.goto('/more/expenses');
  await page.getByText('+ Add expense').click();
  await page.getByLabel('Amount (Rs.)').fill('75.25');
  await button('Save expense').click();
  await expect(page.locator('.entry')).toContainText('75.25');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('drive-dirty'))).toBeNull();
  const updated = Buffer.from(await page.evaluate(() => localStorage.getItem('snapshot') ?? ''), 'base64');
  await page.goto('/more/backup');
  await page.locator('summary').click();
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

  // A missing setup flag alone must never trigger recovery over existing records.
  await page.evaluate(() => localStorage.clear());
  await page.goto('/home');
  await expect(page.getByText('Shop overview')).toBeVisible();
  await expect(page.locator('.net')).toContainText('75.25');
  // Simulate Android clearing all app data, including stored credentials.
  await page.evaluate(async () => {
    localStorage.clear();
    for (const name of ['live-green', 'livegreen-automation']) {
      const request = indexedDB.deleteDatabase(name);
      await new Promise<void>((resolve, reject) => {
        request.onsuccess = () => resolve();
        request.onerror = request.onblocked = () => reject(new Error('Could not clear test data'));
      });
    }
  });
  await page.reload();
  await expect(page.getByText('Welcome to Live Green')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles([
    { name: 'A.livegreen', mimeType: 'application/octet-stream', buffer: updated },
    { name: 'Z.livegreen', mimeType: 'application/octet-stream', buffer },
  ]);
  await page.getByLabel('Original backup password').fill('incorrect-password');
  await button('Restore shop').click();
  await expect(page.getByRole('alert')).toContainText('Incorrect password');
  await page.getByLabel('Original backup password').fill(password);
  await button('Restore shop').click();
  await expect(page.getByText('Shop restored')).toBeVisible({ timeout: 20000 });
  await button('Open shop').click();
  await expect(page.locator('.net')).toContainText('75.25');
  await page.reload();
  await expect(page.getByText('Shop overview')).toBeVisible();
});
