import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { fillLogin, login, type USERS } from "./auth";

/** Apoderada sembrada con 3 hijos de la micro red Belén (cuenta `usuario`). */
export const HIJOS_DE_MARIA = ["Valentina", "Mateo", "Luciana"];

/** Otro padre sembrado (entra con su DNI): su único hijo es Diego Rojas Palomino. */
export const OTRO_PADRE = { username: "40031676", password: "Padre123!" };

export type Sesion = { context: BrowserContext; page: Page };

/** Cada persona en su propio contexto: cookies separadas, como dos navegadores distintos. */
export async function sesion(browser: Browser, who: keyof typeof USERS | "otroPadre"): Promise<Sesion> {
  const context = await browser.newContext();
  const page = await context.newPage();
  if (who === "otroPadre") {
    await fillLogin(page, OTRO_PADRE.username, OTRO_PADRE.password);
    await expect(page).toHaveURL(/\/dashboard/);
  } else {
    await login(page, who);
  }
  return { context, page };
}

export async function irA(page: Page, seccion: "Mis hijos" | "Mis reclamos" | "Reclamos") {
  await page.getByRole("navigation").getByRole("button", { name: seccion }).click();
  await expect(page.getByRole("heading", { level: 1, name: seccion })).toBeVisible();
}

export const tarjetaHijo = (page: Page, nombre: string) =>
  page.getByRole("button", { name: new RegExp(`${nombre}.*Ver seguimiento`) });

/** PDF mínimo (firma y fin válidos); `marca` hace único su contenido. */
export const pdf = (marca: string) =>
  Buffer.from(`%PDF-1.4\n% ${marca}\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n`, "latin1");

/** Pide un archivo desde el navegador, con las cookies de esa sesión. */
export async function descargar(page: Page, href: string) {
  return page.evaluate(async (url) => {
    const res = await fetch(url, { cache: "no-store" });
    const bytes = Array.from(new Uint8Array(await res.arrayBuffer()));
    return { status: res.status, disposition: res.headers.get("content-disposition"), bytes };
  }, href);
}
