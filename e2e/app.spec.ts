import { expect, test } from '@playwright/test';

test.use({ geolocation: { latitude: 18.4861, longitude: -69.9312 }, permissions: ['geolocation'] });

test('muestra latitud, longitud y precisión', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Obtener ubicación' }).click();
  await expect(page.locator('ion-content')).toContainText('18.486100');
  await expect(page.locator('ion-content')).toContainText('-69.931200');
  await expect(page.locator('ion-content')).toContainText('Precisión');
});
