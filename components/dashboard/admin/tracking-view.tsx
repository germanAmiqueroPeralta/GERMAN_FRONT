"use client";

import {
  Baby,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Contact,
  Database,
  MinusCircle,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useBackendAction, useBackendQuery } from "@/hooks/use-backend";
import { loadHisCatalog, loadHisChildren, loadHisFollowup, loadHisGuardians } from "@/lib/actions/admin/his-population";
import { applicableServices, packagePhase, serviceState, type ServiceState } from "@/lib/api/cred";
import {
  birthConditionLabels,
  childName,
  type CarePackage,
  type CareService,
  type ChildControl,
  type ChildLike,
  type Guardian,
  type HisChildRow,
  type HisGuardianRow,
  type PortalChild,
  type PortalControl,
} from "@/lib/api/types";
import { secondaryButtonClass } from "@/lib/dashboard/cred";
import { addDays, ageDays, formatAge, formatDate } from "@/lib/sisnat/dates";
import { PageTitle, Progress, StatusBadge, groupBy, toneFor } from "@/components/dashboard/shared";
import { LoadState, SearchField } from "@/components/dashboard/admin/common";
import { ControlDetailModal } from "@/components/dashboard/guardian/portal-views";
import { Modal } from "@/components/ui/modal";
import type { Nav } from "@/components/dashboard/views/packages-view";

type Mode = "guardian" | "child";

export type ServiceRow = { service: CareService; control?: ChildControl; state: ServiceState };
type PackageRow = { pkg: CarePackage; phase: "current" | "past" | "future"; services: ServiceRow[]; done: number; due: number };
export type Followup = {
  child: ChildLike;
  age: number;
  packages: PackageRow[];
  counts: Record<ServiceState, number>;
  coverage: number;
};

export const states: Record<ServiceState, { label: string; icon: LucideIcon; box: string; iconClass: string }> = {
  completed: { label: "Cumplido", icon: CheckCircle2, box: "border-success/30 bg-success/10", iconClass: "text-success" },
  overdue: { label: "No cumplido", icon: XCircle, box: "border-destructive/30 bg-destructive/10", iconClass: "text-destructive" },
  due: { label: "Falta", icon: Clock, box: "border-warning/40 bg-warning/10", iconClass: "text-warning" },
  upcoming: { label: "Próximo", icon: CalendarClock, box: "border-border bg-muted/40", iconClass: "text-muted-foreground" },
  not_applicable: { label: "No aplica", icon: MinusCircle, box: "border-border bg-muted/40", iconClass: "text-muted-foreground" },
};


/** Paquetes del niño con el estado de cada prestación (cumplida, vencida, falta o próxima). */
export function followup(
  child: ChildLike,
  data: { controls: ChildControl[]; packages: CarePackage[]; services: CareService[] },
): Followup {
  const age = ageDays(child.birth_date);
  const controls = new Map(data.controls.filter((c) => c.child_id === child.id).map((c) => [c.service_id, c]));
  const services = applicableServices(child, data.packages, data.services);
  const counts: Record<ServiceState, number> = { completed: 0, overdue: 0, due: 0, upcoming: 0, not_applicable: 0 };

  const packages = data.packages
    .map((pkg) => {
      const rows = services
        .filter((s) => s.package_id === pkg.id)
        .sort((a, b) => a.group_order - b.group_order || a.sort_order - b.sort_order)
        .map((service) => {
          const control = controls.get(service.id);
          const state = serviceState(age, service, control);
          counts[state]++;
          return { service, control, state };
        });
      const done = rows.filter((r) => r.state === "completed").length;
      const due = rows.filter((r) => r.state !== "upcoming" && r.state !== "not_applicable").length;
      return { pkg, phase: packagePhase(age, pkg), services: rows, done, due };
    })
    .filter((p) => p.services.length);

  const due = counts.completed + counts.overdue + counts.due;
  return { child, age, packages, counts, coverage: due ? Math.round((counts.completed / due) * 100) : 100 };
}

/* ───────────── Pantalla de búsqueda ───────────── */

/**
 * Búsqueda y seguimiento sobre HIS-MINSA: por padre (los padres de HIS y sus hijos) o por hijo (los
 * niños de HIS). La búsqueda la hace el backend en HIS; el seguimiento de cada niño se lee en vivo.
 */
export function TrackingSearchView({ nav }: { nav: Nav }) {
  const catalog = useBackendQuery("his-catalog", loadHisCatalog);
  const [mode, setMode] = useState<Mode>("guardian");
  const [text, setText] = useState("");
  const [q, setQ] = useState<string | undefined>();
  const [guardian, setGuardian] = useState<HisGuardianRow | null>(null);
  const [viewing, setViewing] = useState<{ child: PortalChild; controls: PortalControl[]; parents: { guardian: { full_name: string }; relationship: string }[] } | null>(null);
  const run = useBackendAction();

  // Se busca en HIS al dejar de escribir.
  useEffect(() => {
    const timer = setTimeout(() => setQ((prev) => (prev === (text.trim() || undefined) ? prev : text.trim() || undefined)), 400);
    return () => clearTimeout(timer);
  }, [text]);

  const guardians = useBackendQuery(`tracking-guardians-${mode}-${q ?? ""}`, () =>
    mode === "guardian" ? loadHisGuardians(q, undefined, 0, 50) : Promise.resolve({ ok: true as const, data: null, msg: "" }),
  );
  const children = useBackendQuery(`tracking-children-${mode}-${q ?? ""}`, () =>
    mode === "child" ? loadHisChildren({ q }, 0, 50) : Promise.resolve({ ok: true as const, data: null, msg: "" }),
  );

  function switchMode(next: Mode) {
    setMode(next);
    setText("");
    setQ(undefined);
    setGuardian(null);
  }

  async function openChild(row: HisChildRow) {
    const data = await run(loadHisFollowup([row.document_number]), "Seguimiento leído de HIS-MINSA");
    const child = data?.children[0];
    if (!child) return;
    setViewing({
      child,
      controls: data.controls,
      parents: row.his_guardians.map((g) => ({ guardian: { full_name: g.full_name }, relationship: g.relationship })),
    });
  }

  const packages = catalog.data?.packages ?? [];
  const services = catalog.data?.services ?? [];
  const guardianRows = guardians.data?.guardians ?? [];
  const childRows = children.data?.children ?? [];
  const total = mode === "guardian" ? (guardians.data?.total ?? 0) : (children.data?.total ?? 0);
  const listLoading = mode === "guardian" ? guardians.loading : children.loading;

  return (
    <>
      <PageTitle
        kicker="Atención CRED"
        title="Búsqueda y seguimiento"
        subtitle="Busca a un padre para ver a sus hijos, o directamente al niño, y revisa qué prestaciones cumplió (datos de HIS-MINSA)."
      />
      <LoadState loading={catalog.loading && !catalog.data} error={catalog.error} onRetry={catalog.reload}>
        <div className="mb-4 inline-flex rounded-lg border border-border bg-card p-1" role="tablist">
          {(
            [
              ["guardian", "Por padre", Contact],
              ["child", "Por hijo", Baby],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              role="tab"
              aria-selected={mode === value}
              onClick={() => switchMode(value)}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition ${mode === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <section className="grid min-w-0 content-start gap-3 self-start rounded-xl border border-border bg-card p-4">
            <SearchField
              value={text}
              onChange={setText}
              placeholder={mode === "guardian" ? "Nombre o DNI del padre, o DNI del hijo" : "Nombre o DNI/CNV del niño, o DNI del padre"}
            />
            <p className="text-xs text-muted-foreground">
              {listLoading ? "Buscando en HIS-MINSA..." : `${total.toLocaleString("es-PE")} ${mode === "guardian" ? "padres" : "niños"}`}
              {total > 50 && !listLoading ? " · se muestran los primeros 50, afina la búsqueda" : ""}
            </p>
            <ul className={`-mx-1 grid max-h-[32rem] grid-cols-[minmax(0,1fr)] gap-1 overflow-y-auto pr-1 [scrollbar-width:thin] ${listLoading ? "opacity-60" : ""}`}>
              {mode === "guardian"
                ? guardianRows.map((g) => (
                    <ResultRow
                      key={g.document_number}
                      active={g.document_number === guardian?.document_number}
                      onClick={() => setGuardian(g)}
                      title={g.full_name}
                      detail={`DNI ${g.document_number} · ${g.children.length} hijo(s)`}
                    />
                  ))
                : childRows.map((c) => (
                    <ResultRow
                      key={c.document_number}
                      active={c.document_number === viewing?.child.dni}
                      onClick={() => openChild(c)}
                      title={[c.first_names, c.last_names].filter(Boolean).join(" ") || `${c.document_type} ${c.document_number}`}
                      detail={`${c.birth_date ? formatAge(ageDays(c.birth_date)) : "—"} · ${c.document_type} ${c.document_number}`}
                      side={
                        c.coverage && c.coverage.level !== "pending" ? (
                          <StatusBadge tone={toneFor(c.coverage.value)}>{c.coverage.value}%</StatusBadge>
                        ) : undefined
                      }
                    />
                  ))}
              {!listLoading && (mode === "guardian" ? guardianRows : childRows).length === 0 && (
                <li className="px-2 py-8 text-center text-sm text-muted-foreground">
                  {mode === "guardian" && guardians.data && !guardians.data.available
                    ? "La base de HIS-MINSA conectada no tiene datos de padres: busca por hijo."
                    : "Sin resultados."}
                </li>
              )}
            </ul>
          </section>

          <section className="min-w-0">
            {mode === "guardian" ? (
              guardian ? (
                <HisGuardianChildren
                  key={guardian.document_number}
                  guardian={guardian}
                  packages={packages}
                  services={services}
                  onOpen={(child, controls) =>
                    setViewing({
                      child,
                      controls,
                      parents: [{ guardian: { full_name: guardian.full_name }, relationship: child.relationship }],
                    })
                  }
                  nav={nav}
                />
              ) : (
                <Placeholder icon={Contact} text="Busca y elige a un padre para ver a sus hijos." />
              )
            ) : (
              <Placeholder icon={Baby} text="Busca y elige a un niño para abrir su seguimiento." />
            )}
          </section>
        </div>

        {viewing && (
          <FollowupModal
            followup={followup(viewing.child, { controls: viewing.controls, packages, services })}
            parents={viewing.parents}
            onClose={() => setViewing(null)}
            renderPick={(row, close) => (
              <ControlDetailModal
                row={row}
                child={viewing.child}
                pkg={packages.find((p) => p.id === row.service.package_id)}
                facilities={[]}
                onClose={close}
              />
            )}
            footer={
              <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <Database className="size-4" />
                Solo lectura: las atenciones se registran en HIS-MINSA{viewing.child.facility_name ? ` · ${viewing.child.facility_name}` : ""}.
              </p>
            }
          />
        )}
      </LoadState>
    </>
  );
}

/** Hijos de un padre de HIS con su seguimiento (se leen de HIS al elegir al padre). */
function HisGuardianChildren({
  guardian,
  packages,
  services,
  onOpen,
  nav,
}: {
  guardian: HisGuardianRow;
  packages: CarePackage[];
  services: CareService[];
  onOpen: (child: PortalChild, controls: PortalControl[]) => void;
  nav: Nav;
}) {
  const documents = guardian.children.map((c) => c.document_number);
  const data = useBackendQuery(`tracking-followup-${documents.join(",")}`, () => loadHisFollowup(documents));
  const relationships = new Map(guardian.children.map((c) => [c.document_number, c.relationship]));

  const kids = (data.data?.children ?? []).map((child) => ({
    child: { ...child, relationship: relationships.get(child.dni ?? "") ?? child.relationship },
    relationship: relationships.get(child.dni ?? "") ?? child.relationship,
  }));
  const summaries = new Map(kids.map(({ child }) => [child.id, followup(child, { controls: data.data?.controls ?? [], packages, services })]));

  return (
    <LoadState loading={data.loading && !data.data} error={data.error} onRetry={data.reload}>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        {guardian.guardian_id && (
          <button className={secondaryButtonClass} onClick={() => nav.go({ name: "guardianDetail", guardianId: guardian.guardian_id! })}>
            Ver ficha del padre
            <ChevronRight className="size-4" />
          </button>
        )}
      </div>
      <GuardianChildren
        guardian={{ full_name: guardian.full_name, dni: guardian.document_number, phone: guardian.phone }}
        kids={kids}
        summaries={summaries}
        onOpen={(id) => {
          const child = kids.find((k) => k.child.id === id)?.child;
          if (child) onOpen(child, (data.data?.controls ?? []).filter((c) => c.child_id === id));
        }}
      />
    </LoadState>
  );
}

function ResultRow({
  title,
  detail,
  side,
  active,
  onClick,
}: {
  title: string;
  detail: string;
  side?: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        onClick={onClick}
        aria-pressed={active}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition ${active ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-accent/60"}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{title}</span>
          <span className="block truncate text-xs text-muted-foreground">{detail}</span>
        </span>
        {side}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

function Placeholder({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
      <Icon className="size-8 text-primary/60" />
      {text}
    </div>
  );
}

export function GuardianChildren({
  guardian,
  kids,
  summaries,
  onOpen,
  showGuardian = true,
}: {
  guardian: Pick<Guardian, "full_name" | "dni" | "phone">;
  kids: { child: ChildLike; relationship: string }[];
  summaries: Map<string, Followup>;
  onOpen: (childId: string) => void;
  showGuardian?: boolean;
}) {
  return (
    <div className="grid gap-4">
      <div className={`flex flex-wrap items-center gap-x-8 gap-y-2 rounded-xl border border-border bg-card p-5 text-sm ${showGuardian ? "" : "hidden"}`}>
        <span>
          <span className="block text-xs text-muted-foreground">Padre o apoderado</span>
          <span className="font-semibold">{guardian.full_name}</span>
        </span>
        <span>
          <span className="block text-xs text-muted-foreground">DNI</span>
          {guardian.dni}
        </span>
        <span>
          <span className="block text-xs text-muted-foreground">Celular</span>
          {guardian.phone || "—"}
        </span>
      </div>
      <h2 className="text-lg font-semibold">Hijos ({kids.length})</h2>
      {kids.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {kids.map(({ child, relationship }) => {
            const s = summaries.get(child.id)!;
            return (
              <button
                key={child.id}
                onClick={() => onOpen(child.id)}
                className="grid gap-3 rounded-xl border border-border bg-card p-5 text-left transition hover:border-primary/40 hover:bg-accent/40"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{childName(child)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatAge(s.age)} · {relationship} · {birthConditionLabels[child.birth_condition]}
                    </span>
                  </span>
                  <StatusBadge tone={toneFor(s.coverage)}>{s.coverage}%</StatusBadge>
                </span>
                <Progress value={s.coverage} tone={toneFor(s.coverage)} />
                <Counts counts={s.counts} />
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  Ver seguimiento
                  <ChevronRight className="size-4" />
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <Placeholder icon={Baby} text="Este padre aún no tiene hijos vinculados." />
      )}
    </div>
  );
}

function Counts({ counts }: { counts: Record<ServiceState, number> }) {
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {(["completed", "overdue", "due", "upcoming"] as const).map((k) => {
        const { label, icon: Icon, iconClass } = states[k];
        return (
          <span key={k} className="inline-flex items-center gap-1">
            <Icon className={`size-3.5 ${iconClass}`} />
            <b className="tabular-nums">{counts[k]}</b> {label.toLowerCase()}
          </span>
        );
      })}
    </span>
  );
}

/* ───────────── Modal de seguimiento del niño ───────────── */

/**
 * Seguimiento de un niño: resumen y línea de tiempo de paquetes. Al elegir una prestación,
 * `renderPick` decide qué se abre encima (registrar para el admin, solo ver para el padre).
 */
export function FollowupModal({
  followup: f,
  parents,
  onClose,
  renderPick,
  footer,
}: {
  followup: Followup;
  parents: { guardian: Pick<Guardian, "full_name">; relationship: string }[];
  onClose: () => void;
  renderPick: (row: ServiceRow, close: () => void) => React.ReactNode;
  footer?: React.ReactNode;
}) {
  const [edit, setEdit] = useState<ServiceRow | null>(null);
  const timeline = [
    ...f.packages.filter((p) => p.phase === "current").reverse(),
    ...f.packages.filter((p) => p.phase === "past").sort((a, b) => b.pkg.max_age_days - a.pkg.max_age_days),
  ];

  return (
    <>
      <Modal
        wide
        title={childName(f.child)}
        subtitle={`${formatAge(f.age)} · Padrón ${f.child.padron_code} · ${birthConditionLabels[f.child.birth_condition]}`}
        onClose={onClose}
      >
        <div className="grid gap-5">
          <div className="grid gap-3 rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                Cumplimiento: <b className="tabular-nums">{f.coverage}%</b>
                <span className="text-muted-foreground"> de lo que ya le tocaba</span>
              </span>
              {parents.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  {parents.map((p) => `${p.guardian.full_name} (${p.relationship})`).join(" · ")}
                </span>
              )}
            </div>
            <Progress value={f.coverage} tone={toneFor(f.coverage)} />
            <Counts counts={f.counts} />
          </div>

          {timeline.length ? (
            <ol className="grid">
              {timeline.map((p, i) => (
                <TimelineItem
                  key={p.pkg.id}
                  row={p}
                  child={f.child}
                  first={i === 0}
                  last={i === timeline.length - 1}
                  onPick={setEdit}
                />
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">Todavía no le corresponde ningún paquete.</p>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <button className={secondaryButtonClass} onClick={onClose}>
              Cerrar
            </button>
            {footer}
          </div>
        </div>
      </Modal>

      {edit && renderPick(edit, () => setEdit(null))}
    </>
  );
}

/**
 * Un paquete en la línea de tiempo (del actual hacia los anteriores): cerrado muestra solo
 * nombre y descripción; al hacer clic se despliegan sus prestaciones.
 */
function TimelineItem({
  row,
  child,
  first,
  last,
  onPick,
}: {
  row: PackageRow;
  child: ChildLike;
  first: boolean;
  last: boolean;
  onPick: (row: ServiceRow) => void;
}) {
  const [open, setOpen] = useState(first);

  return (
    <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3">
      <span className="relative flex justify-center">
        <span
          className={`relative z-10 mt-2 size-3 rounded-full border-2 ${first ? "border-primary bg-primary" : "border-muted-foreground/50 bg-card"}`}
        />
        {!last && <span className="absolute bottom-0 top-2 w-px bg-border" />}
      </span>
      <div className={last ? "" : "pb-3"}>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex w-full items-start gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-accent/50"
        >
          <span className="min-w-0 flex-1">
            <span className={`block text-sm ${first ? "font-semibold" : "font-medium"}`}>{row.pkg.name}</span>
            {row.pkg.description && <span className="block truncate text-xs text-muted-foreground">{row.pkg.description}</span>}
          </span>
          <ChevronRight className={`mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        {open && (
          <div className="mt-2 grid gap-3 px-2">
            {groupBy(row.services, (s) => s.service.group_name).map(([group, items]) => (
              <div key={group} className="grid gap-1.5">
                <p className="text-[11px] font-semibold tracking-wide text-muted-foreground">{group}</p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {items.map((item) => (
                    <ServiceChip key={item.service.id} item={item} child={child} onClick={() => onPick(item)} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

function ServiceChip({ item, child, onClick }: { item: ServiceRow; child: ChildLike; onClick: () => void }) {
  const { label, icon: Icon, box, iconClass } = states[item.state];
  const { service, control } = item;
  const when =
    item.state === "completed"
      ? `Atendido el ${formatDate(control?.completed_date)}`
      : control?.scheduled_date
        ? `Cita ${formatDate(control.scheduled_date)}`
        : item.state === "upcoming"
          ? `Desde ${formatDate(addDays(child.birth_date, service.min_age_days))}`
          : item.state === "overdue"
            ? `Venció el ${formatDate(addDays(child.birth_date, service.max_age_days))}`
            : `Hasta ${formatDate(addDays(child.birth_date, service.max_age_days))}`;

  return (
    <button
      onClick={onClick}
      disabled={!child.active}
      title={`${label} · clic para ver el detalle`}
      className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition hover:brightness-95 disabled:cursor-default ${box}`}
    >
      <Icon className={`size-4 shrink-0 ${iconClass}`} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{service.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {label} · {when}
        </span>
      </span>
    </button>
  );
}
