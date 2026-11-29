"use client";

import { CatalogPackageByCodeView } from "@/components/dashboard/admin/catalog-views";
import type { Nav } from "@/components/dashboard/views/packages-view";

/** Prestaciones de un paquete agrupadas por encabezado, leídas de la API (solo lectura). */
export function ModulePrestationsView({ nav, code }: { nav: Nav; code: string }) {
  return <CatalogPackageByCodeView nav={nav} code={code} readOnly />;
}
