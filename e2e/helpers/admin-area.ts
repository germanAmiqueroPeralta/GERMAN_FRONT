import { expect, type Browser, type Locator, type Page } from "@playwright/test";

/** Letras únicas por ejecución (los códigos de permiso solo admiten minúsculas y "_"). */
export const uid = () =>
  Array.from(Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36))
    .map((c) => (/\d/.test(c) ? "abcdefghij"[Number(c)] : c))
    .join("")
    .slice(-8);

/** Abre una pantalla del menú lateral, desplegando su grupo si está plegado. */
export async function goTo(page: Page, item: string, group?: string) {
  const nav = page.getByRole("navigation").first();
  const target = nav.locator("button:not([aria-expanded])").filter({ hasText: new RegExp(`^${item}(\\d+)?$`) });
  if (group && !(await target.isVisible())) {
    await nav.locator("button[aria-expanded]").filter({ hasText: group }).click();
  }
  await target.click();
}

export const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });

export const toast = (page: Page, text: string | RegExp) => page.getByRole("status").filter({ hasText: text });

export const row = (page: Page, text: string): Locator => page.getByRole("row").filter({ hasText: text });

/** Segundo navegador independiente (otra persona), sin las cookies del administrador. */
export async function newPerson(browser: Browser) {
  const context = await browser.newContext();
  return { context, page: await context.newPage() };
}

export async function expectDashboard(page: Page) {
  await expect(page).toHaveURL(/\/dashboard/);
}
