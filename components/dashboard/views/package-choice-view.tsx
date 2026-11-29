"use client";

import { CatalogPackageByCodeView } from "@/components/dashboard/admin/catalog-views";
import type { Nav } from "@/components/dashboard/views/packages-view";

/** Ficha de un paquete por código con sus prestaciones (catálogo de la API; solo lectura salvo admin). */
export function PackageChoiceView({ nav, code }: { nav: Nav; code: string }) {
  return <CatalogPackageByCodeView nav={nav} code={code} />;
}
