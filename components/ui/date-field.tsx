"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { inputClass } from "@/lib/dashboard/cred";
import { labelClass } from "@/components/dashboard/forms";

/**
 * Fecha siempre en orden Día / Mes / Año, con el mes por su nombre.
 *
 * El <input type="date"> del navegador usa el formato del idioma del navegador: en inglés,
 * "02/07/2024" es 7 de febrero. Los padres se confundían y el registro fallaba. Aquí no hay
 * ambigüedad: tres listas y, debajo, la fecha escrita en palabras.
 *
 * Envía la fecha como "AAAA-MM-DD" en un campo oculto con el `name` dado (lo mismo que enviaba
 * el input de fecha), así que los formularios y el backend no cambian. Uso no controlado
 * (`defaultValue`) o controlado (`value` + `onChange`, p. ej. en filtros).
 */

export const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

type Parts = { day: string; month: string; year: string };

const split = (iso?: string | null): Parts => {
  const [year = "", month = "", day = ""] = (iso ?? "").slice(0, 10).split("-");
  return { day: day ? String(Number(day)) : "", month: month ? String(Number(month)) : "", year };
};

const daysIn = (year: number, month: number) => new Date(year || 2000, month, 0).getDate();

function toIso({ day, month, year }: Parts): string | null {
  const d = Number(day);
  const m = Number(month);
  const y = Number(year);
  if (!d || !m || !y || d > daysIn(y, m)) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "2024-07-02" -> "2 de julio de 2024" */
export function dateInWords(iso: string) {
  const { day, month, year } = split(iso);
  return `${Number(day)} de ${MONTHS[Number(month) - 1]} de ${year}`;
}

export function DateField({
  label,
  name,
  required = false,
  defaultValue,
  value,
  onChange,
  min,
  max,
  hint,
  showWords = true,
}: {
  label: string;
  name?: string;
  required?: boolean;
  defaultValue?: string | null;
  /** Modo controlado: la fecha "AAAA-MM-DD" (o vacío). */
  value?: string | null;
  onChange?: (iso: string | undefined) => void;
  /** Límites "AAAA-MM-DD" (p. ej. no antes del nacimiento, no después de hoy). */
  min?: string | null;
  max?: string | null;
  hint?: string;
  showWords?: boolean;
}) {
  const controlled = value !== undefined;
  const [parts, setParts] = useState<Parts>(() => split(controlled ? value : defaultValue));
  const yearRef = useRef<HTMLSelectElement>(null);

  // En modo controlado, sigue al valor de afuera (p. ej. "Limpiar" en un filtro), sin borrar
  // lo que el usuario va eligiendo mientras la fecha aún está incompleta. Se ajusta durante el
  // render (patrón recomendado por React en vez de un efecto).
  const [synced, setSynced] = useState(value);
  if (controlled && value !== synced) {
    setSynced(value);
    if ((toIso(parts) ?? "") !== (value ?? "")) setParts(split(value));
  }

  const thisYear = new Date().getFullYear();
  const maxYear = max ? Number(max.slice(0, 4)) : thisYear + 2;
  const minYear = min ? Number(min.slice(0, 4)) : maxYear - 100;
  const years = useMemo(() => Array.from({ length: maxYear - minYear + 1 }, (_, i) => maxYear - i), [maxYear, minYear]);

  const iso = toIso(parts);
  const complete = !!(parts.day && parts.month && parts.year);
  const problem = !complete
    ? null
    : !iso
      ? `${MONTHS[Number(parts.month) - 1]} de ${parts.year} no tiene día ${parts.day}`
      : min && iso < min
        ? `No puede ser antes del ${dateInWords(min)}`
        : max && iso > max
          ? `No puede ser después del ${dateInWords(max)}`
          : null;
  const partial = !complete && !!(parts.day || parts.month || parts.year);

  // Bloquea el envío del formulario si la fecha está incompleta o no es válida.
  useEffect(() => {
    yearRef.current?.setCustomValidity(problem ?? (partial ? "Completa día, mes y año" : ""));
  }, [problem, partial]);

  function update(patch: Partial<Parts>) {
    const next = { ...parts, ...patch };
    setParts(next);
    const nextIso = toIso(next);
    onChange?.(nextIso && (!min || nextIso >= min) && (!max || nextIso <= max) ? nextIso : undefined);
  }

  const select = `${inputClass} min-w-0 px-2`;

  return (
    <div className={labelClass} role="group" aria-label={label}>
      <span>
        {label}
        {required && <span className="text-destructive"> *</span>}
      </span>
      <div className="grid grid-cols-[4.5rem_1fr_5.5rem] gap-2">
        <select aria-label={`${label}: día`} className={select} value={parts.day} required={required} onChange={(e) => update({ day: e.target.value })}>
          <option value="">Día</option>
          {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select aria-label={`${label}: mes`} className={select} value={parts.month} required={required} onChange={(e) => update({ month: e.target.value })}>
          <option value="">Mes</option>
          {MONTHS.map((m, i) => (
            <option key={m} value={String(i + 1)}>
              {m.charAt(0).toUpperCase() + m.slice(1)}
            </option>
          ))}
        </select>
        <select
          ref={yearRef}
          aria-label={`${label}: año`}
          className={select}
          value={parts.year}
          required={required}
          onChange={(e) => update({ year: e.target.value })}
        >
          <option value="">Año</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>
      </div>
      {name && <input type="hidden" name={name} value={iso && !problem ? iso : ""} />}
      {problem ? (
        <span className="text-xs font-medium text-destructive">{problem}</span>
      ) : iso && showWords ? (
        <span className="text-xs font-normal text-muted-foreground">
          {dateInWords(iso)}
          {hint ? ` · ${hint}` : ""}
        </span>
      ) : (
        hint && <span className="text-xs font-normal text-muted-foreground">{hint}</span>
      )}
    </div>
  );
}
