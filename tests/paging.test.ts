import { describe, expect, test } from "bun:test";
import { childrenPageQuery, pageCount } from "../lib/dashboard/paging";

describe("paginado en el servidor", () => {
  test("siempre hay al menos una página", () => {
    expect(pageCount(0, 10)).toBe(1);
    expect(pageCount(10, 10)).toBe(1);
    expect(pageCount(11, 10)).toBe(2);
  });

  test("no envía filtros vacíos", () => {
    expect(childrenPageQuery(0, 10, "   ", "")).toBe("?page=0&size=10");
  });

  test("codifica la búsqueda y la recorta a 60 caracteres", () => {
    const query = new URLSearchParams(childrenPageQuery(2, 25, " a&page=9 ", "abc"));
    expect(query.get("q")).toBe("a&page=9");
    expect(query.get("page")).toBe("2");
    expect(query.get("facility_id")).toBe("abc");
    expect(new URLSearchParams(childrenPageQuery(0, 10, "x".repeat(80))).get("q")).toHaveLength(60);
  });
});
