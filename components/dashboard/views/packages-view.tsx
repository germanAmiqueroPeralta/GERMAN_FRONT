"use client";

import type { useViewHistory } from "@/hooks/use-view-history";
import { CarePackagesView } from "@/components/dashboard/admin/catalog-views";

export type Nav = ReturnType<typeof useViewHistory>;

/**
 * Paquetes para el personal de salud: el catálogo real de la API (`GET /care-packages`) en solo
 * lectura, porque `health_staff` solo tiene `care_package.get` y `care_service.get`.
 */
export function PackagesView({ nav }: { nav: Nav }) {
  return <CarePackagesView nav={nav} readOnly />;
}
