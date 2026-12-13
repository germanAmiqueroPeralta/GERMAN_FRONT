import { expect, type Page } from "@playwright/test";

/** Backend de las pruebas (ver playwright.config.ts). Solo se usa para preparar datos y probar permisos. */
const API = "http://127.0.0.1:8104/api";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Sufijo solo de letras (los nombres no admiten cualquier cosa) y distinto en cada llamada. */
export const unique = () =>
  "Zz" + Array.from({ length: 8 }, () => LETTERS[Math.floor(Math.random() * 26)].toLowerCase()).join("");

export const uniqueDni = () => "7" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0");

/** Llama a la API con la sesión que ya tiene abierta el navegador. */
export async function api(page: Page, method: "GET" | "POST" | "PUT" | "DELETE", path: string, data?: unknown) {
  const cookie = (await page.context().cookies()).find((c) => c.name.endsWith("access_token"));
  expect(cookie, "cookie de sesión").toBeTruthy();
  const res = await page.request.fetch(`${API}${path}`, {
    method,
    data,
    headers: { Cookie: `access_token=${cookie!.value}` },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status(), body };
}

async function created(page: Page, path: string, data: unknown) {
  const res = await api(page, "POST", path, data);
  expect(res.status, `POST ${path}: ${JSON.stringify(res.body)}`).toBeLessThan(300);
  return res.body.data;
}

export async function createGuardian(page: Page) {
  const full_name = `Apoderada ${unique()}`;
  const dni = uniqueDni();
  const data = await created(page, "/guardians", { full_name, dni });
  return { id: data.id as string, full_name, dni };
}

/** Niño propio de la prueba, nacido hace `ageDays` días, en un establecimiento del alcance del coordinador. */
export async function createChild(page: Page, ageDays = 400) {
  const facilities = await api(page, "GET", "/health-facilities");
  const children = await api(page, "GET", "/children");
  // Los niños que el coordinador ya ve están en su territorio: se reutiliza uno de esos establecimientos.
  const facilityId: string = children.body.data?.[0]?.health_facility_id ?? facilities.body.data[0].id;
  const first_names = unique();
  const last_names = `Prueba ${unique()}`;
  const birth = new Date(Date.now() - ageDays * 86_400_000).toISOString().slice(0, 10);
  const padron_code = `E2E-${unique()}`;
  const data = await created(page, "/children", {
    padron_code,
    first_names,
    last_names,
    birth_date: birth,
    gender: "F",
    birth_condition: "none",
    health_facility_id: facilityId,
  });
  return { id: data.id as string, first_names, last_names, padron_code, birth, facilityId };
}

export const menu = (page: Page) => page.locator("aside nav");

export async function openSection(page: Page, name: string) {
  await menu(page).getByRole("button", { name, exact: true }).click();
}

/** Pestaña de registros propios de SICNA en Padres y en Niños (por defecto se muestra HIS-MINSA). */
export async function openSicnaTab(page: Page) {
  await page.getByText("Registrados en SICNA", { exact: true }).click();
}
