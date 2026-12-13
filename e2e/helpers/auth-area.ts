import { expect, request, type Page } from "@playwright/test";
import { USERS } from "./auth";

const API_URL = "http://127.0.0.1:8104/api";

export const SESSION_COOKIE = /^(__Host-)?access_token$/;

/** Cumple la política de contraseñas: no es común ni contiene DNI, nombre o el nombre del sistema. */
export const NEW_PASSWORD = "Zafiro-Nube-7731!";

export function randomDni() {
  return String(70_000_000 + Math.floor(Math.random() * 9_999_999));
}

/** Niño sembrado al que se vincula la cuenta nueva (se lee por API: su fecha depende del día del seed). */
export async function seededChild(padronCode = "PAD-0250368") {
  const api = await request.newContext();
  try {
    const res = await api.post(`${API_URL}/auth/login`, { data: USERS.admin });
    expect(res.ok()).toBeTruthy();
    const list = await api.get(`${API_URL}/children`);
    expect(list.ok()).toBeTruthy();
    const body = await list.json();
    const rows: { padron_code: string; birth_date: string }[] = body.data?.items ?? body.data;
    const child = rows.find((row) => row.padron_code === padronCode);
    expect(child, `no existe el niño ${padronCode}`).toBeTruthy();
    return { code: padronCode, birthDate: child!.birth_date.slice(0, 10) };
  } finally {
    await api.dispose();
  }
}

type RegisterData = {
  dni: string;
  password?: string;
  confirm?: string;
  child: { code: string; birthDate: string };
};

export async function submitRegistration(page: Page, { dni, password = NEW_PASSWORD, confirm = password, child }: RegisterData) {
  await page.goto("/registro");
  await page.locator('input[name="dni"]').fill(dni);
  await page.locator('input[name="full_name"]').fill("Elvira Prueba Extremo");
  await page.locator('input[name="child_identifier"]').fill(child.code);
  const [year, month, day] = child.birthDate.split("-");
  await page.getByLabel("Fecha de nacimiento: año").selectOption(year);
  await page.getByLabel("Fecha de nacimiento: mes").selectOption(String(Number(month)));
  await page.getByLabel("Fecha de nacimiento: día").selectOption(String(Number(day)));
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="password_confirm"]').fill(confirm);
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
}
