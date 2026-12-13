import { expect, type Page } from "@playwright/test";

/** Cuentas que crea `python -m scripts.seed` en desarrollo (solo datos de prueba). */
export const USERS = {
  admin: { username: "admin", password: "Admin123!" },
  coordinador: { username: "coordinador", password: "Coord123!" },
  /** Apoderada de prueba con hijos registrados (María Huamán Quispe). */
  padre: { username: "usuario", password: "Usuario123!" },
} as const;

export async function fillLogin(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByPlaceholder("Escribe tu usuario").fill(username);
  await page.getByPlaceholder("Escribe tu contraseña").fill(password);
  await page.getByRole("button", { name: "Ingresar al portal" }).click();
}

export async function login(page: Page, who: keyof typeof USERS) {
  await fillLogin(page, USERS[who].username, USERS[who].password);
  await expect(page).toHaveURL(/\/dashboard/);
}
