"use client";

import { Save, Search } from "lucide-react";
import { useState } from "react";
import { useBackendAction } from "@/hooks/use-backend";
import { loadHisGuardians } from "@/lib/actions/admin/his-population";
import { saveGuardian } from "@/lib/actions/admin/people";
import type { HisGuardianRow } from "@/lib/api/types";
import { buttonClass, inputClass, secondaryButtonClass } from "@/lib/dashboard/cred";
import { formatDate } from "@/lib/sisnat/dates";
import { TextField, labelClass, submitWith } from "@/components/dashboard/forms";
import { optional, required } from "@/components/dashboard/admin/common";

/**
 * Nuevo usuario con rol Apoderado. No crea un usuario suelto: se escribe el DNI, se buscan sus datos y
 * sus hijos en HIS-MINSA y se crea el padre con su cuenta del portal (el backend le vincula solos los
 * hijos que HIS le asocia). Si el padre ya estaba en SICNA sin cuenta, solo se le crea la cuenta.
 * La contraseña es temporal: el padre la cambia al primer ingreso.
 */
export function GuardianUserForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const run = useBackendAction();
  const [dni, setDni] = useState("");
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState<string | null>(null);
  const [found, setFound] = useState<HisGuardianRow | null>(null);
  const [hisAvailable, setHisAvailable] = useState(true);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");

  async function search() {
    if (!/^\d{8}$/.test(dni)) return;
    setSearching(true);
    const page = await run(loadHisGuardians(dni, undefined, 0, 5), "Búsqueda en HIS-MINSA terminada");
    setSearching(false);
    if (!page) return;
    setHisAvailable(page.available);
    setFound(page.guardians.find((g) => g.document_number === dni) ?? null);
    setSearched(dni);
  }

  async function submit(form: FormData) {
    const password = required(form, "password");
    setNotice("");
    if (password !== required(form, "password_confirm")) {
      setNotice("Las contraseñas no coinciden");
      return;
    }
    const username = optional(form, "username") ?? dni;
    setPending(true);
    const saved = await run(
      saveGuardian(
        {
          full_name: required(form, "full_name"),
          dni,
          phone: optional(form, "phone"),
          email: optional(form, "email"),
          account_username: username,
          account_password: password,
        },
        found?.guardian_id ?? undefined,
      ),
    );
    setPending(false);
    if (saved) {
      onSaved();
      onClose();
    }
  }

  const ready = searched === dni;
  const hasAccount = found?.status === "account";

  return (
    <div className="grid gap-4">
      <form onSubmit={submitWith(search)} className="flex items-end gap-2">
        <label className={`${labelClass} min-w-0 flex-1`}>
          <span>
            DNI del padre, madre o apoderado<span className="text-destructive"> *</span>
          </span>
          <input
            inputMode="numeric"
            maxLength={8}
            placeholder="8 dígitos"
            value={dni}
            onChange={(e) => {
              setDni(e.target.value.replace(/\D/g, ""));
              setSearched(null);
              setFound(null);
            }}
            className={inputClass}
            autoFocus
          />
        </label>
        <button className={`${secondaryButtonClass} h-10`} type="submit" disabled={searching || dni.length !== 8}>
          <Search className="size-4" />
          {searching ? "Buscando..." : "Buscar"}
        </button>
      </form>

      {ready && (
        <>
          {found ? (
            <div className="grid gap-2 rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <span className="font-semibold">
                {found.full_name} · DNI {found.document_number}
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Hijos
              </span>
              {found.children.length ? (
                <ul className="grid gap-1">
                  {found.children.map((c) => (
                    <li key={c.document_number} className="text-muted-foreground">
                      <span className="font-medium text-foreground">{c.name ?? `${c.document_type} ${c.document_number}`}</span> ·{" "}
                      {c.document_type} {c.document_number}
                      {c.birth_date ? ` · ${formatDate(c.birth_date)}` : ""} · {c.relationship}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-muted-foreground">Sin hijos registrados en HIS-MINSA.</span>
              )}
            </div>
          ) : (
            <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
              {hisAvailable
                ? "Este DNI no figura como padre, madre o apoderado en HIS-MINSA. Puedes crear su cuenta igual, pero no tendrá hijos vinculados hasta que el establecimiento los vincule."
                : "La base de HIS-MINSA conectada no tiene datos de padres: completa sus datos a mano. Sus hijos se vinculan desde su ficha."}
            </p>
          )}

          {hasAccount ? (
            <p className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
              Este padre <b>ya tiene cuenta</b> del portal. Si olvidó su contraseña, restablécela desde su usuario en esta lista.
            </p>
          ) : (
            <form key={searched} onSubmit={submitWith(submit)} className="grid gap-4">
              <TextField label="Nombres y apellidos" name="full_name" required defaultValue={found?.full_name} placeholder="Ej. Rosa Quispe Llamocca" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField label="Celular" name="phone" inputMode="tel" defaultValue={found?.phone} placeholder="9xx xxx xxx" />
                <TextField label="Correo" name="email" type="email" defaultValue={found?.email} placeholder="Opcional" />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <TextField label="Usuario" name="username" defaultValue={dni} autoComplete="off" hint="Por defecto, su DNI" />
                <TextField label="Contraseña" name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="Mínimo 8 caracteres" />
                <TextField label="Repetir contraseña" name="password_confirm" type="password" required minLength={8} autoComplete="new-password" />
              </div>
              <p className="text-xs text-muted-foreground">Es una contraseña temporal: al primer ingreso el sistema le pedirá cambiarla.</p>
              {notice && (
                <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                  {notice}
                </p>
              )}
              <button className={buttonClass} type="submit" disabled={pending}>
                <Save className="size-4" />
                {pending ? "Creando..." : found?.guardian_id ? "Crear su cuenta" : "Crear padre y su cuenta"}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
