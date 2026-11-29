import type { SessionRole } from "@/lib/backend";

/** Aviso que ve un coordinador sin micro redes asignadas (spec 007: el alcance territorial falla cerrado). */
export const NO_TERRITORY_MESSAGE =
  "Aún no tienes micro redes asignadas. Pide al administrador que te asigne una para ver a los niños de tu territorio.";

/**
 * El backend ya no le muestra datos de niños, padres, reclamos ni HIS a un `health_staff` sin micro redes;
 * esta regla solo decide si se muestra el aviso. La autorización la sigue decidiendo el backend.
 */
export function hasNoTerritory(role: SessionRole | null | undefined, regionIds: readonly string[] | null | undefined): boolean {
  return role === "health_staff" && (regionIds?.length ?? 0) === 0;
}
