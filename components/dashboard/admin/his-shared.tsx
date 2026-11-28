"use client";

import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { inputClass, secondaryButtonClass } from "@/lib/dashboard/cred";

/** Piezas compartidas por las listas paginadas en el backend (niños y padres de HIS-MINSA). */

export const SIZES = [25, 100, 500];
/** "Todos" solo se ofrece hasta este total; para más, filtros o exportar. */
export const ALL_LIMIT = 2000;

/** Pestaña de las pantallas Niños y Padres (HIS-MINSA / Registrados en SICNA). */
export function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
        active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <Icon className="size-4" />
      {children}
    </button>
  );
}

export function Tabs({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="tablist" aria-label={label} className="mb-5 inline-flex rounded-xl border border-border bg-muted/40 p-1">
      {children}
    </div>
  );
}

/** Lista desplegable de filtro con opción "todos" (valor vacío = sin filtro). */
export function FilterSelect({
  label,
  value,
  all,
  onChange,
  children,
}: {
  label: string;
  value?: string;
  all: string;
  onChange: (value: string | undefined) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
      {label}
      <select className={`${inputClass} min-w-36`} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">{all}</option>
        {children}
      </select>
    </label>
  );
}

/** Paginado de listas que pagina el backend: tamaño (25/100/500 o Todos) y Anterior/Siguiente. */
export function ServerPager({
  total,
  page,
  size,
  loading,
  label,
  onPage,
  onSize,
  tooMany,
}: {
  total: number;
  page: number;
  size: number;
  loading: boolean;
  label: string;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
  /** Texto cuando hay más de ALL_LIMIT (p. ej. sugerir exportar). */
  tooMany?: React.ReactNode;
}) {
  if (!total) return null;
  const pages = Math.max(1, Math.ceil(total / size));
  const from = page * size + 1;
  const to = Math.min(total, (page + 1) * size);
  return (
    <>
      <nav aria-label="Paginado" className="mt-4 flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row">
        <span className="flex items-center gap-3">
          <span>
            {from.toLocaleString("es-PE")}–{to.toLocaleString("es-PE")} de {total.toLocaleString("es-PE")} {label}
          </span>
          <label className="flex items-center gap-1.5">
            Mostrar
            <select
              aria-label="Filas por página"
              className="h-9 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
              value={size}
              onChange={(e) => onSize(Number(e.target.value))}
            >
              {SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
              {total <= ALL_LIMIT && total > SIZES[0] && <option value={ALL_LIMIT}>Todos ({total})</option>}
            </select>
          </label>
        </span>
        {pages > 1 && (
          <span className="flex items-center gap-2">
            <button className={`${secondaryButtonClass} h-9`} onClick={() => onPage(page - 1)} disabled={page === 0 || loading}>
              <ChevronLeft className="size-4" />
              Anterior
            </button>
            <span className="tabular-nums">
              Página {page + 1} de {pages.toLocaleString("es-PE")}
            </span>
            <button className={`${secondaryButtonClass} h-9`} onClick={() => onPage(page + 1)} disabled={page >= pages - 1 || loading}>
              Siguiente
              <ChevronRight className="size-4" />
            </button>
          </span>
        )}
      </nav>
      {total > ALL_LIMIT && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {tooMany ?? <>Son más de {ALL_LIMIT.toLocaleString("es-PE")}: usa los filtros para acotar la lista.</>}
        </p>
      )}
    </>
  );
}
