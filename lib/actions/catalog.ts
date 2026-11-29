"use server";

/**
 * Catálogo SISNAT para la gestión (administrador): incluye los paquetes desactivados para poder
 * reactivarlos. El backend exige `care_package.put` para `include_inactive`; el resto de lecturas
 * y escrituras del catálogo están en `lib/actions/admin/catalog.ts`.
 */

import { backend, combine, id } from "@/lib/api/server";
import type { CarePackage, CareService } from "@/lib/api/types";

export async function loadManagedCatalog() {
  const [packages, services] = await Promise.all([
    backend<CarePackage[]>("/care-packages?include_inactive=true"),
    backend<CareService[]>("/care-services"),
  ]);
  return combine({ packages, services });
}

export async function setCarePackageActive(packageId: string, active: boolean) {
  return backend<CarePackage>(`/care-packages/${id(packageId)}`, { method: "PUT", body: { active } });
}
