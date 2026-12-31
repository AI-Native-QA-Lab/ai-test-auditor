import { test, expect } from '@playwright/test';

class CheckoutPage {
  constructor(readonly page) {}
  async open() {
    await this.page.goto('/checkout');
  }
}

test('opens checkout', async ({ page }) => {
  const checkout = new CheckoutPage(page);
  await checkout.open();
  await expect(page.getByRole('status')).toHaveText('Ready');
});
