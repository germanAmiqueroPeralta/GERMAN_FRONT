/** Spec 007: aviso de alcance territorial vacío para el coordinador sin micro redes. */
import { describe, expect, test } from "bun:test";

import { hasNoTerritory, NO_TERRITORY_MESSAGE } from "@/lib/dashboard/territory";

describe("alcance territorial", () => {
  test("coordinador sin micro redes ve el aviso", () => {
    expect(hasNoTerritory("health_staff", [])).toBe(true);
    expect(hasNoTerritory("health_staff", undefined)).toBe(true);
    expect(hasNoTerritory("health_staff", null)).toBe(true);
  });

  test("coordinador con micro redes no ve el aviso", () => {
    expect(hasNoTerritory("health_staff", ["a1b2"])).toBe(false);
  });

  test("admin y padre nunca ven el aviso", () => {
    expect(hasNoTerritory("admin", [])).toBe(false);
    expect(hasNoTerritory("guardian", [])).toBe(false);
    expect(hasNoTerritory(null, [])).toBe(false);
  });

  test("el mensaje explica qué hacer", () => {
    expect(NO_TERRITORY_MESSAGE).toContain("micro redes asignadas");
    expect(NO_TERRITORY_MESSAGE).toContain("administrador");
  });
});
