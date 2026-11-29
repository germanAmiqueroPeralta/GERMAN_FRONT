import { describe, expect, test } from "bun:test";
import { ipFromAddressHeader, resolveClientIp } from "@/lib/api/client-ip";

const headersOf = (map: Record<string, string>) => (name: string) => map[name.toLowerCase()] ?? null;

describe("ipFromAddressHeader", () => {
  test("formatos de CloudFront-Viewer-Address", () => {
    expect(ipFromAddressHeader("198.51.100.10:46532")).toBe("198.51.100.10");
    expect(ipFromAddressHeader("198.51.100.10")).toBe("198.51.100.10");
    expect(ipFromAddressHeader("2001:db8::1:46532")).toBe("2001:db8::1");
    expect(ipFromAddressHeader("[2001:db8::1]:443")).toBe("2001:db8::1");
  });

  test("valores inválidos", () => {
    expect(ipFromAddressHeader("no-es-ip:80")).toBeNull();
    expect(ipFromAddressHeader("999.1.1.1:80")).toBeNull();
    expect(ipFromAddressHeader("")).toBeNull();
    expect(ipFromAddressHeader(null)).toBeNull();
  });
});

describe("resolveClientIp", () => {
  test("sin CLIENT_IP_HEADER usa la última entrada de X-Forwarded-For (comportamiento local de siempre)", () => {
    const get = headersOf({ "x-forwarded-for": "1.1.1.1, 198.51.100.10", "cloudfront-viewer-address": "5.5.5.5:1" });
    expect(resolveClientIp(get, "")).toBe("198.51.100.10");
  });

  test("detrás de CloudFront usa CloudFront-Viewer-Address", () => {
    const get = headersOf({ "x-forwarded-for": "198.51.100.10, 130.176.1.1", "cloudfront-viewer-address": "198.51.100.10:50000" });
    expect(resolveClientIp(get, "cloudfront-viewer-address")).toBe("198.51.100.10");
  });

  test("si el encabezado configurado falta o es inválido cae a X-Forwarded-For", () => {
    expect(resolveClientIp(headersOf({ "x-forwarded-for": "198.51.100.10" }), "cloudfront-viewer-address")).toBe("198.51.100.10");
    expect(resolveClientIp(headersOf({ "cloudfront-viewer-address": "basura", "x-forwarded-for": "198.51.100.10" }), "CloudFront-Viewer-Address")).toBe("198.51.100.10");
  });

  test("sin encabezados devuelve null", () => {
    expect(resolveClientIp(headersOf({}), "")).toBeNull();
  });
});
