/** Utilidades de fechas/edad, porcentaje de cobertura y politica CSP. */
import { describe, expect, test } from "bun:test";

import { pct } from "@/lib/dashboard/coverage";
import { contentSecurityPolicy, newNonce } from "@/lib/csp";
import { addDays, ageDays, daysBetween, formatAge, formatDate } from "@/lib/sisnat/dates";

describe("fechas y edad", () => {
  test("addDays cruza meses y anos bisiestos", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2025-12-31", 1)).toBe("2026-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  test("daysBetween", () => {
    expect(daysBetween("2026-01-01", "2026-01-31")).toBe(30);
    expect(daysBetween("2026-01-31", "2026-01-01")).toBe(-30);
  });

  test("ageDays nunca es negativa", () => {
    expect(ageDays("2026-01-01", "2026-01-11")).toBe(10);
    expect(ageDays("2026-02-01", "2026-01-11")).toBe(0);
  });

  test.each([
    [0, "0 días"],
    [59, "59 días"],
    [61, "2 meses"],
    [365, "12 meses"],
    [731, "2 años"],
    [800, "2 a 2 m"],
  ])("formatAge(%p) = %p", (dias, texto) => {
    expect(formatAge(dias)).toBe(texto);
  });

  test("formatDate", () => {
    expect(formatDate("2026-11-28T10:00:00Z")).toBe("28/11/2026");
    expect(formatDate(null)).toBe("—");
  });
});

describe("porcentaje de cobertura", () => {
  test.each([
    [0, 0, 0],
    [1, 2, 50],
    [2, 3, 67],
    [8, 10, 80],
  ])("pct(%p, %p) = %p", (hechas, exigibles, esperado) => {
    expect(pct(hechas, exigibles)).toBe(esperado);
  });
});

describe("Content Security Policy", () => {
  test("usa nonce, bloquea inline y frames", () => {
    const csp = contentSecurityPolicy("abc123");
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
  });

  test("cada nonce es distinto", () => {
    expect(newNonce()).not.toBe(newNonce());
  });
});
