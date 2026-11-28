"use client";

import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, Clock, Percent } from "lucide-react";
import { useMemo, useState } from "react";
import { useBackendQuery } from "@/hooks/use-backend";
import { loadHisStats } from "@/lib/actions/admin/his-population";
import type { CareService } from "@/lib/api/types";
import { inputClass } from "@/lib/dashboard/cred";
import { formatAge } from "@/lib/sisnat/dates";
import { Stat } from "@/components/dashboard/stat";
import { LoadState } from "@/components/dashboard/admin/common";
import { CoverageStatusBar } from "@/components/dashboard/admin/his-population-view";
import { EmptyRow, FilterBar, GroupRow, PageTitle, Progress, ResetButton, Table, Td, Tr, toneFor } from "@/components/dashboard/shared";

/**
 * Estadísticas de los niños de HIS-MINSA. El backend recalcula cada cierto tiempo el cumplimiento de
 * cada niño (mismas reglas que su ficha) y aquí solo se piden los totales ya sumados por micro red,
 * establecimiento, paquete y prestación: carga al instante aunque HIS tenga millones de atenciones.
 */

type Filters = { micro_red: string; facility_id: string; package_id: string };
type Row = { id: string; label: string; children: number; ok: number; due: number; done: number; overdue: number; value: number };
type Counts = { children: number; due: number; done: number; overdue: number; ok?: number };

const EMPTY: Filters = { micro_red: "", facility_id: "", package_id: "" };
const pct = (done: number, due: number) => (due ? Math.round((done / due) * 100) : 0);
const toRow = (id: string, label: string, t: Counts): Row => ({
  id,
  label,
  children: t.children,
  ok: t.ok ?? 0,
  due: t.due,
  done: t.done,
  overdue: t.overdue,
  value: pct(t.done, t.due),
});
const byNeed = (a: Row, b: Row) => a.value - b.value || b.children - a.children;
const n = (value: number) => value.toLocaleString("es-PE");

export function StatsView() {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const { data, loading, error, reload } = useBackendQuery(`his-stats-${JSON.stringify(filters)}`, () =>
    loadHisStats({
      micro_red: filters.micro_red || undefined,
      facility_id: filters.facility_id || undefined,
      package_id: filters.package_id || undefined,
    }),
  );
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));

  const microRedes = useMemo(
    () => [...new Set((data?.facilities ?? []).map((f) => f.micro_red).filter((m): m is string => !!m))].sort((a, b) => a.localeCompare(b)),
    [data],
  );
  const facilities = useMemo(
    () =>
      (data?.facilities ?? [])
        .filter((f) => !filters.micro_red || f.micro_red === filters.micro_red)
        .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "")),
    [data, filters.micro_red],
  );
  const packages = useMemo(() => (data?.packages ?? []).filter((p) => p.active).sort((a, b) => a.sort_order - b.sort_order), [data]);
  const selectedPackage = packages.find((p) => p.id === filters.package_id);

  const view = useMemo(() => {
    if (!data) return null;
    const st = data.stats;
    const pkgById = new Map(data.packages.map((p) => [p.id, p]));
    const svcById = new Map(data.services.map((x) => [x.id, x]));
    return {
      overall: toRow("all", "Total", st.overall),
      levels: { ok: st.overall.ok, late: st.overall.late, critical: st.overall.critical },
      pending: st.overall.pending,
      regions: st.regions.filter((r) => r.due > 0).map((r) => toRow(r.id, r.id || "Sin micro red", r)).sort(byNeed),
      facilities: st.facilities
        .filter((f) => f.due > 0)
        .map((f) => toRow(String(f.id), f.name ?? `Establecimiento ${f.id}`, f))
        .sort(byNeed),
      packages: st.packages
        .filter((p) => p.due > 0 && pkgById.get(p.id)?.active)
        .map((p) => ({ pkg: pkgById.get(p.id)!, ...toRow(p.id, pkgById.get(p.id)!.name, p) }))
        .sort((a, b) => a.pkg.sort_order - b.pkg.sort_order),
      services: st.services
        .filter((x) => x.due > 0 && svcById.get(x.id))
        .map((x) => ({ service: svcById.get(x.id)! as CareService, ...toRow(x.id, svcById.get(x.id)!.name, x) }))
        .sort((a, b) => a.service.group_order - b.service.group_order || a.service.sort_order - b.service.sort_order),
    };
  }, [data]);

  return (
    <>
      <PageTitle
        kicker="Indicadores"
        title="Estadísticas"
        subtitle="Cumplimiento de las prestaciones CRED que ya le tocaban a cada niño de HIS-MINSA, según el filtro elegido."
      />
      <CoverageStatusBar status={data?.stats.status} onRefreshed={reload} />
      <LoadState loading={loading && !data} error={error} onRetry={reload}>
        {data && view && (
          <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
            <FilterBar>
              <Select label="Micro red" value={filters.micro_red} all="Todas" onChange={(v) => set({ micro_red: v, facility_id: "" })}>
                {microRedes.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
              <Select label="Establecimiento" value={filters.facility_id} all="Todos" onChange={(v) => set({ facility_id: v })}>
                {facilities.map((f) => (
                  <option key={f.id} value={String(f.id)}>
                    {f.name ?? `Establecimiento ${f.id}`}
                  </option>
                ))}
              </Select>
              <Select label="Paquete" value={filters.package_id} all="Todos" onChange={(v) => set({ package_id: v })}>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <ResetButton onClick={() => setFilters(EMPTY)} />
              <p className="ml-auto self-center text-sm text-muted-foreground">
                {n(view.overall.children)} niños evaluados
                {view.pending > 0 && ` · ${n(view.pending)} aún sin prestaciones exigibles`}
              </p>
            </FilterBar>

            <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <Stat
                label="Cumplimiento"
                value={`${view.overall.value}%`}
                detail={`${n(view.overall.done)} de ${n(view.overall.due)} prestaciones exigibles`}
                icon={Percent}
              />
              <Stat label="Niños al día" value={n(view.levels.ok)} detail="Cumplimiento de 80% o más" icon={CheckCircle2} />
              <Stat label="Con retraso" value={n(view.levels.late)} detail="Entre 50% y 79%" icon={Clock} />
              <Stat
                label="Críticos"
                value={n(view.levels.critical)}
                detail={`Menos de 50% · ${n(view.overall.overdue)} prestaciones vencidas`}
                icon={AlertTriangle}
              />
            </div>

            <div className={`mb-8 grid gap-6 ${filters.micro_red ? "" : "lg:grid-cols-2"}`}>
              {!filters.micro_red && (
                <Comparison title="Por micro red" label="Micro red" rows={view.regions} onPick={(id) => set({ micro_red: id, facility_id: "" })} />
              )}
              <Comparison
                title="Por establecimiento"
                label="Establecimiento"
                rows={view.facilities}
                onPick={filters.facility_id ? undefined : (id) => set({ facility_id: id })}
              />
            </div>

            <section className="min-w-0">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{selectedPackage ? `Prestaciones de ${selectedPackage.name}` : "Cumplimiento por paquete"}</h2>
                  <p className="text-xs text-muted-foreground">
                    {selectedPackage
                      ? `${formatAge(selectedPackage.min_age_days)} – ${formatAge(selectedPackage.max_age_days)} · cada prestación con los niños a los que ya les tocaba`
                      : "Elige un paquete para ver el detalle de sus prestaciones"}
                  </p>
                </div>
                {selectedPackage && (
                  <button className="flex items-center gap-1 text-sm font-semibold text-primary hover:underline" onClick={() => set({ package_id: "" })}>
                    <ArrowLeft className="size-4" />
                    Todos los paquetes
                  </button>
                )}
              </div>
              {selectedPackage ? (
                <Table head={["Prestación", "Niños", "Cumplidas", "Vencidas", "Cumplimiento"]} minWidth={640}>
                  {view.services.length ? (
                    groupByName(view.services).map(([groupName, items]) => [
                      <GroupRow key={`g-${groupName}`} colSpan={5}>
                        {groupName}
                      </GroupRow>,
                      ...items.map((x) => (
                        <Tr key={x.id}>
                          <Td className="font-medium">
                            {x.label}
                            <span className="block text-xs font-normal text-muted-foreground">{x.service.code}</span>
                          </Td>
                          <Td>{n(x.children)}</Td>
                          <Td>
                            {n(x.done)} de {n(x.due)}
                          </Td>
                          <Td>{x.overdue ? <span className="font-semibold text-destructive">{n(x.overdue)}</span> : "0"}</Td>
                          <MeterCell value={x.value} />
                        </Tr>
                      )),
                    ])
                  ) : (
                    <EmptyRow colSpan={5}>Ningún niño del filtro tiene todavía prestaciones exigibles de este paquete.</EmptyRow>
                  )}
                </Table>
              ) : (
                <Table head={["Paquete", "Edad", "Niños", "Cumplidas", "Vencidas", "Cumplimiento"]} minWidth={720}>
                  {view.packages.length ? (
                    view.packages.map((p) => (
                      <Tr key={p.id}>
                        <Td>
                          <button className="group flex items-center gap-1 text-left font-medium hover:text-primary" onClick={() => set({ package_id: p.id })}>
                            <span>
                              {p.label}
                              <span className="block text-xs font-normal text-muted-foreground">{p.pkg.code}</span>
                            </span>
                            <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                          </button>
                        </Td>
                        <Td className="whitespace-nowrap text-muted-foreground">
                          {formatAge(p.pkg.min_age_days)} – {formatAge(p.pkg.max_age_days)}
                        </Td>
                        <Td>{n(p.children)}</Td>
                        <Td>
                          {n(p.done)} de {n(p.due)}
                        </Td>
                        <Td>{p.overdue ? <span className="font-semibold text-destructive">{n(p.overdue)}</span> : "0"}</Td>
                        <MeterCell value={p.value} />
                      </Tr>
                    ))
                  ) : (
                    <EmptyRow colSpan={6}>
                      {data.stats.status.last_ok ? "No hay niños con prestaciones exigibles en este filtro." : "Aún no se calcula el cumplimiento: usa Recalcular ahora."}
                    </EmptyRow>
                  )}
                </Table>
              )}
            </section>
          </div>
        )}
      </LoadState>
    </>
  );
}

function groupByName<T extends { service: { group_name: string } }>(items: T[]) {
  const map = new Map<string, T[]>();
  for (const i of items) map.set(i.service.group_name, [...(map.get(i.service.group_name) ?? []), i]);
  return [...map.entries()];
}

function Select({
  label,
  value,
  all,
  onChange,
  children,
}: {
  label: string;
  value: string;
  all: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
      {label}
      <select className={`${inputClass} min-w-44`} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {children}
      </select>
    </label>
  );
}

function MeterCell({ value }: { value: number }) {
  return (
    <Td className="md:w-44">
      <div className="w-full min-w-28">
        <div className="mb-1 text-xs font-semibold tabular-nums">{value}%</div>
        <Progress value={value} tone={toneFor(value)} />
      </div>
    </Td>
  );
}

/** Tabla comparativa; con `onPick`, el nombre filtra la pantalla por esa micro red o establecimiento. */
function Comparison({ title, label, rows, onPick }: { title: string; label: string; rows: Row[]; onPick?: (id: string) => void }) {
  return (
    <section className="min-w-0">
      <h2 className="font-semibold">{title}</h2>
      <p className="mb-3 text-xs text-muted-foreground">De menor a mayor cumplimiento</p>
      <Table head={[label, "Niños", "Al día", "Cumplimiento"]} minWidth={420}>
        {rows.length ? (
          rows.map((r) => (
            <Tr key={r.id || r.label}>
              <Td className="font-medium">
                {onPick && r.id ? (
                  <button className="text-left hover:text-primary hover:underline" onClick={() => onPick(r.id)}>
                    {r.label}
                  </button>
                ) : (
                  r.label
                )}
              </Td>
              <Td>{r.children}</Td>
              <Td>{r.ok}</Td>
              <MeterCell value={r.value} />
            </Tr>
          ))
        ) : (
          <EmptyRow colSpan={4}>Sin datos para mostrar.</EmptyRow>
        )}
      </Table>
    </section>
  );
}
