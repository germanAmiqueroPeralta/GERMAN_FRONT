/**
 * Reglas del catálogo SISNAT del frontend (lib/sisnat/catalog-rules.ts): deben coincidir con las
 * del backend (`care_package`, `care_service`).
 */
import { describe, expect, test } from "bun:test";

import {
  DEFAULT_GROUP_NAME,
  PACKAGE_CODE_RE,
  SERVICE_CODE_RE,
  normalizeCode,
  packageInputError,
  serviceInputError,
  splitByActive,
} from "@/lib/sisnat/catalog-rules";

const pkgInput = { code: "IAG_30", name: "Seis años", min_age_days: 2190, max_age_days: 2554 };
const svcInput = {
  code: "CRED_6",
  name: "CRED 6",
  group_name: DEFAULT_GROUP_NAME,
  min_age_days: 2190,
  max_age_days: 2554,
  min_interval_days: 0,
};
const pkg = { min_age_days: 2190, max_age_days: 2554 };

describe("códigos (mismos patrones que el backend)", () => {
  test("paquete: 2 a 50 caracteres en mayúsculas, números o _", () => {
    expect(PACKAGE_CODE_RE.test("A".repeat(50))).toBe(true);
    expect(PACKAGE_CODE_RE.test("A".repeat(51))).toBe(false);
    expect(PACKAGE_CODE_RE.test("A".repeat(21))).toBe(true); // el prototipo cortaba en 20
    expect(PACKAGE_CODE_RE.test("A")).toBe(false);
    expect(PACKAGE_CODE_RE.test("iag_08")).toBe(false);
  });

  test("prestación: 2 a 80 caracteres", () => {
    expect(SERVICE_CODE_RE.test("A".repeat(80))).toBe(true);
    expect(SERVICE_CODE_RE.test("A".repeat(81))).toBe(false);
    expect(SERVICE_CODE_RE.test("CRED-1")).toBe(false);
  });

  test("normalizeCode convierte espacios y guiones en _", () => {
    expect(normalizeCode(" cred rn-1 ")).toBe("CRED_RN_1");
  });

  test("grupo por defecto igual al del seeder", () => {
    expect(DEFAULT_GROUP_NAME).toBe("DIRECTO");
  });
});

describe("packageInputError", () => {
  test("válido", () => expect(packageInputError(pkgInput)).toBeNull());
  test("rango de un día es válido", () =>
    expect(packageInputError({ ...pkgInput, min_age_days: 10, max_age_days: 10 })).toBeNull());
  test("rango invertido", () =>
    expect(packageInputError({ ...pkgInput, min_age_days: 100, max_age_days: 10 })).toContain("mínima"));
  test("edad negativa", () => expect(packageInputError({ ...pkgInput, min_age_days: -1 })).toContain("días"));
  test("código inválido", () => expect(packageInputError({ ...pkgInput, code: "x" })).toContain("Código"));
  test("nombre vacío", () => expect(packageInputError({ ...pkgInput, name: "  " })).toContain("nombre"));
});

describe("serviceInputError", () => {
  test("válido dentro del paquete", () => expect(serviceInputError(svcInput, pkg)).toBeNull());
  test("fuera del rango del paquete por arriba", () =>
    expect(serviceInputError({ ...svcInput, max_age_days: 2600 }, pkg)).toContain("dentro del rango de su paquete"));
  test("fuera del rango del paquete por abajo", () =>
    expect(serviceInputError({ ...svcInput, min_age_days: 2000 }, pkg)).toContain("2190–2554"));
  test("sin paquete conocido solo valida el rango propio", () =>
    expect(serviceInputError({ ...svcInput, max_age_days: 9999 })).toBeNull());
  test("intervalo negativo", () =>
    expect(serviceInputError({ ...svcInput, min_interval_days: -1 }, pkg)).toContain("intervalo"));
  test("grupo vacío", () => expect(serviceInputError({ ...svcInput, group_name: "" }, pkg)).toContain("grupo"));
});

describe("splitByActive", () => {
  test("separa conservando el orden", () => {
    const items = [
      { id: "a", active: true },
      { id: "b", active: false },
      { id: "c", active: true },
    ];
    const { active, inactive } = splitByActive(items);
    expect(active.map((i) => i.id)).toEqual(["a", "c"]);
    expect(inactive.map((i) => i.id)).toEqual(["b"]);
  });
});
