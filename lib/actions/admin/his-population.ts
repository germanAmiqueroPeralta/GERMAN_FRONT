"use server";

import { backend, combine } from "@/lib/api/server";
import type {
  CarePackage,
  CareService,
  Guardian,
  PortalChild,
  PortalControl,
  HisChildFilters,
  HisChildPage,
  HisCoverageStatus,
  HisFacility,
  HisGuardianPage,
  HisStats,
  HisSummary,
  SecurityAlert,
  UserSession,
} from "@/lib/api/types";

/**
 * Todos los niños de HIS-MINSA (SQL Server): lista paginada, exportación, estadísticas y panel.
 * El backend lee HIS en vivo y combina con la cobertura que recalcula cada cierto tiempo.
 */

function query(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export async function loadHisChildren(filters: HisChildFilters, page: number, size: number) {
  return backend<HisChildPage>(`/his/children${query({ ...filters, page, size })}`);
}

export async function exportHisChildren(filters: HisChildFilters) {
  return backend<{ filename: string; content: string; rows: number }>(`/his/children/export${query({ ...filters })}`);
}

/** Establecimientos con niños en HIS y el catálogo (para el detalle de controles). */
export async function loadHisCatalog() {
  const [facilities, packages, services] = await Promise.all([
    backend<HisFacility[]>("/his/facilities"),
    backend<CarePackage[]>("/care-packages"),
    backend<CareService[]>("/care-services"),
  ]);
  return combine({ facilities, packages, services });
}

export async function loadHisStats(filters: { micro_red?: string; facility_id?: string; package_id?: string }) {
  const [stats, facilities, packages, services] = await Promise.all([
    backend<HisStats>(`/his/stats${query(filters)}`),
    backend<HisFacility[]>("/his/facilities"),
    backend<CarePackage[]>("/care-packages"),
    backend<CareService[]>("/care-services"),
  ]);
  return combine({ stats, facilities, packages, services });
}

/** Panel del administrador: cobertura y niños de HIS, más cuentas, sesiones y alertas de SICNA. */
export async function loadHisDashboard() {
  const [summary, guardians, sessions, alerts] = await Promise.all([
    backend<HisSummary>("/his/summary"),
    backend<Guardian[]>("/guardians"),
    backend<UserSession[]>("/sessions?active=true"),
    backend<SecurityAlert[]>("/security-alerts?status=open"),
  ]);
  return combine({ summary, guardians, sessions, alerts });
}

export async function loadHisCoverageStatus() {
  return backend<HisCoverageStatus>("/his/coverage");
}

export async function refreshHisCoverage() {
  return backend<{ children: number; attentions: number; seconds: number }>("/his/coverage/refresh", { method: "POST" });
}

/** Todos los padres de HIS, con su estado en SICNA. `account`: "con_cuenta" | "sin_cuenta". */
export async function loadHisGuardians(q: string | undefined, account: string | undefined, page: number, size: number) {
  return backend<HisGuardianPage>(`/his/guardians${query({ q, account, page, size })}`);
}

/** Registra en SICNA a un padre de HIS: el backend le vincula solo a sus hijos de HIS. */
export async function registerHisGuardian(input: { full_name: string; dni: string; phone: string | null; email: string | null }) {
  return backend<Guardian>("/guardians", { method: "POST", body: input });
}

/** Seguimiento de varios niños de HIS a la vez (p. ej. los hijos de un padre): sus prestaciones cumplidas. */
export async function loadHisFollowup(documentNumbers: string[]) {
  return backend<{ children: PortalChild[]; controls: PortalControl[] }>("/his/children/followup", { method: "POST", body: { document_numbers: documentNumbers } });
}
