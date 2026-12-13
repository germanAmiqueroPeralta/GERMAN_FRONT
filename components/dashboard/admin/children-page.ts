"use client";

import { useEffect, useState } from "react";
import { PAGE_SIZES, type Pager } from "@/components/dashboard/admin/common";
import { useBackendQuery } from "@/hooks/use-backend";
import { loadChildrenPage, loadChildrenSupport } from "@/lib/actions/admin/people";
import { pageCount } from "@/lib/dashboard/paging";

/**
 * Padrón de SICNA paginado en el backend, con su búsqueda y filtro por establecimiento,
 * más los datos de apoyo de las pantallas (establecimientos, micro redes, padres y vínculos).
 */
export function useChildrenPage() {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [facilityId, setFacilityId] = useState("");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(PAGE_SIZES[0]);

  // La búsqueda se envía al dejar de escribir.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (text.trim() === q) return;
      setQ(text.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [text, q]);

  const list = useBackendQuery(`children-page:${JSON.stringify([page, size, q, facilityId])}`, () =>
    loadChildrenPage(page, size, q, facilityId),
  );
  const support = useBackendQuery("children-support", loadChildrenSupport);

  const total = list.data?.total ?? 0;
  const pages = pageCount(total, size);
  // Al dar de baja la única fila de la última página, se retrocede a la anterior.
  if (list.data && list.data.page === page && page >= pages) setPage(pages - 1);

  const pager: Pager = {
    page,
    pages,
    size,
    total,
    setPage,
    setSize: (next) => {
      setSize(next);
      setPage(0);
    },
  };

  return {
    data: list.data && support.data ? { ...support.data, children: list.data.children } : null,
    loading: list.loading || support.loading,
    error: list.error ?? support.error,
    reload: () => {
      list.reload();
      support.reload();
    },
    text,
    setText,
    filtered: Boolean(q || facilityId),
    facilityId,
    setFacilityId: (next: string) => {
      setFacilityId(next);
      setPage(0);
    },
    pager,
  };
}
