/**
 * Máquina de estados del reclamo (spec 005, FR-012). Espejo de `CLAIM_TRANSITIONS` del backend
 * (`srs-back/src/modules/claim/domain/claim_domain.py`); el backend es quien decide (400 si no vale).
 */
import type { ClaimStatus } from "@/lib/api/types";

export const CLAIM_TRANSITIONS: Record<ClaimStatus, readonly ClaimStatus[]> = {
  pending: ["in_review", "resolved", "rejected"],
  in_review: ["resolved", "rejected"],
  resolved: [],
  rejected: [],
};

/** Resuelto y rechazado son finales: no se reabren ni cambian de respuesta. */
export const isClosedClaim = (status: ClaimStatus) => CLAIM_TRANSITIONS[status].length === 0;

/** Estados que se pueden elegir en la revisión: el actual (para editar la respuesta) y los siguientes válidos. */
export const reviewStatusOptions = (status: ClaimStatus): ClaimStatus[] => [status, ...CLAIM_TRANSITIONS[status]];
