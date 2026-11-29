/**
 * Reglas del catálogo SISNAT (paquetes y prestaciones) que el formulario revisa antes de llamar
 * a la API. Son las mismas del backend (`care_package`, `care_service`); el backend sigue siendo
 * quien decide: esto solo evita un viaje de ida y vuelta con un error obvio.
 */
import type { CarePackage, CarePackageInput, CareServiceInput } from "@/lib/api/types";

/** `^[A-Z0-9_]{2,50}$` en `CarePackageCreateRequest` y en el CHECK de `care_packages.code`. */
export const PACKAGE_CODE_RE = /^[A-Z0-9_]{2,50}$/;
/** `^[A-Z0-9_]{2,80}$` en `CareServiceCreateRequest` y en el CHECK de `care_services.code`. */
export const SERVICE_CODE_RE = /^[A-Z0-9_]{2,80}$/;
/** Grupo por defecto de una prestación (`DEFAULT_GROUP_NAME` del backend, el que usa el seeder). */
export const DEFAULT_GROUP_NAME = "DIRECTO";

/** Normaliza lo que escribe el usuario al formato de código: mayúsculas y `_` en vez de espacios o guiones. */
export const normalizeCode = (raw: string) => raw.trim().toUpperCase().replace(/[\s-]+/g, "_");

function rangeError(min: number, max: number): string | null {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < 0)
    return "Las edades deben ser días enteros desde 0";
  if (min > max) return "La edad mínima no puede ser mayor que la máxima";
  return null;
}

export function packageInputError(input: Pick<CarePackageInput, "code" | "name" | "min_age_days" | "max_age_days">): string | null {
  if (!PACKAGE_CODE_RE.test(input.code)) return "Código inválido: usa MAYÚSCULAS, números o _ (2 a 50 caracteres)";
  if (!input.name.trim()) return "El nombre del paquete es obligatorio";
  if (input.name.length > 200) return "El nombre del paquete admite hasta 200 caracteres";
  return rangeError(input.min_age_days, input.max_age_days);
}

export function serviceInputError(
  input: Pick<CareServiceInput, "code" | "name" | "group_name" | "min_age_days" | "max_age_days" | "min_interval_days">,
  pkg?: Pick<CarePackage, "min_age_days" | "max_age_days">,
): string | null {
  if (!SERVICE_CODE_RE.test(input.code)) return "Código inválido: usa MAYÚSCULAS, números o _ (2 a 80 caracteres)";
  if (!input.name.trim()) return "El nombre de la prestación es obligatorio";
  if (input.name.length > 300) return "El nombre de la prestación admite hasta 300 caracteres";
  if (!input.group_name.trim() || input.group_name.length > 150) return "El grupo debe tener entre 1 y 150 caracteres";
  if (!Number.isInteger(input.min_interval_days) || input.min_interval_days < 0)
    return "El intervalo mínimo debe ser un número de días desde 0";
  const range = rangeError(input.min_age_days, input.max_age_days);
  if (range) return range;
  if (pkg && (input.min_age_days < pkg.min_age_days || input.max_age_days > pkg.max_age_days))
    return `El rango de edad de la prestación debe estar dentro del rango de su paquete (${pkg.min_age_days}–${pkg.max_age_days} días)`;
  return null;
}

/** Separa activos e inactivos conservando el orden del backend (`sort_order, min_age_days`). */
export function splitByActive<T extends { active: boolean }>(items: T[]): { active: T[]; inactive: T[] } {
  return { active: items.filter((i) => i.active), inactive: items.filter((i) => !i.active) };
}
