import { expect, test, type Browser, type Page } from "@playwright/test";
import { fillLogin, login } from "../helpers/auth";
import { expectDashboard, goTo, heading, newPerson, row, toast, uid } from "../helpers/admin-area";

const PASSWORD = "Temporal-Clave-7391";
const NEW_PASSWORD = "Definitiva-Clave-8452";

/** Crea desde la interfaz un coordinador propio de la prueba. Devuelve nombre y usuario. */
async function createStaffUser(page: Page) {
  const id = uid();
  const user = { name: `Prueba Admin ${id}`, username: `e2eadm_${id}` };
  await goTo(page, "Usuarios", "Usuarios");
  await page.getByRole("button", { name: "Nuevo usuario" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Rol/).selectOption({ label: "Coordinador de salud" });
  await dialog.getByLabel(/^Nombres y apellidos/).fill(user.name);
  await dialog.getByLabel(/^Usuario/).fill(user.username);
  await dialog.locator('input[name="password"]').fill(PASSWORD);
  await dialog.getByRole("checkbox").first().check();
  await dialog.getByRole("button", { name: "Crear usuario" }).click();
  await expect(toast(page, "Usuario creado")).toBeVisible();
  await expect(dialog).toBeHidden();
  await page.getByPlaceholder("Nombre, usuario, DNI o correo").fill(user.username);
  await expect(row(page, user.username)).toBeVisible();
  return user;
}

/** La persona nueva entra con la clave temporal y, si el sistema se lo pide, la cambia. */
async function firstLogin(browser: Browser, username: string) {
  const person = await newPerson(browser);
  await fillLogin(person.page, username, PASSWORD);
  await expectDashboard(person.page);
  const forced = person.page.getByRole("dialog").filter({ hasText: "Crea tu contraseña" });
  const menu = person.page.getByRole("navigation").first();
  await expect(forced.or(menu).first()).toBeVisible();
  let finalPassword = PASSWORD;
  if (await forced.isVisible()) {
    await forced.getByLabel(/^Contraseña actual/).fill(PASSWORD);
    await forced.getByLabel(/^Nueva contraseña/).fill(NEW_PASSWORD);
    await forced.getByLabel(/^Repite la nueva contraseña/).fill(NEW_PASSWORD);
    await forced.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(forced).toBeHidden();
    finalPassword = NEW_PASSWORD;
  }
  await expect(menu).toBeVisible();
  return { ...person, password: finalPassword };
}

test.describe("Administrador", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, "admin");
    await expect(heading(page, "Panel general")).toBeVisible();
  });

  test("el panel general muestra sus indicadores y lleva a cada pantalla", async ({ page }) => {
    await expect(page.getByRole("button", { name: /Cumplimiento CRED/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Niños en HIS-MINSA/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Atenciones registradas por mes" })).toBeVisible();
    await page.getByRole("button", { name: /Alertas de seguridad/ }).click();
    await expect(heading(page, "Alertas de riesgo")).toBeVisible();
  });

  test("usuarios: crear, ingresar con la cuenta nueva, bloquear y desactivar", async ({ page, browser }) => {
    test.setTimeout(150_000);
    const user = await createStaffUser(page);

    const person = await firstLogin(browser, user.username);
    const menu = person.page.getByRole("navigation").first();
    await expect(menu.getByRole("button", { name: "Seguimiento" })).toBeVisible();
    // Un coordinador no ve las pantallas de administración.
    await expect(menu.getByRole("button", { name: "Seguridad" })).toHaveCount(0);
    await expect(menu.getByRole("button", { name: "Usuarios" })).toHaveCount(0);
    await person.context.close();

    // Bloquear
    await page.getByRole("button", { name: `Editar ${user.name}` }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Bloquear acceso").check();
    await dialog.getByLabel("Motivo del bloqueo").fill("Prueba E2E de bloqueo");
    await dialog.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(toast(page, "Usuario actualizado")).toBeVisible();
    await expect(row(page, user.username)).toContainText("Bloqueado");

    const blocked = await newPerson(browser);
    await fillLogin(blocked.page, user.username, person.password);
    await expect(blocked.page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
    await expect(blocked.page).toHaveURL(/\/login/);
    await blocked.context.close();

    // Desactivar
    await page.getByRole("button", { name: `Eliminar ${user.name}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Desactivar" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(row(page, user.username)).toHaveCount(0);
  });

  test("usuarios: no permite repetir el nombre de usuario", async ({ page }) => {
    await goTo(page, "Usuarios", "Usuarios");
    await page.getByRole("button", { name: "Nuevo usuario" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Rol/).selectOption({ label: "Coordinador de salud" });
    await dialog.getByLabel(/^Nombres y apellidos/).fill("Duplicado De Prueba");
    await dialog.getByLabel(/^Usuario/).fill("coordinador");
    await dialog.locator('input[name="password"]').fill(PASSWORD);
    await dialog.getByRole("button", { name: "Crear usuario" }).click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test("roles: muestra los tres perfiles y sus permisos (sin guardar)", async ({ page }) => {
    await goTo(page, "Roles", "Usuarios");
    await expect(heading(page, "Roles")).toBeVisible();
    for (const role of ["admin", "health_staff", "guardian"]) {
      await expect(page.getByText(role, { exact: true })).toBeVisible();
    }
    const card = page.locator("section").filter({ hasText: "health_staff" });
    await expect(card).toContainText(/\d+ de \d+ permisos/);
    await card.getByRole("button", { name: "Editar permisos" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Buscar permiso").fill("child_control.post");
    await expect(dialog.getByRole("checkbox", { name: /child_control\.post/ })).toBeChecked();
    await dialog.getByLabel("Buscar permiso").fill("user.delete");
    await expect(dialog.getByRole("checkbox", { name: /user\.delete/ })).not.toBeChecked();
    await dialog.getByRole("button", { name: "Cerrar" }).click();
    await expect(dialog).toBeHidden();
  });

  test("permisos: crear uno nuevo; sin tenerlo asignado no se puede editar ni eliminar", async ({ page }) => {
    const code = `prueba_${uid()}.get`;
    await goTo(page, "Permisos", "Usuarios");
    await page.getByRole("button", { name: "Nuevo permiso" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Código/).fill(code);
    await dialog.getByLabel(/^Descripción/).fill("Permiso temporal E2E");
    await dialog.getByRole("button", { name: "Crear permiso" }).click();
    await expect(toast(page, "Permiso creado")).toBeVisible();
    await page.getByPlaceholder("Código, descripción o módulo").fill(code);
    await expect(row(page, code)).toContainText("Permiso temporal E2E");

    // Regla contra la escalada de privilegios: solo gestiona un permiso quien ya lo tiene en su rol.
    // Como el permiso recién creado no está asignado a ningún rol, el backend rechaza ambas acciones.
    await page.getByRole("button", { name: `Editar ${code}` }).click();
    await dialog.getByLabel(/^Descripción/).fill("Permiso editado E2E");
    await dialog.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await dialog.getByRole("button", { name: "Cerrar" }).click();
    await expect(row(page, code)).toContainText("Permiso temporal E2E");

    await page.getByRole("button", { name: `Eliminar ${code}` }).click();
    await dialog.getByRole("button", { name: "Eliminar" }).click();
    await expect(dialog.locator("span.text-destructive")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    await expect(row(page, code)).toBeVisible();
  });

  test("catálogo: crear un paquete con una prestación y retirarlos", async ({ page }) => {
    const id = uid().toUpperCase();
    const name = `Paquete E2E ${id}`;
    const service = `Prestacion E2E ${id}`;
    const dialog = page.getByRole("dialog");
    await goTo(page, "Paquetes", "Atención CRED");
    await page.getByRole("button", { name: "Nuevo paquete" }).click();
    await dialog.getByLabel(/^Código/).fill(`E2E_${id}`);
    await dialog.getByLabel(/^Nombre/).fill(name);
    // Edades fuera del rango de atención (0 a 11 años) para no aparecer en las fichas de otros niños.
    await dialog.getByLabel("Edad mínima", { exact: true }).fill("15");
    await dialog.getByLabel("Unidad de edad mínima").selectOption("anios");
    await dialog.getByLabel("Edad máxima", { exact: true }).fill("16");
    await dialog.getByLabel("Unidad de edad máxima").selectOption("anios");
    await dialog.getByRole("button", { name: "Crear paquete" }).click();
    await expect(toast(page, "Paquete creado")).toBeVisible();
    await expect(heading(page, name)).toBeVisible();
    await expect(page.getByText("Este paquete aún no tiene prestaciones.")).toBeVisible();

    await page.getByRole("button", { name: "Nueva prestación" }).click();
    await dialog.getByLabel(/^Código/).fill(`E2E_${id}_S1`);
    await dialog.getByLabel(/^Nombre/).fill(service);
    await dialog.getByRole("button", { name: "Crear prestación" }).click();
    await expect(toast(page, "Prestación creada")).toBeVisible();
    await expect(row(page, service)).toBeVisible();

    await page.getByRole("button", { name: `Eliminar ${service}` }).click();
    await dialog.getByRole("button", { name: "Eliminar" }).click();
    await expect(dialog).toBeHidden();
    await expect(row(page, service)).toHaveCount(0);

    await page.getByRole("button", { name: "Volver a paquetes" }).click();
    await page.getByPlaceholder("Código o nombre del paquete").fill(name);
    await page.getByRole("button", { name: `Eliminar ${name}` }).click();
    await dialog.getByRole("button", { name: "Eliminar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: `Eliminar ${name}` })).toHaveCount(0);
  });

  test("catálogo: la lista de prestaciones se puede filtrar", async ({ page }) => {
    await goTo(page, "Prestaciones", "Atención CRED");
    await expect(heading(page, "Prestaciones")).toBeVisible();
    await expect(page.getByRole("row").nth(1)).toBeVisible();
    await page.getByPlaceholder("Código, nombre o grupo").fill(`sin-resultados-${uid()}`);
    await expect(page.getByText("No hay prestaciones para esta búsqueda.")).toBeVisible();
  });

  test("territorio: micro red y establecimiento, con su rastro en la auditoría", async ({ page }) => {
    const id = uid();
    const region = `Micro Red E2E ${id}`;
    const facility = `Puesto E2E ${id}`;
    const dialog = page.getByRole("dialog");

    await goTo(page, "Micro redes", "Territorio");
    await page.getByRole("button", { name: "Nueva micro red" }).click();
    await dialog.getByLabel(/^Nombre/).fill(region);
    await dialog.getByRole("button", { name: "Crear micro red" }).click();
    await expect(toast(page, "Micro red creada")).toBeVisible();
    await page.getByPlaceholder("Nombre de la micro red").fill(region);
    await expect(row(page, region)).toContainText("Sin establecimientos");

    await goTo(page, "Establecimientos", "Territorio");
    await page.getByRole("button", { name: "Nuevo establecimiento" }).click();
    await dialog.getByLabel(/^Nombre/).fill(facility);
    await dialog.getByLabel(/^Micro red/).selectOption({ label: region });
    await dialog.getByRole("button", { name: "Crear establecimiento" }).click();
    await expect(toast(page, "Establecimiento creado")).toBeVisible();
    await page.getByPlaceholder("Nombre del establecimiento").fill(facility);
    await expect(row(page, facility)).toContainText(region);

    await page.getByRole("button", { name: `Eliminar ${facility}` }).click();
    await dialog.getByRole("button", { name: "Eliminar" }).click();
    await expect(dialog).toBeHidden();
    await expect(row(page, facility)).toHaveCount(0);

    await goTo(page, "Micro redes", "Territorio");
    await page.getByPlaceholder("Nombre de la micro red").fill(region);
    await page.getByRole("button", { name: `Eliminar ${region}` }).click();
    await dialog.getByRole("button", { name: "Eliminar" }).click();
    await expect(dialog).toBeHidden();
    await expect(row(page, region)).toHaveCount(0);

    await goTo(page, "Cambios", "Seguridad");
    await expect(heading(page, "Registro de cambios")).toBeVisible();
    await page.getByLabel("Módulo").selectOption("regions");
    const entry = row(page, region).filter({ hasText: "Creó" });
    await expect(entry).toBeVisible();
    await expect(entry).toContainText("Administrador General");
    await entry.getByRole("button", { name: "Ver" }).click();
    await expect(dialog).toContainText(region);
    await expect(dialog).toContainText("Creó en Micro redes");
  });

  test("auditoría: la cadena de registros está íntegra", async ({ page }) => {
    await goTo(page, "Cambios", "Seguridad");
    await page.getByRole("button", { name: "Verificar integridad" }).click();
    await expect(page.getByText(/Íntegra: \d+ registros sin alteraciones\./)).toBeVisible({ timeout: 30_000 });
  });

  test("sesiones: cerrar la sesión de otro usuario lo desconecta", async ({ page, browser }) => {
    test.setTimeout(120_000);
    const user = await createStaffUser(page);
    const person = await firstLogin(browser, user.username);

    await goTo(page, "Sesiones", "Seguridad");
    await expect(heading(page, "Sesiones")).toBeVisible();
    await page.getByLabel("Usuario").selectOption({ label: user.name });
    const session = row(page, `@${user.username}`);
    await expect(session).toHaveCount(1);
    await session.getByRole("button", { name: "Cerrar" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(session).toHaveCount(0);

    await person.page.goto("/dashboard");
    await expect(person.page).toHaveURL(/\/(login|session-expired)/);
    await person.context.close();
  });

  test("dispositivos: bloquear el de una cuenta le impide volver a entrar", async ({ page, browser }) => {
    test.setTimeout(120_000);
    const user = await createStaffUser(page);
    const person = await firstLogin(browser, user.username);

    await goTo(page, "Dispositivos", "Seguridad");
    await expect(heading(page, "Dispositivos")).toBeVisible();
    await page.getByLabel("Usuario").selectOption({ label: user.name });
    const device = row(page, user.username);
    await expect(device).toHaveCount(1);
    await device.getByRole("button", { name: "Bloquear" }).click();
    const dialog = page.getByRole("dialog");
    // Alcance "solo esta cuenta": nunca el navegador completo, que usan las demás pruebas.
    await expect(dialog.getByLabel("Solo esta cuenta en este navegador")).toBeChecked();
    await dialog.getByLabel(/^Motivo/).fill("Prueba E2E de dispositivo");
    await dialog.getByRole("button", { name: "Bloquear" }).click();
    await expect(dialog).toBeHidden();

    await person.page.goto("/dashboard");
    await expect(person.page).toHaveURL(/\/(login|session-expired)/);
    // Mismo navegador (mismas cookies de dispositivo): ya no puede volver a entrar.
    await fillLogin(person.page, user.username, person.password);
    await expect(person.page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
    await expect(person.page).toHaveURL(/\/login/);
    await person.context.close();
  });

  test("alertas de riesgo: cambiar de pestaña y revisar ahora", async ({ page }) => {
    await goTo(page, "Alertas de riesgo", "Seguridad");
    await expect(heading(page, "Alertas de riesgo")).toBeVisible();
    const tabs = page.getByRole("tab");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await tabs.first().click();
    await page.getByRole("button", { name: "Revisar ahora" }).click();
    await expect(page.getByRole("button", { name: "Revisar ahora" })).toBeEnabled();
  });

  test("estadísticas: muestra el cumplimiento y filtra por paquete", async ({ page }) => {
    test.setTimeout(150_000);
    await goTo(page, "Estadísticas");
    await expect(heading(page, "Estadísticas")).toBeVisible();
    // La cobertura de HIS se calcula en segundo plano al arrancar el backend.
    const calculated = page.getByText("Cumplimiento calculado el");
    const pending = page.getByText("Aún no se ha calculado el cumplimiento");
    await expect(calculated.or(pending)).toBeVisible({ timeout: 30_000 });
    if (await pending.isVisible()) {
      await page.getByRole("button", { name: "Recalcular ahora" }).click();
      await expect(calculated).toBeVisible({ timeout: 90_000 });
    }
    await expect(page.getByText(/niños evaluados/)).toBeVisible();
    for (const label of ["Niños al día", "Con retraso", "Críticos"]) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }
    const packages = page.locator("label").filter({ hasText: /^Paquete/ }).locator("select");
    await packages.selectOption({ index: 1 });
    await expect(page.getByRole("heading", { name: /^Prestaciones de / })).toBeVisible();
    await page.getByRole("button", { name: "Todos los paquetes" }).click();
    await expect(page.getByRole("heading", { name: "Cumplimiento por paquete" })).toBeVisible();
  });
});
