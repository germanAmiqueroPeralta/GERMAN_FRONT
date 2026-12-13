import { expect, test, type Page } from "@playwright/test";
import { descargar, HIJOS_DE_MARIA, irA, pdf, sesion, tarjetaHijo, type Sesion } from "../helpers/portal-area";

test.describe("Portal familiar: hijos y seguimiento CRED", () => {
  test("la apoderada ve a sus hijos y no a los de otra familia", async ({ browser }) => {
    const { context, page } = await sesion(browser, "padre");
    await irA(page, "Mis hijos");
    for (const nombre of HIJOS_DE_MARIA) await expect(tarjetaHijo(page, nombre)).toBeVisible();
    await expect(tarjetaHijo(page, "Diego")).toHaveCount(0);
    await context.close();
  });

  test("otro padre solo ve a su hijo", async ({ browser }) => {
    const { context, page } = await sesion(browser, "otroPadre");
    await irA(page, "Mis hijos");
    await expect(tarjetaHijo(page, "Diego")).toBeVisible();
    for (const nombre of HIJOS_DE_MARIA) await expect(tarjetaHijo(page, nombre)).toHaveCount(0);
    await context.close();
  });

  test("abre el seguimiento CRED de un hijo y el detalle de una prestación, sin poder editar", async ({ browser }) => {
    const { context, page } = await sesion(browser, "padre");
    await irA(page, "Mis hijos");
    await tarjetaHijo(page, "Mateo").click();

    const seguimiento = page.getByRole("dialog").first();
    await expect(seguimiento.getByRole("heading", { name: /Mateo/ })).toBeVisible();
    await expect(seguimiento.getByText("Padrón PAD-0250334")).toBeVisible();
    await expect(seguimiento.getByText(/Cumplimiento:\s*\d+%/)).toBeVisible();

    await seguimiento.getByTitle(/clic para ver el detalle/).first().click();
    const detalle = page.getByRole("dialog").nth(1);
    await expect(detalle.getByText("Le corresponde")).toBeVisible();
    await expect(detalle.getByText("Fecha de atención")).toBeVisible();
    await expect(detalle.getByRole("button", { name: /Guardar|Registrar atención|Eliminar/ })).toHaveCount(0);
    await expect(detalle.getByRole("button", { name: "Reclamar sobre esta prestación" })).toBeVisible();
    await context.close();
  });
});

test.describe.serial("Reclamos: del padre al establecimiento y de vuelta", () => {
  const marca = `E2E-PORTAL-${Date.now()}`;
  const mensaje = `${marca} La atención de mi hija no figura en el sistema.`;
  const archivo = `${marca}.pdf`;
  const contenido = pdf(marca);
  const respuesta = `${marca} Estamos revisando el registro.`;
  const cierre = `${marca} Registro corregido.`;
  let enlace = "";
  let padre: Sesion;

  test.beforeAll(async ({ browser }) => {
    padre = await sesion(browser, "padre");
  });
  test.afterAll(async () => {
    await padre?.context.close();
  });

  /** Fila del reclamo de esta corrida (la tabla muestra el inicio del mensaje, que lleva la marca). */
  const fila = (page: Page) => page.getByRole("row").filter({ hasText: marca });

  async function abrirComoPadre() {
    await padre.page.reload();
    await irA(padre.page, "Mis reclamos");
    await fila(padre.page).getByRole("button", { name: "Ver" }).click();
    return padre.page.getByRole("dialog");
  }

  async function abrirComoCoordinador(page: Page) {
    await irA(page, "Reclamos");
    await page.getByPlaceholder("Niño, DNI, solicitante o texto del reclamo").fill(marca);
    await fila(page).getByRole("button", { name: "Revisar" }).click();
    await expect(page.getByRole("heading", { name: "Revisión" })).toBeVisible();
  }

  test("el padre presenta un reclamo con evidencia y queda Pendiente", async () => {
    const { page } = padre;
    await irA(page, "Mis reclamos");
    await page.getByRole("button", { name: "Nuevo reclamo" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel(/^Hijo/).selectOption({ label: "Valentina Cárdenas Huamán" });
    await form.getByLabel(/¿Qué pasó\?/).fill(mensaje);
    await form.locator('input[type="file"]').setInputFiles({ name: archivo, mimeType: "application/pdf", buffer: contenido });
    await form.getByRole("button", { name: "Enviar reclamo" }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(fila(page)).toContainText("Pendiente");

    await fila(page).getByRole("button", { name: "Ver" }).click();
    const detalle = page.getByRole("dialog");
    await expect(detalle.getByText(mensaje)).toBeVisible();
    await expect(detalle.getByText("Evidencias (1/5)")).toBeVisible();
    await expect(detalle.getByText("Aún sin respuesta")).toBeVisible();
    enlace = (await detalle.getByRole("link", { name: `Descargar ${archivo}` }).getAttribute("href"))!;
    expect(enlace).toMatch(/^\/files\/claim-evidences\//);
  });

  test("el padre descarga su evidencia, idéntica a la que subió", async () => {
    const res = await descargar(padre.page, enlace);
    expect(res.status).toBe(200);
    expect(res.disposition).toContain("attachment");
    expect(Buffer.from(res.bytes).equals(contenido)).toBe(true);
  });

  test("otro padre no ve el reclamo ni puede descargar la evidencia", async ({ browser }) => {
    const otro = await sesion(browser, "otroPadre");
    await irA(otro.page, "Mis reclamos");
    await expect(fila(otro.page)).toHaveCount(0);
    const res = await descargar(otro.page, enlace);
    expect([403, 404]).toContain(res.status);
    expect(Buffer.from(res.bytes).includes(Buffer.from(marca))).toBe(false);
    await otro.context.close();
  });

  test("sin sesión no se puede descargar la evidencia", async ({ request }) => {
    const res = await request.get(enlace, { maxRedirects: 0 });
    expect(res.status()).toBe(401);
  });

  test("se rechaza un archivo que no es PDF aunque se llame .pdf", async () => {
    const detalle = await abrirComoPadre();
    await detalle
      .locator('input[type="file"]')
      .setInputFiles({ name: "falso.pdf", mimeType: "application/pdf", buffer: Buffer.from("esto no es un pdf") });
    await expect(padre.page.getByRole("status")).toBeVisible();
    await expect(padre.page.getByRole("status")).not.toContainText("Evidencia adjuntada");
    await expect(detalle.getByText("Evidencias (1/5)")).toBeVisible();
  });

  test("el coordinador lo pasa a En revisión y el padre ve la respuesta", async ({ browser }) => {
    const coord = await sesion(browser, "coordinador");
    await abrirComoCoordinador(coord.page);
    await expect(coord.page.getByText(mensaje)).toBeVisible();
    await expect(coord.page.getByRole("link", { name: `Descargar ${archivo}` })).toBeVisible();
    expect((await descargar(coord.page, enlace)).status).toBe(200);
    // El coordinador revisa, pero no elimina reclamos.
    await expect(coord.page.getByRole("button", { name: "Eliminar", exact: true })).toHaveCount(0);

    await coord.page.getByLabel(/^Estado/).selectOption("in_review");
    await coord.page.getByLabel("Respuesta al padre").fill(respuesta);
    await coord.page.getByRole("button", { name: "Guardar revisión" }).click();
    await expect(coord.page.getByRole("status")).toContainText("Reclamo actualizado");
    await coord.context.close();

    const detalle = await abrirComoPadre();
    await expect(detalle.getByText("En revisión")).toBeVisible();
    await expect(detalle.getByText(respuesta)).toBeVisible();
  });

  test("al resolverlo queda cerrado para ambos", async ({ browser }) => {
    const coord = await sesion(browser, "coordinador");
    await abrirComoCoordinador(coord.page);
    await coord.page.getByLabel(/^Estado/).selectOption("resolved");
    await coord.page.getByLabel("Respuesta al padre").fill(cierre);
    await coord.page.getByRole("button", { name: "Guardar revisión" }).click();
    await expect(coord.page.getByText("El reclamo está cerrado: no se puede reabrir")).toBeVisible();
    await expect(coord.page.getByRole("button", { name: "Guardar revisión" })).toHaveCount(0);
    await coord.context.close();

    const detalle = await abrirComoPadre();
    await expect(detalle.getByText("Resuelto")).toBeVisible();
    await expect(detalle.getByText(cierre)).toBeVisible();
    await expect(detalle.getByRole("button", { name: "Adjuntar" })).toHaveCount(0);
  });
});
