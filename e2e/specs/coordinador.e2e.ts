import { expect, test, type Page } from "@playwright/test";
import { fillLogin, login } from "../helpers/auth";
import {
  api,
  createChild,
  createGuardian,
  menu,
  openSection,
  openSicnaTab,
  unique,
  uniqueDni,
} from "../helpers/coordinador-area";

const dialog = (page: Page) => page.getByRole("dialog");
const toast = (page: Page) => page.getByRole("status");
const search = (page: Page) => page.getByRole("textbox", { name: /Buscar/ });

test.describe("Coordinador", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "coordinador");
  });

  test.describe("Menú y permisos", () => {
    test("ve solo sus secciones y ninguna de administrador", async ({ page }) => {
      for (const name of ["Seguimiento", "Padres", "Niños", "Paquetes", "Reclamos"]) {
        await expect(menu(page).getByRole("button", { name, exact: true })).toBeVisible();
      }
      for (const name of ["Panel general", "Usuarios", "Territorio", "Prestaciones", "Estadísticas", "Seguridad"]) {
        await expect(menu(page).getByRole("button", { name, exact: true })).toHaveCount(0);
      }
    });

    test("la API le niega las operaciones de administrador", async ({ page }) => {
      for (const [method, path] of [
        ["GET", "/users"],
        ["GET", "/roles"],
        ["GET", "/permissions"],
        ["GET", "/audit-logs"],
        ["GET", "/sessions"],
        ["GET", "/devices"],
        ["POST", "/regions"],
      ] as const) {
        const res = await api(page, method, path, method === "POST" ? {} : undefined);
        expect(res.status, `${method} ${path}`).toBe(403);
      }
    });
  });

  test.describe("Padres y apoderados", () => {
    // BUG: el coordinador puede registrar un padre, pero solo "ve" padres con algún hijo en su
    // territorio (spec 007, escenario 5). El recién creado no tiene hijos, así que la ficha que se abre
    // tras guardar dice "Este padre ya no existe o fue dado de baja" y tampoco sale en la lista.
    test("al registrar un padre nuevo se abre su ficha", async ({ page }) => {
      test.fail(true, "Un padre sin hijos queda invisible para el coordinador que lo acaba de crear");
      const name = `Apoderado ${unique()}`;

      await openSection(page, "Padres");
      await page.getByRole("button", { name: "Nuevo padre" }).click();
      await dialog(page).getByLabel(/Nombres y apellidos/).fill(name);
      await dialog(page).getByLabel(/^DNI/).fill(uniqueDni());
      await dialog(page).getByLabel("Celular").fill("987654321");
      await dialog(page).getByRole("button", { name: "Registrar padre" }).click();

      await expect(dialog(page)).toHaveCount(0);
      await expect(page.getByRole("heading", { name })).toBeVisible();
    });

    test("busca, edita y da de baja a un padre con un hijo en su territorio", async ({ page }) => {
      const guardian = await createGuardian(page);
      const child = await createChild(page);
      const link = await api(page, "POST", "/child-guardians", {
        child_id: child.id,
        guardian_id: guardian.id,
        relationship: "Madre",
      });
      expect(link.status, JSON.stringify(link.body)).toBeLessThan(300);

      await openSection(page, "Padres");
      await openSicnaTab(page);
      await search(page).fill(guardian.dni);
      const row = page.getByRole("row").filter({ hasText: guardian.dni });
      await expect(row).toContainText(guardian.full_name);

      await row.getByRole("button", { name: `Editar ${guardian.full_name}` }).click();
      await dialog(page).getByLabel("Celular").fill("911222333");
      await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
      await expect(toast(page)).toContainText("Datos del padre actualizados");
      await expect(row).toContainText("911222333");

      await row.getByRole("button", { name: `Eliminar ${guardian.full_name}` }).click();
      await dialog(page).getByRole("button", { name: "Dar de baja" }).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(page.getByText("No hay padres para esta búsqueda.")).toBeVisible();
    });

    test("no permite dos padres con el mismo DNI", async ({ page }) => {
      const existing = await createGuardian(page);

      await openSection(page, "Padres");
      await page.getByRole("button", { name: "Nuevo padre" }).click();
      await dialog(page).getByLabel(/Nombres y apellidos/).fill(`Duplicado ${unique()}`);
      await dialog(page).getByLabel(/^DNI/).fill(existing.dni);
      await dialog(page).getByRole("button", { name: "Registrar padre" }).click();

      await expect(toast(page)).toBeVisible();
      await expect(toast(page)).toContainText(/DNI|ya/i);
      await expect(dialog(page)).toBeVisible();
    });

    test("un DNI incompleto no se envía", async ({ page }) => {
      await openSection(page, "Padres");
      await page.getByRole("button", { name: "Nuevo padre" }).click();
      await dialog(page).getByLabel(/Nombres y apellidos/).fill(`Incompleto ${unique()}`);
      const dniInput = dialog(page).getByLabel(/^DNI/);
      await dniInput.fill("1234");
      await dialog(page).getByRole("button", { name: "Registrar padre" }).click();

      await expect(dialog(page)).toBeVisible();
      expect(await dniInput.evaluate((el: HTMLInputElement) => el.validity.patternMismatch)).toBe(true);
    });

    test("crea la cuenta del portal y el padre puede entrar con ella", async ({ page, browser }) => {
      const name = `Apoderada ${unique()}`;
      const dni = uniqueDni();
      const password = `Clave-${unique()}-2026`;

      await openSection(page, "Padres");
      await page.getByRole("button", { name: "Nuevo padre" }).click();
      await dialog(page).getByLabel(/Nombres y apellidos/).fill(name);
      await dialog(page).getByLabel(/^DNI/).fill(dni);
      await dialog(page).getByLabel(/Crear su cuenta/).check();
      await dialog(page).getByLabel(/^Contraseña/).fill(password);
      await dialog(page).getByRole("button", { name: "Registrar padre" }).click();
      await expect(dialog(page)).toHaveCount(0);

      const other = await browser.newContext();
      const parent = await other.newPage();
      await fillLogin(parent, dni, password);
      await expect(parent).toHaveURL(/\/dashboard/);
      await other.close();
    });
  });

  test.describe("Niños", () => {
    test("busca un niño del padrón, corrige sus datos y lo da de baja", async ({ page }) => {
      const child = await createChild(page);
      const renamed = unique();

      await openSection(page, "Niños");
      await openSicnaTab(page);
      await search(page).fill(child.padron_code);
      const row = page.getByRole("row").filter({ hasText: child.padron_code });
      await expect(row).toContainText(child.first_names);
      await expect(row).toContainText("Sin padre");

      await row.getByRole("button", { name: /^Editar / }).click();
      await dialog(page).getByLabel(/^Nombres/).fill(renamed);
      await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
      await expect(toast(page)).toContainText("Datos del niño actualizados");
      await expect(row).toContainText(renamed);

      await row.getByRole("button", { name: /^Eliminar / }).click();
      await dialog(page).getByRole("button", { name: "Dar de baja" }).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(page.getByText("No hay niños para esta búsqueda.")).toBeVisible();
    });

    test("la API rechaza una fecha de nacimiento futura", async ({ page }) => {
      const child = await createChild(page);
      const tomorrow = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
      const res = await api(page, "POST", "/children", {
        padron_code: `E2E-${unique()}`,
        first_names: unique(),
        last_names: unique(),
        birth_date: tomorrow,
        birth_condition: "none",
        health_facility_id: child.facilityId,
      });
      expect(res.status).toBe(400);
    });

    test("cambia el parentesco y desvincula a un hijo sin borrarlo", async ({ page }) => {
      const guardian = await createGuardian(page);
      const child = await createChild(page);
      const link = await api(page, "POST", "/child-guardians", {
        child_id: child.id,
        guardian_id: guardian.id,
        relationship: "Madre",
      });
      expect(link.status, JSON.stringify(link.body)).toBeLessThan(300);

      await openSection(page, "Padres");
      await openSicnaTab(page);
      await search(page).fill(guardian.dni);
      await page.getByRole("row").filter({ hasText: guardian.dni }).getByRole("button", { name: "Ficha", exact: true }).click();

      const row = page.getByRole("row").filter({ hasText: child.padron_code });
      const relationship = row.getByRole("combobox", { name: /Parentesco con/ });
      await expect(relationship).toHaveValue("Madre");
      await relationship.selectOption({ index: 1 });
      await expect(toast(page)).toContainText("Parentesco actualizado");

      await row.getByRole("button", { name: /^Desvincular/ }).click();
      await dialog(page).getByRole("button", { name: "Desvincular" }).click();
      await expect(toast(page)).toContainText("Hijo desvinculado");
      await expect(row).toHaveCount(0);

      const still = await api(page, "GET", `/children/${child.id}`);
      expect(still.status).toBe(200);
    });
  });

  test.describe("Controles CRED", () => {
    async function openControls(page: Page, padron: string) {
      await openSection(page, "Niños");
      await openSicnaTab(page);
      await search(page).fill(padron);
      await page.getByRole("row").filter({ hasText: padron }).getByRole("button", { name: "Controles" }).click();
      await expect(page.getByText(`Padrón ${padron}`)).toBeVisible();
    }

    /** Primera fila de prestación que todavía ofrece "Registrar". */
    const pendingRow = (page: Page) =>
      page.getByRole("row").filter({ has: page.getByRole("button", { name: "Registrar", exact: true }) }).first();

    test("registra, edita y elimina un control", async ({ page }) => {
      const child = await createChild(page);
      await openControls(page, child.padron_code);

      const code = (await pendingRow(page).locator("p.font-mono").innerText()).trim();
      const row = page.getByRole("row").filter({ has: page.getByText(code, { exact: true }) });
      await row.getByRole("button", { name: "Registrar" }).click();
      await dialog(page).getByRole("button", { name: "Registrar control" }).click();
      await expect(toast(page)).toContainText("Control registrado");
      await expect(row).toContainText(/Cumplid|Realizad|Complet/i);
      // Con el control guardado ya no se puede registrar otro para la misma prestación.
      await expect(row.getByRole("button", { name: "Registrar" })).toHaveCount(0);

      await row.getByRole("button", { name: /^Editar / }).click();
      await dialog(page).getByLabel("Lote").fill("LOTE-E2E");
      await dialog(page).getByRole("button", { name: "Guardar cambios" }).click();
      await expect(toast(page)).toContainText("Control actualizado");

      await row.getByRole("button", { name: /^Eliminar / }).click();
      await dialog(page).getByRole("button", { name: "Eliminar", exact: true }).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(row.getByRole("button", { name: "Registrar" })).toBeVisible();
    });

    test("no deja registrar una atención anterior al nacimiento", async ({ page }) => {
      const child = await createChild(page);
      const [year, month, day] = child.birth.split("-").map(Number);
      // Un día que cae en el mismo año de nacimiento pero antes de nacer.
      test.skip(month === 1 && day === 1, "nacido el 1 de enero: no hay fecha anterior en el mismo año");
      await openControls(page, child.padron_code);
      await pendingRow(page).getByRole("button", { name: "Registrar" }).click();

      const form = dialog(page);
      await form.getByLabel("Fecha de atención: día").selectOption("1");
      await form.getByLabel("Fecha de atención: mes").selectOption("1");
      await form.getByLabel("Fecha de atención: año").selectOption(String(year));
      await expect(form.getByText(/No puede ser antes del/)).toBeVisible();

      await form.getByRole("button", { name: "Registrar control" }).click();
      await expect(form).toBeVisible();
      const saved = await api(page, "GET", `/child-controls?child_id=${child.id}`);
      expect(saved.body.data.filter((c: { child_id: string }) => c.child_id === child.id)).toHaveLength(0);
    });

    test("la API rechaza fechas imposibles y controles duplicados", async ({ page }) => {
      const child = await createChild(page);
      await openControls(page, child.padron_code);
      await pendingRow(page).getByRole("button", { name: "Registrar" }).click();
      await dialog(page).getByRole("button", { name: "Registrar control" }).click();
      await expect(toast(page)).toContainText("Control registrado");

      const list = await api(page, "GET", `/child-controls?child_id=${child.id}`);
      const [control] = list.body.data.filter((c: { child_id: string }) => c.child_id === child.id);
      const base = { child_id: child.id, service_id: control.service_id, status: "completed" };

      const duplicate = await api(page, "POST", "/child-controls", { ...base, completed_date: control.completed_date });
      expect(duplicate.status).toBe(409);

      const before = await api(page, "PUT", `/child-controls/${control.id}`, { ...base, completed_date: "2000-01-01" });
      expect(before.status).toBe(400);

      const future = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
      const after = await api(page, "PUT", `/child-controls/${control.id}`, { ...base, completed_date: future });
      expect(after.status).toBe(400);
    });
  });

  test.describe("Seguimiento y catálogo", () => {
    test("la búsqueda sin coincidencias lo dice claramente", async ({ page }) => {
      await openSection(page, "Seguimiento");
      await page.getByRole("tab", { name: "Por hijo" }).click();
      await search(page).fill(`Nadie${unique()}`);
      await expect(page.getByText("Sin resultados.")).toBeVisible({ timeout: 30_000 });
    });

    test("abre el seguimiento de un niño de HIS-MINSA", async ({ page }) => {
      await openSection(page, "Seguimiento");
      await page.getByRole("tab", { name: "Por hijo" }).click();
      const first = page.locator("section ul li button").first();
      const empty = page.getByText("Sin resultados.");
      await expect(first.or(empty)).toBeVisible({ timeout: 30_000 });
      test.skip(await empty.isVisible(), "HIS-MINSA no tiene niños en el territorio del coordinador");
      await first.click();
      await expect(dialog(page)).toBeVisible({ timeout: 30_000 });
    });

    test("puede consultar los paquetes de atención", async ({ page }) => {
      await openSection(page, "Paquetes");
      await expect(page.getByRole("heading", { name: /Paquetes/i }).first()).toBeVisible();
    });
  });
});
