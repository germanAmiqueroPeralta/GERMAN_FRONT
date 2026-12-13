import { expect, test, type Page } from "@playwright/test";
import { fillLogin, login, USERS } from "../helpers/auth";
import { NEW_PASSWORD, randomDni, seededChild, SESSION_COOKIE, submitRegistration } from "../helpers/auth-area";

/** El aviso de error de los formularios (Next agrega otro role="alert" vacío para anunciar rutas). */
const notice = (page: Page) => page.getByRole("alert").filter({ hasText: /\S/ });

const sessionCookie = async (page: Page) => (await page.context().cookies()).find((c) => SESSION_COOKIE.test(c.name));

test.describe("Inicio de sesión con datos erróneos", () => {
  test("contraseña errónea: muestra el aviso y no crea sesión", async ({ page }) => {
    await fillLogin(page, USERS.padre.username, "No-Es-La-Clave-55");
    await expect(notice(page)).toContainText("Usuario o contrasena incorrectos");
    await expect(page).toHaveURL(/\/login$/);
    expect(await sessionCookie(page)).toBeUndefined();
    // Un acierto reinicia el contador de fallos: las corridas repetidas no bloquean la cuenta sembrada.
    await login(page, "padre");
  });

  test("usuario inexistente: mismo mensaje que con contraseña errónea", async ({ page }) => {
    await fillLogin(page, `nadie-${randomDni()}`, "No-Es-La-Clave-55");
    await expect(notice(page)).toContainText("Usuario o contrasena incorrectos");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("con los campos vacíos el formulario no se envía", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Ingresar al portal" }).click();
    await expect(page.getByPlaceholder("Escribe tu usuario")).toHaveJSProperty("validity.valueMissing", true);
    await expect(page).toHaveURL(/\/login$/);
  });

  test("la contraseña se puede mostrar y ocultar", async ({ page }) => {
    await page.goto("/login");
    const password = page.getByPlaceholder("Escribe tu contraseña");
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Mostrar contraseña" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Ocultar contraseña" }).click();
    await expect(password).toHaveAttribute("type", "password");
  });
});

test.describe("Rutas protegidas y redirecciones", () => {
  for (const path of ["/", "/dashboard"]) {
    test(`sin sesión, ${path} lleva a /login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
    });
  }

  test("sin sesión, una evidencia no se descarga", async ({ page }) => {
    const res = await page.request.get("/files/claim-evidences/00000000-0000-0000-0000-000000000000", { maxRedirects: 0 });
    expect(res.status()).not.toBe(200);
  });

  test("con sesión, /login y /registro llevan al panel", async ({ page }) => {
    await login(page, "coordinador");
    for (const path of ["/login", "/registro"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard$/);
    }
  });

  test("una cookie de sesión inventada termina en /login, sin bucle", async ({ page }) => {
    await login(page, "padre");
    const real = (await sessionCookie(page))!;
    await page.context().clearCookies();
    await page.context().addCookies([{ ...real, value: "token-inventado" }]);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    expect(await sessionCookie(page)).toBeUndefined();
  });
});

test.describe("Cierre de sesión", () => {
  test("borra la cookie y el token anterior deja de servir", async ({ page }) => {
    await login(page, "coordinador");
    const previous = (await sessionCookie(page))!;

    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await sessionCookie(page)).toBeUndefined();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);

    // Reponer la cookie robada no revive la sesión: el backend la revocó.
    await page.context().addCookies([previous]);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("Menú según el rol", () => {
  const menu = (page: Page) => page.getByRole("navigation").first();
  const entry = (page: Page, label: string) => menu(page).getByRole("button", { name: new RegExp(`^${label}`) });

  test("apoderado: solo sus hijos y sus reclamos", async ({ page }) => {
    await login(page, "padre");
    await expect(menu(page).getByRole("button")).toHaveText([/^Mis hijos/, /^Mis reclamos/]);
  });

  test("coordinador: atención, sin administración", async ({ page }) => {
    await login(page, "coordinador");
    await expect(menu(page).getByRole("button")).toHaveText([
      /^Seguimiento/,
      /^Padres/,
      /^Niños/,
      /^Paquetes/,
      /^Reclamos/,
    ]);
  });

  test("administrador: ve usuarios, territorio, estadísticas y seguridad", async ({ page }) => {
    await login(page, "admin");
    for (const label of ["Panel general", "Usuarios", "Territorio", "Padres y niños", "Atención CRED", "Estadísticas", "Seguridad"]) {
      await expect(entry(page, label).first()).toBeVisible();
    }
    await entry(page, "Seguridad").click();
    for (const label of ["Alertas de riesgo", "Sesiones", "Dispositivos", "Cambios"]) {
      await expect(entry(page, label)).toBeVisible();
    }
    await entry(page, "Usuarios").click();
    for (const label of ["Roles", "Permisos"]) await expect(entry(page, label)).toBeVisible();
  });
});

test.describe("Registro público de apoderados", () => {
  let child: { code: string; birthDate: string };

  test.beforeAll(async () => {
    child = await seededChild();
  });

  test("desde el login se llega al formulario", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "Crea tu cuenta" }).click();
    await expect(page).toHaveURL(/\/registro$/);
    await expect(page.getByRole("heading", { name: "Crear cuenta" })).toBeVisible();
  });

  test("contraseñas distintas: avisa y conserva lo escrito", async ({ page }) => {
    const dni = randomDni();
    await submitRegistration(page, { dni, child, confirm: "Otra-Distinta-9981!" });
    await expect(notice(page)).toContainText("Las contraseñas no coinciden");
    await expect(page.locator('input[name="dni"]')).toHaveValue(dni);
  });

  test("contraseña común: se rechaza", async ({ page }) => {
    await submitRegistration(page, { dni: randomDni(), child, password: "password123" });
    await expect(notice(page)).toContainText("demasiado comun");
  });

  test("niño que no existe: no crea la cuenta", async ({ page }) => {
    const dni = randomDni();
    await submitRegistration(page, { dni, child: { code: `NOEXISTE-${dni}`, birthDate: child.birthDate } });
    await expect(notice(page)).toContainText("No encontramos a ningun nino");
    await fillLogin(page, dni, NEW_PASSWORD);
    await expect(notice(page)).toContainText("Usuario o contrasena incorrectos");
  });

  test.describe("con una cuenta creada por la prueba", () => {
    test.describe.configure({ mode: "serial" });
    const dni = randomDni();

    test("crea la cuenta, queda pendiente de verificar y entra al portal", async ({ page }) => {
      await submitRegistration(page, { dni, child });
      await expect(page.getByRole("heading", { name: "Cuenta creada" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText(/cuando tu establecimiento de salud confirme/)).toBeVisible();
      await page.getByRole("button", { name: "Ir a mi portal" }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByRole("navigation").first().getByRole("button", { name: /^Mis hijos/ })).toBeVisible();
    });

    test("el mismo DNI no puede registrarse otra vez", async ({ page }) => {
      await submitRegistration(page, { dni, child });
      await expect(notice(page)).toContainText("Ya existe una cuenta para este DNI");
    });

    test("tras 5 fallos la cuenta se bloquea, incluso con la contraseña correcta", async ({ page }) => {
      await page.goto("/login");
      const submit = page.getByRole("button", { name: "Ingresar al portal" });
      const attempt = async (password: string) => {
        await page.getByPlaceholder("Escribe tu usuario").fill(dni);
        await page.getByPlaceholder("Escribe tu contraseña").fill(password);
        const response = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/login"));
        await submit.click();
        await (await response).finished();
        await expect(submit).toBeEnabled();
      };

      for (let i = 1; i <= 4; i++) {
        await attempt("No-Es-La-Clave-55");
        await expect(notice(page)).toContainText("Usuario o contrasena incorrectos");
      }
      await attempt("No-Es-La-Clave-55");
      await expect(notice(page)).toContainText("bloqueada temporalmente");

      await attempt(NEW_PASSWORD);
      await expect(notice(page)).toContainText("bloqueada temporalmente");
      expect(await sessionCookie(page)).toBeUndefined();
    });
  });
});
