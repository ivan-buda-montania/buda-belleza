import { test as base, type Page } from '@playwright/test';

/** Tests never leave the machine: fonts, stock photos and WhatsApp itself are stubbed. */
export const test = base.extend<{ stubNetwork: void }>({
  stubNetwork: [
    async ({ context }, use) => {
      await context.route(/^https:\/\/wa\.me\//, (route) =>
        route.fulfill({ contentType: 'text/html', body: 'WhatsApp' }),
      );
      await context.route(/^https:\/\/(fonts\.|images\.unsplash)/, (route) => route.abort());
      await use();
    },
    { auto: true },
  ],
});

/** Runs an action that opens WhatsApp and returns the number and prefilled message. */
export async function whatsappFrom(page: Page, action: () => Promise<unknown>) {
  const [popup] = await Promise.all([page.waitForEvent('popup'), action()]);
  await popup.waitForURL(/wa\.me/);
  const url = new URL(popup.url());
  await popup.close();
  return { number: url.pathname.slice(1), text: url.searchParams.get('text') ?? '' };
}

export { expect } from '@playwright/test';
