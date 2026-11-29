"use client";

import { CatalogPackageByCodeView } from "@/components/dashboard/admin/catalog-views";

/** Administración de las prestaciones de un paquete (solo admin): misma ficha que `carePackage`. */
export function PackageConfigView({ code }: { code: string }) {
  return <CatalogPackageByCodeView code={code} />;
}
