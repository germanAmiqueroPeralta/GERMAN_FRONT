"use client";

import { ClipboardCheck, Database, Download, RefreshCw, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useBackendAction, useBackendQuery } from "@/hooks/use-backend";
import { lookupHisChild } from "@/lib/actions/admin/his";
import { exportHisChildren, loadHisCatalog, loadHisChildren, loadHisCoverageStatus, refreshHisCoverage } from "@/lib/actions/admin/his-population";
import {
  birthConditionLabels,
  type CarePackage,
  type CareService,
  type HisChildFilters,
  type HisChildRow,
  type HisCoverageLevel,
  type HisCoverageStatus,
  type HisLookup,
} from "@/lib/api/types";
import { secondaryButtonClass, type Tone } from "@/lib/dashboard/cred";
import { ageDays, formatAge, formatDate } from "@/lib/sisnat/dates";
import { EmptyRow, FilterBar, PersonCell, ResetButton, StatusBadge, Table, Td, Tr } from "@/components/dashboard/shared";
import { LoadState, SearchField } from "@/components/dashboard/admin/common";
import { FollowupModal, followup } from "@/components/dashboard/admin/tracking-view";
import { ControlDetailModal } from "@/components/dashboard/guardian/portal-views";
import { ALL_LIMIT, FilterSelect, SIZES, ServerPager } from "@/components/dashboard/admin/his-shared";
import type { Nav } from "@/components/dashboard/views/packages-view";

/**
 * Todos los niños de HIS-MINSA (SQL Server), página por página: el backend filtra en HIS y suma la
 * cobertura del último cálculo. Así funciona igual con 500 niños que con el HIS real completo.
 * "Todos" solo se ofrece hasta 2000 filas; para más, se exporta a CSV (Excel).
 */


export const levelLabels: Record<HisCoverageLevel, string> = {
  ok: "Al día",
  late: "Con retraso",
  critical: "Crítico",
  pending: "Sin prestaciones aún",
};
export const levelTone: Record<HisCoverageLevel, Tone> = { ok: "good", late: "warn", critical: "danger", pending: "muted" };

const AGES = [
  { value: "0", label: "Menores de 1 año" },
  { value: "1", label: "1 año" },
  { value: "2", label: "2 años" },
  { value: "3", label: "3 años" },
  { value: "4", label: "4 años" },
  { value: "5", label: "5 a 11 años" },
];
const CONDITIONS = [
  { value: "risk", label: "Prematuro o bajo peso" },
  { value: "premature", label: "Prematuro" },
  { value: "low_weight", label: "Bajo peso" },
  { value: "premature_low_weight", label: "Prematuro y bajo peso" },
  { value: "none", label: "Normal" },
];

const EMPTY: HisChildFilters = {};

export function HisChildrenList({ nav }: { nav: Nav }) {
  const run = useBackendAction();
  const [filters, setFilters] = useState<HisChildFilters>(EMPTY);
  const [text, setText] = useState("");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(SIZES[0]);
  const [exporting, setExporting] = useState(false);
  const [viewing, setViewing] = useState<HisChildRow | null>(null);

  // La búsqueda se envía al dejar de escribir, para no consultar HIS en cada tecla.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => (f.q === (text.trim() || undefined) ? f : { ...f, q: text.trim() || undefined }));
      setPage(0);
    }, 400);
    return () => clearTimeout(timer);
  }, [text]);

  const catalog = useBackendQuery("his-catalog", loadHisCatalog);
  const key = JSON.stringify({ filters, page, size });
  const list = useBackendQuery(`his-children-${key}`, () => loadHisChildren(filters, page, size));

  const facilities = useMemo(() => catalog.data?.facilities ?? [], [catalog.data]);
  const microRedes = useMemo(
    () => [...new Set(facilities.map((f) => f.micro_red).filter((m): m is string => !!m))].sort((a, b) => a.localeCompare(b)),
    [facilities],
  );
  const facilityOptions = useMemo(
    () =>
      facilities
        .filter((f) => !filters.micro_red || f.micro_red === filters.micro_red)
        .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "")),
    [facilities, filters.micro_red],
  );

  const set = (patch: Partial<HisChildFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(0);
  };
  const reset = () => {
    setText("");
    setFilters(EMPTY);
    setPage(0);
  };

  const data = list.data;
  const total = data?.total ?? 0;
  const needsCoverage = !!(filters.level || filters.condition);

  async function exportCsv() {
    setExporting(true);
    const result = await run(exportHisChildren(filters));
    setExporting(false);
    if (!result) return;
    const blob = new Blob([result.content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = result.filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <FilterBar>
        <SearchField value={text} onChange={setText} placeholder="Nombre, DNI/CNV del niño o DNI del padre" />
        <FilterSelect label="Micro red" value={filters.micro_red} all="Todas" onChange={(v) => set({ micro_red: v, facility_id: undefined })}>
          {microRedes.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Establecimiento" value={filters.facility_id} all="Todos" onChange={(v) => set({ facility_id: v })}>
          {facilityOptions.map((f) => (
            <option key={f.id} value={String(f.id)}>
              {f.name ?? `Establecimiento ${f.id}`} ({f.children})
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Edad" value={filters.age} all="Todas" onChange={(v) => set({ age: v })}>
          {AGES.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Estado" value={filters.level} all="Todos" onChange={(v) => set({ level: v })}>
          {(Object.keys(levelLabels) as HisCoverageLevel[]).map((l) => (
            <option key={l} value={l}>
              {levelLabels[l]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Condición al nacer" value={filters.condition} all="Todas" onChange={(v) => set({ condition: v })}>
          {CONDITIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </FilterSelect>
        <ResetButton onClick={reset} />
        <span className="ml-auto flex items-center gap-3 self-center">
          <span className="text-sm text-muted-foreground">{total.toLocaleString("es-PE")} niños</span>
          <button className={`${secondaryButtonClass} h-10`} onClick={exportCsv} disabled={exporting || !total}>
            <Download className="size-4" />
            {exporting ? "Exportando..." : "Exportar (Excel)"}
          </button>
        </span>
      </FilterBar>

      <CoverageStatusBar onRefreshed={list.reload} />
      {needsCoverage && (
        <p className="mb-3 text-xs text-muted-foreground">
          Con filtro de estado o condición, la lista se ordena de menor a mayor cumplimiento (los más atrasados primero).
        </p>
      )}

      <LoadState loading={list.loading && !data} error={list.error} onRetry={list.reload}>
        <div className={list.loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <Table head={["Niño", "Nacimiento", "Establecimiento (HIS)", "Condición", "Cumplimiento", "Responsables", ""]} minWidth={1100}>
            {data?.children.length ? (
              data.children.map((c) => (
                <Tr key={c.document_number}>
                  <Td>
                    <PersonCell name={rowName(c)} detail={`${c.document_type} ${c.document_number}`} />
                  </Td>
                  <Td>
                    {c.birth_date ? (
                      <span className="grid max-md:text-right">
                        <span>{formatDate(c.birth_date)}</span>
                        <span className="text-xs text-muted-foreground">{formatAge(ageDays(c.birth_date))}</span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </Td>
                  <Td>
                    <span className="grid max-md:text-right">
                      <span>{c.facility_name ?? "—"}</span>
                      <span className="text-xs text-muted-foreground">{c.micro_red}</span>
                    </span>
                  </Td>
                  <Td>
                    {c.coverage ? (
                      <StatusBadge tone={c.coverage.birth_condition === "none" ? "muted" : "warn"}>
                        {birthConditionLabels[c.coverage.birth_condition]}
                      </StatusBadge>
                    ) : (
                      "—"
                    )}
                  </Td>
                  <Td>
                    {c.coverage ? (
                      <span className="grid gap-1 max-md:justify-items-end">
                        <StatusBadge tone={levelTone[c.coverage.level]}>
                          {c.coverage.level === "pending" ? levelLabels.pending : `${c.coverage.value}% · ${levelLabels[c.coverage.level]}`}
                        </StatusBadge>
                        <span className="text-xs text-muted-foreground">
                          {c.coverage.done} de {c.coverage.due}
                          {c.coverage.overdue ? ` · ${c.coverage.overdue} vencidas` : ""}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">Sin calcular</span>
                    )}
                  </Td>
                  <Td>
                    <Responsables row={c} nav={nav} />
                  </Td>
                  <Td>
                    <button className={`${secondaryButtonClass} h-9`} onClick={() => setViewing(c)}>
                      <ClipboardCheck className="size-4" />
                      Controles
                    </button>
                  </Td>
                </Tr>
              ))
            ) : (
              <EmptyRow colSpan={7}>No hay niños de HIS-MINSA para estos filtros.</EmptyRow>
            )}
          </Table>
        </div>

        <ServerPager
          total={total}
          page={page}
          size={size}
          loading={list.loading}
          label="niños"
          onPage={setPage}
          onSize={(n) => {
            setSize(n);
            setPage(0);
          }}
          tooMany={
            <>
              Son más de {ALL_LIMIT.toLocaleString("es-PE")}: para tenerlos todos juntos usa <b>Exportar (Excel)</b>.
            </>
          }
        />
      </LoadState>

      {viewing && catalog.data && (
        <HisChildControls row={viewing} packages={catalog.data.packages} services={catalog.data.services} onClose={() => setViewing(null)} />
      )}
    </>
  );
}

function rowName(c: HisChildRow) {
  const name = [c.first_names, c.last_names].filter(Boolean).join(" ");
  return name || `${c.document_type} ${c.document_number}`;
}

/** Responsables según HIS y, si ya los hay, los padres vinculados en SICNA (enlace a su ficha). */
function Responsables({ row, nav }: { row: HisChildRow; nav: Nav }) {
  if (!row.his_guardians.length && !row.linked.length) return <span className="text-xs text-muted-foreground">—</span>;
  const linked = new Set(row.linked.map((l) => l.full_name));
  return (
    <span className="flex flex-wrap gap-1.5 max-md:justify-end">
      {row.linked.map((l) => (
        <button
          key={l.guardian_id}
          onClick={() => nav.go({ name: "guardianDetail", guardianId: l.guardian_id })}
          title={l.verified ? "Vinculado en SICNA" : "Vínculo pendiente de verificar"}
          className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition hover:bg-primary/20"
        >
          {l.full_name.split(" ")[0]} · {l.relationship}
          {l.verified ? "" : " (pendiente)"}
        </button>
      ))}
      {row.his_guardians
        .filter((g) => !linked.has(g.full_name))
        .map((g) => (
          <span
            key={g.document_number}
            title={`Según HIS · DNI ${g.document_number} · aún sin cuenta en SICNA`}
            className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"
          >
            {g.full_name.split(" ")[0]} · {g.relationship}
          </span>
        ))}
    </span>
  );
}

/** Controles del niño: se leen en vivo de HIS al abrir (igual que en la ficha del padre). */
function HisChildControls({
  row,
  packages,
  services,
  onClose,
}: {
  row: HisChildRow;
  packages: CarePackage[];
  services: CareService[];
  onClose: () => void;
}) {
  const run = useBackendAction();
  const [found, setFound] = useState<HisLookup | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    run(lookupHisChild(row.document_number), "Controles leídos de HIS-MINSA").then((result) => {
      if (cancelled) return;
      if (result) setFound(result);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [row.document_number, run]);

  useEffect(() => {
    if (failed) onClose();
  }, [failed, onClose]);

  if (!found) return null;
  const f = followup(found.child, { controls: found.controls, packages, services });
  const parents = found.his_guardians.length
    ? found.his_guardians.map((g) => ({ guardian: { full_name: g.full_name }, relationship: g.relationship }))
    : row.linked.map((l) => ({ guardian: { full_name: l.full_name }, relationship: l.relationship }));

  return (
    <FollowupModal
      followup={f}
      parents={parents}
      onClose={onClose}
      renderPick={(pick, close) => (
        <ControlDetailModal row={pick} child={found.child} pkg={packages.find((p) => p.id === pick.service.package_id)} facilities={[]} onClose={close} />
      )}
      footer={
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Database className="size-4" />
          Solo lectura: las atenciones se registran en HIS-MINSA.
        </p>
      }
    />
  );
}

/** Cuándo se calculó la cobertura por última vez y botón para recalcular. La comparten lista, panel y estadísticas. */
export function CoverageStatusBar({ status, onRefreshed }: { status?: HisCoverageStatus; onRefreshed: () => void }) {
  const run = useBackendAction();
  const [busy, setBusy] = useState(false);
  const own = useBackendQuery("his-coverage-status", loadHisCoverageStatus);
  const current = status ?? own.data ?? undefined;
  const lastOk = current?.last_ok;
  const failed = current?.last?.status === "error" ? current.last : null;

  async function refresh() {
    setBusy(true);
    const ok = await run(refreshHisCoverage());
    setBusy(false);
    if (ok) {
      own.reload();
      onRefreshed();
    }
  }

  return (
    <div className="mb-4 flex flex-col justify-between gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm sm:flex-row sm:items-center">
      <span className="flex items-start gap-2 text-muted-foreground">
        <Users className="mt-0.5 size-4 shrink-0 text-primary" />
        <span>
          {lastOk?.finished_at ? (
            <>
              Cumplimiento calculado el <b className="text-foreground">{formatDateTime(lastOk.finished_at)}</b> con{" "}
              {lastOk.children.toLocaleString("es-PE")} niños de HIS-MINSA. Se recalcula solo cada {current?.interval_hours ?? 24} h; los datos del
              niño y sus controles se leen en vivo.
            </>
          ) : (
            <>Aún no se ha calculado el cumplimiento de los niños de HIS-MINSA.</>
          )}
          {failed && <span className="block text-destructive">El último cálculo falló: {failed.error}</span>}
        </span>
      </span>
      <button className={`${secondaryButtonClass} h-9 shrink-0`} onClick={refresh} disabled={busy}>
        <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} />
        {busy ? "Calculando..." : "Recalcular ahora"}
      </button>
    </div>
  );
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

