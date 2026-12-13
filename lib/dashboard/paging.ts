/** Paginado en el servidor: las páginas se cuentan desde 0, como en el backend. */

export const pageCount = (total: number, size: number) => Math.max(1, Math.ceil(total / size));

/** Query de GET /children paginado; los filtros vacíos no se envían. */
export function childrenPageQuery(page: number, size: number, q = "", facilityId = "") {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (q.trim()) params.set("q", q.trim().slice(0, 60));
  if (facilityId) params.set("facility_id", facilityId);
  return `?${params}`;
}
