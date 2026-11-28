/**
 * Reglas de negocio CRED del frontend (lib/sisnat/logic.ts): estado de paquetes y prestaciones,
 * elegibilidad de prematuros/bajo peso, cobertura, notificaciones y exportacion CSV segura.
 * Se ejecutan con `bun test` (API compatible con Jest: describe / test / expect).
 */
import { describe, expect, test } from "bun:test";

import { addDays, todayISO } from "@/lib/sisnat/dates";
import {
  agrupar,
  directorio,
  elegibleIag09,
  estadoPaquete,
  estadoPrestacion,
  fichaNino,
  nextId,
  notificaciones,
  paqueteActual,
  prestacionAplica,
  resumenPaquetes,
  toCsv,
  type Db,
  type FilaDirectorio,
} from "@/lib/sisnat/logic";
import type { Modulo, Nino, Prestacion, Registro } from "@/lib/sisnat/types";

const HOY = todayISO();

function nino(over: Partial<Nino> = {}): Nino {
  return {
    id: 1,
    codPadron: "P-001",
    dni: "78945612",
    nombre: "Ana Quispe",
    sexo: "F",
    fechaNacimiento: addDays(HOY, -40),
    microRed: "Huamanga",
    establecimiento: "PS Prueba",
    nombreMadre: "Rosa",
    celular: "999999999",
    condicionRn: null,
    activo: true,
    ...over,
  };
}

const NEONATO: Modulo = { codigo: "IAG_08", nombre: "Neonatos", edadMinDias: 0, edadMaxDias: 28, descripcion: "", activo: true };
const MENOR_1: Modulo = { codigo: "IAG_10", nombre: "Menores de 1 año", edadMinDias: 0, edadMaxDias: 365, descripcion: "", activo: true };
const PREMATURO: Modulo = { codigo: "IAG_09", nombre: "Prematuros", edadMinDias: 0, edadMaxDias: 730, descripcion: "", activo: true };

function prestacion(over: Partial<Prestacion> = {}): Prestacion {
  return {
    id: 10, moduloCodigo: "IAG_10", codigo: "CRED1", nombre: "Control 1", grupo: "CRED",
    grupoOrden: 1, orden: 1, edadMinDias: 0, edadMaxDias: 30, ...over,
  };
}

function registro(ninoId: number, prestacionId: number): Registro {
  return {
    id: 1, ninoId, prestacionId, fechaAtencion: HOY, establecimiento: "PS Prueba", observaciones: "",
  } as Registro;
}

const TODO: { microRed: null; ninoIds: null } = { microRed: null, ninoIds: null };

describe("elegibilidad IAG_09 (prematuros o bajo peso)", () => {
  test.each([
    [null, false],
    ["", false],
    ["NORMAL", false],
    ["PREMATURO", true],
    ["bajo peso", true],
    ["PREMATURO/BAJO PESO", true],
  ])("condicionRn=%p -> %p", (condicion, esperado) => {
    expect(elegibleIag09(nino({ condicionRn: condicion }))).toBe(esperado);
  });
});

describe("estado del paquete segun la edad", () => {
  test("FUTURO si aun no alcanza la edad minima", () => {
    expect(estadoPaquete(nino(), { ...MENOR_1, edadMinDias: 365 }, 40)).toBe("FUTURO");
  });
  test("ACTIVO dentro del rango", () => {
    expect(estadoPaquete(nino(), MENOR_1, 40)).toBe("ACTIVO");
  });
  test("HISTORIAL cuando ya paso la edad maxima", () => {
    expect(estadoPaquete(nino(), NEONATO, 40)).toBe("HISTORIAL");
  });
  test("IAG_09 es FUTURO para un nino sin riesgo", () => {
    expect(estadoPaquete(nino(), PREMATURO, 40)).toBe("FUTURO");
    expect(estadoPaquete(nino({ condicionRn: "PREMATURO" }), PREMATURO, 40)).toBe("ACTIVO");
  });
});

describe("estado de una prestacion", () => {
  const p = prestacion({ edadMaxDias: 30 });
  test("CUMPLIDO si hay registro, aunque este vencida", () => {
    expect(estadoPrestacion(90, registro(1, 10), p)).toBe("CUMPLIDO");
  });
  test("PENDIENTE dentro del plazo", () => {
    expect(estadoPrestacion(30, undefined, p)).toBe("PENDIENTE");
  });
  test("VENCIDO pasado el plazo sin registro", () => {
    expect(estadoPrestacion(31, undefined, p)).toBe("VENCIDO");
  });
  test("solo aplica cuando el nino alcanzo la edad minima", () => {
    const p60 = prestacion({ edadMinDias: 60 });
    expect(prestacionAplica(nino(), MENOR_1, p60, 59)).toBe(false);
    expect(prestacionAplica(nino(), MENOR_1, p60, 60)).toBe(true);
  });
});

describe("consultas sobre la base en memoria", () => {
  const p1 = prestacion({ id: 10, edadMinDias: 0, edadMaxDias: 30 });   // vencida a los 40 dias
  const p2 = prestacion({ id: 11, codigo: "CRED2", edadMinDias: 30, edadMaxDias: 60 }); // pendiente
  const p3 = prestacion({ id: 12, codigo: "CRED3", edadMinDias: 90, edadMaxDias: 120 }); // aun no toca

  function db(registros: Registro[] = []): Db {
    return {
      ninos: [nino(), nino({ id: 2, nombre: "Beto Inactivo", activo: false })],
      registros,
      modulos: [MENOR_1, { ...NEONATO, activo: false }],
      prestaciones: [p1, p2, p3],
      padres: [],
    };
  }

  test("la ficha solo incluye prestaciones que ya le tocan", () => {
    const ficha = fichaNino(db(), nino());
    expect(ficha.map((i) => [i.prestacion.id, i.estado])).toEqual([
      [10, "VENCIDO"],
      [11, "PENDIENTE"],
    ]);
  });

  test("el resumen excluye ninos inactivos y paquetes desactivados", () => {
    const resumen = resumenPaquetes(db([registro(1, 10)]), TODO);
    expect(resumen.totalNinos).toBe(1);
    expect(resumen.modulos.map((m) => m.codigo)).toEqual(["IAG_10"]);
    expect(resumen.modulos[0]).toMatchObject({ total: 2, cumplidas: 1, porcentaje: 50 });
  });

  test("notificaciones = prestaciones vencidas de los hijos", () => {
    const avisos = notificaciones(db(), [1, 2]);
    expect(avisos.map((a) => a.prestacion.id)).toEqual([10]);
    expect(notificaciones(db([registro(1, 10)]), [1])).toEqual([]);
  });

  test("directorio calcula porcentaje y retrasadas por nino", () => {
    const [fila] = directorio(db([registro(1, 11)]), TODO, {
      busqueda: "",
      filtros: { microRed: "", establecimiento: "" } as never,
    });
    expect(fila).toMatchObject({ total: 2, cumplidas: 1, retrasadas: 1, porcentaje: 50 });
  });

  test("la busqueda filtra por nombre, DNI o padron", () => {
    const opts = (busqueda: string) => ({ busqueda, filtros: { microRed: "", establecimiento: "" } as never });
    expect(directorio(db(), TODO, opts("quispe"))).toHaveLength(1);
    expect(directorio(db(), TODO, opts("78945612"))).toHaveLength(1);
    expect(directorio(db(), TODO, opts("zzz"))).toHaveLength(0);
  });

  test("el paquete actual es el vigente con el rango mas corto", () => {
    const base = db();
    base.modulos = [MENOR_1, NEONATO];
    expect(paqueteActual(base, nino({ fechaNacimiento: addDays(HOY, -10) }))?.codigo).toBe("IAG_08");
  });
});

describe("agrupar (semaforo de 80%)", () => {
  test("cuenta ninos al dia por grupo y ordena por total", () => {
    const fila = (microRed: string, porcentaje: number) =>
      ({ nino: nino({ microRed }), porcentaje }) as unknown as FilaDirectorio;
    const grupos = agrupar(
      [fila("A", 80), fila("A", 79), fila("B", 100), fila("", 0), fila("A", 100)],
      (r) => r.nino.microRed,
    );
    expect(grupos[0]).toEqual({ label: "A", total: 3, cumplidos: 2, porcentaje: 67 });
    expect(grupos.find((g) => g.label === "Sin asignar")?.total).toBe(1);
  });
});

describe("toCsv (proteccion contra CSV injection)", () => {
  test("escapa comillas y neutraliza formulas", () => {
    const csv = toCsv(["nombre", "edad"], [["=HYPERLINK(\"x\")", 3], ['Ana "La" Quispe', -1]]);
    expect(csv.split("\n")).toEqual([
      '"nombre","edad"',
      '"\'=HYPERLINK(""x"")","3"',
      '"Ana ""La"" Quispe","-1"',
    ]);
  });
  test.each(["+1", "-2", "@cmd", "\tx"])("antepone apostrofo a %p", (v) => {
    expect(toCsv(["c"], [[v]]).split("\n")[1].startsWith("\"'")).toBe(true);
  });
  test("null se exporta vacio", () => {
    expect(toCsv(["c"], [[null]]).split("\n")[1]).toBe('""');
  });
});

test("nextId devuelve el siguiente id libre", () => {
  expect(nextId([])).toBe(1);
  expect(nextId([{ id: 3 }, { id: 7 }])).toBe(8);
});
