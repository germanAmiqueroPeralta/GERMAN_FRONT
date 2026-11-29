/** Ajustes del front a cambios del backend (spec 007): MFA de un solo uso, auditoría y menú. */
import { describe, expect, test } from "bun:test";

import { actionLabels } from "@/components/dashboard/admin/audit-labels";
import { isMfaTokenRejected } from "@/lib/api/auth-errors";
import { isGroup, navFor, type NavEntry } from "@/lib/dashboard/cred";

describe("login con MFA", () => {
  test("mfa_token ya usado o vencido vuelve al paso de usuario y contraseña", () => {
    expect(isMfaTokenRejected(401, "La verificacion ya se uso o vencio, vuelve a ingresar tu usuario y contrasena")).toBe(true);
    expect(isMfaTokenRejected(401, "La verificacion vencio, vuelve a ingresar tu usuario y contrasena")).toBe(true);
  });

  test("código incorrecto u otros errores siguen en el paso del código", () => {
    expect(isMfaTokenRejected(401, "El codigo de verificacion no es valido")).toBe(false);
    expect(isMfaTokenRejected(429, "La verificacion ya se uso o vencio")).toBe(false);
    expect(isMfaTokenRejected(401, null)).toBe(false);
  });
});

describe("auditoría", () => {
  // Copia de AUDIT_ACTIONS (srs-back/src/modules/audit_log/domain/audit_log_domain.py).
  const BACKEND_AUDIT_ACTIONS = [
    "INSERT", "UPDATE", "DELETE",
    "LOGIN", "LOGIN_FAILED", "LOGOUT", "PASSWORD_CHANGED", "ACCOUNT_LOCKED",
    "MFA_ENABLED", "MFA_DISABLED", "MFA_RESET", "MFA_FAILED",
    "SESSION_IDLE", "SESSION_REVOKED", "ACCESS_DENIED",
  ];

  test("el filtro ofrece todas las acciones que registra el backend, con etiqueta", () => {
    expect(Object.keys(actionLabels).sort()).toEqual([...BACKEND_AUDIT_ACTIONS].sort());
    for (const { label } of Object.values(actionLabels)) expect(label.length).toBeGreaterThan(0);
  });
});

describe("menú", () => {
  const views = (entries: NavEntry[]) =>
    entries.flatMap((e) => (isGroup(e) ? e.items.map((i) => i.view.name) : [e.view.name]));

  test("el personal de salud ve el catálogo de paquetes", () => {
    expect(views(navFor("health_staff"))).toContain("packages");
  });
});
