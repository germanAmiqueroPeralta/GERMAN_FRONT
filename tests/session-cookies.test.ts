import { describe, expect, test } from "bun:test";
import { ROLE_COOKIE, SESSION_COOKIE, SESSION_COOKIE_BASE, clearSessionCookies } from "@/lib/cookie-names";

/**
 * Regresión: en producción las cookies se llaman `__Host-…` y el navegador ignora un borrado sin
 * `Secure` y `Path=/`, lo que dejaba la sesión revocada en el navegador y /login <-> /dashboard en bucle.
 */
describe("clearSessionCookies", () => {
  test("borra sesión y rol con los mismos atributos con que se crean", () => {
    const calls: { name: string; value: string; options: Record<string, unknown> }[] = [];
    clearSessionCookies({ set: (name, value, options) => calls.push({ name, value, options }) });

    expect(calls.map((c) => c.name)).toEqual([SESSION_COOKIE, ROLE_COOKIE]);
    for (const c of calls) {
      expect(c.value).toBe("");
      expect(c.options.maxAge).toBe(0);
      expect(c.options.path).toBe("/");
      expect(c.options.httpOnly).toBe(true);
      expect(c.options.sameSite).toBe("lax");
      expect(c.options.secure).toBe(SESSION_COOKIE_BASE.secure);
      expect((c.options.expires as Date).getTime()).toBe(0);
    }
  });
});
