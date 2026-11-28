"use client";

import { useEffect, useState } from "react";
import { useBackendAction, useBackendQuery } from "@/hooks/use-backend";
import { loadHisGuardians, registerHisGuardian } from "@/lib/actions/admin/his-population";
import type { HisGuardianRow } from "@/lib/api/types";
import { secondaryButtonClass, type Tone } from "@/lib/dashboard/cred";
import { formatDate } from "@/lib/sisnat/dates";
import { EmptyRow, FilterBar, PersonCell, StatusBadge, Table, Td, Tr } from "@/components/dashboard/shared";
import { LoadState, SearchField } from "@/components/dashboard/admin/common";
import { FilterSelect, SIZES, ServerPager } from "@/components/dashboard/admin/his-shared";
import type { Nav } from "@/components/dashboard/views/packages-view";

const accountLabels: Record<HisGuardianRow["status"], { label: string; tone: Tone; hint: string }> = {
  account: { label: "Con cuenta", tone: "good", hint: "Ya entra a su portal" },
  registered: { label: "Sin cuenta", tone: "muted", hint: "Aún no tiene usuario del portal" },
  unregistered: { label: "Sin cuenta", tone: "muted", hint: "Aún no tiene usuario del portal" },
};

/**
 * Todos los padres, madres y apoderados de HIS-MINSA (tablas MAESTRO_APODERADO / PACIENTE_APODERADO),
 * paginados en el backend, con sus hijos y si ya tienen cuenta del portal. "Ver ficha" abre su ficha; si
 * aún no está en SICNA, primero lo agrega (el backend le vincula solos sus hijos de HIS).
 */
export function HisGuardiansList({ nav, onRegistered }: { nav: Nav; onRegistered?: () => void }) {
  const run = useBackendAction();
  const [text, setText] = useState("");
  const [q, setQ] = useState<string | undefined>();
  const [account, setAccount] = useState<string | undefined>();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(SIZES[0]);
  const [busy, setBusy] = useState<string | null>(null);

  // La búsqueda se envía al dejar de escribir, para no consultar HIS en cada tecla.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = text.trim() || undefined;
      setQ((prev) => (prev === next ? prev : next));
      setPage(0);
    }, 400);
    return () => clearTimeout(timer);
  }, [text]);

  const list = useBackendQuery(`his-guardians-${JSON.stringify({ q, account, page, size })}`, () => loadHisGuardians(q, account, page, size));
  const data = list.data;

  async function openFile(g: HisGuardianRow) {
    if (g.guardian_id) {
      nav.go({ name: "guardianDetail", guardianId: g.guardian_id });
      return;
    }
    // Aún no está en SICNA: se agrega con sus datos de HIS (y sus hijos) y se abre su ficha.
    setBusy(g.document_number);
    const created = await run(registerHisGuardian({ full_name: g.full_name, dni: g.document_number, phone: g.phone, email: g.email }));
    setBusy(null);
    if (created) {
      onRegistered?.();
      nav.go({ name: "guardianDetail", guardianId: created.id });
    }
  }

  if (data && !data.available) {
    return (
      <p className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
        La base de HIS-MINSA conectada no tiene datos de padres (tablas MAESTRO_APODERADO y PACIENTE_APODERADO). Registra a los
        padres en la pestaña <b>Registrados en SICNA</b>, o ellos pueden crear su cuenta en el registro.
      </p>
    );
  }

  return (
    <>
      <FilterBar>
        <SearchField value={text} onChange={setText} placeholder="Nombre, DNI del padre o DNI/CNV de un hijo" />
        <FilterSelect
          label="Cuenta en SICNA"
          value={account}
          all="Todos"
          onChange={(v) => {
            setAccount(v);
            setPage(0);
          }}
        >
          <option value="con_cuenta">Con cuenta</option>
          <option value="sin_cuenta">Sin cuenta</option>
        </FilterSelect>
        <p className="ml-auto self-center text-sm text-muted-foreground">{(data?.total ?? 0).toLocaleString("es-PE")} padres</p>
      </FilterBar>

      <LoadState loading={list.loading && !data} error={list.error} onRetry={list.reload}>
        <div className={list.loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <Table head={["Padre o apoderado", "Contacto", "Hijos según HIS", "Cuenta", ""]} minWidth={980}>
            {data?.guardians.length ? (
              data.guardians.map((g) => {
                const state = accountLabels[g.status];
                return (
                  <Tr key={g.document_number}>
                    <Td>
                      <PersonCell name={g.full_name} detail={`DNI ${g.document_number}`} />
                    </Td>
                    <Td>
                      <span className="grid max-md:text-right">
                        <span>{g.phone || "—"}</span>
                        {g.email && <span className="text-xs text-muted-foreground">{g.email}</span>}
                      </span>
                    </Td>
                    <Td>
                      <span className="flex flex-wrap gap-1.5 max-md:justify-end">
                        {g.children.map((c) => (
                          <span
                            key={c.document_number}
                            title={`${c.document_type} ${c.document_number}${c.birth_date ? ` · ${formatDate(c.birth_date)}` : ""} · ${c.relationship}`}
                            className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                          >
                            {c.name ?? `${c.document_type} ${c.document_number}`}
                          </span>
                        ))}
                      </span>
                    </Td>
                    <Td>
                      <span title={state.hint}>
                        <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
                      </span>
                    </Td>
                    <Td>
                      <button className={`${secondaryButtonClass} h-9`} onClick={() => openFile(g)} disabled={busy === g.document_number}>
                        {busy === g.document_number ? "Abriendo..." : "Ver ficha"}
                      </button>
                    </Td>
                  </Tr>
                );
              })
            ) : (
              <EmptyRow colSpan={5}>No hay padres de HIS-MINSA para esta búsqueda.</EmptyRow>
            )}
          </Table>
        </div>
        <ServerPager
          total={data?.total ?? 0}
          page={page}
          size={size}
          loading={list.loading}
          label="padres"
          onPage={setPage}
          onSize={(n) => {
            setSize(n);
            setPage(0);
          }}
        />
      </LoadState>
    </>
  );
}
