import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT ?? 'playwright');
const proxy = process.env.APP_URL && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
export const chromium = { launch: () => pw.chromium.launch({ proxy }) };
export const URL_ = process.env.APP_URL ?? 'http://localhost:4173/';
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

export async function open(browser, opts = PHONE) {
  const context = await browser.newContext({ locale: 'de-AT', ...opts });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  await page.goto(URL_);
  return page;
}
export const key = (page, name) => page.locator('.input').getByRole('button', { name, exact: true }).click();
export async function visit(page, total, answer) {
  for (const d of String(total)) await key(page, d);
  await page.locator('.key.ok').click();
  if (answer !== undefined) await page.locator('.ask-keys').getByRole('button', { name: String(answer) }).click();
}
export async function addPlayers(page, names) {
  for (const n of names) {
    await page.getByRole('button', { name: 'Hinzufügen' }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill(n);
    await page.getByRole('button', { name: 'Speichern' }).click();
  }
}
