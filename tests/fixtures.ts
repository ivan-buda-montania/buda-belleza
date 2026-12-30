import { expect, test as base, type Page } from '@playwright/test';

/** Tests never leave the machine: stock photos and WhatsApp itself are stubbed. */
export const test = base.extend<{ stubNetwork: void; noErrors: void }>({
  stubNetwork: [
    async ({ context }, use) => {
      await context.route(/^https:\/\/wa\.me\//, (route) =>
        route.fulfill({ contentType: 'text/html', body: 'WhatsApp' }),
      );
      await context.route(/^https:\/\/images\.unsplash/, (route) => route.abort());
      await use();
    },
    { auto: true },
  ],
  /** Also catches a browser that writes a page differently from the server. */
  noErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

/** Pages arrive as when the server cannot read the catalog: empty, for the app to write. */
export const withoutServerContent = (page: Page) =>
  page.route('**', async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const { origin } = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `${origin}/admin` }) });
  });

/** Runs an action that opens WhatsApp and returns the number and prefilled message. */
export async function whatsappFrom(page: Page, action: () => Promise<unknown>) {
  const [popup] = await Promise.all([page.waitForEvent('popup'), action()]);
  await popup.waitForURL(/wa\.me/);
  const url = new URL(popup.url());
  await popup.close();
  return { number: url.pathname.slice(1), text: url.searchParams.get('text') ?? '' };
}

export { expect };
