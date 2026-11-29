/**
 * IP real del navegador a partir de los encabezados que recibe el servidor de Next.
 *
 * - Si CLIENT_IP_HEADER está configurado (p. ej. "cloudfront-viewer-address") se usa ese encabezado.
 *   Solo es seguro cuando a Next únicamente se llega a través de ese proxy (en AWS: el ALB solo acepta
 *   tráfico de CloudFront, y CloudFront siempre sobrescribe CloudFront-Viewer-Address).
 * - Si no, se toma la última entrada de X-Forwarded-For (la agrega el proxy más cercano), como siempre.
 */

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

function isIpv6(value: string): boolean {
  const halves = value.split("::");
  if (halves.length > 2) return false;
  const groups = halves.flatMap((half) => (half === "" ? [] : half.split(":")));
  let count = 0;
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if (i === groups.length - 1 && g.includes(".")) {
      if (!IPV4.test(g)) return false;
      count += 2;
    } else if (/^[0-9a-fA-F]{1,4}$/.test(g)) {
      count += 1;
    } else {
      return false;
    }
  }
  return halves.length === 2 ? count < 8 : count === 8;
}

function isIp(value: string): boolean {
  return IPV4.test(value) || (value.includes(":") && isIpv6(value));
}

/** Acepta "ip", "ip:puerto", "[ipv6]:puerto" o "ipv6:puerto" (formato de CloudFront-Viewer-Address). */
export function ipFromAddressHeader(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = value.trim();
  if (isIp(v) && !(v.includes(".") && v.includes(":"))) return v;
  if (v.startsWith("[")) {
    const end = v.indexOf("]");
    const inner = end > 0 ? v.slice(1, end) : "";
    return isIp(inner) ? inner : null;
  }
  const cut = v.lastIndexOf(":");
  if (cut <= 0) return null;
  const host = v.slice(0, cut);
  const port = v.slice(cut + 1);
  return /^\d+$/.test(port) && isIp(host) ? host : null;
}

export function resolveClientIp(
  get: (name: string) => string | null,
  clientIpHeader: string | undefined = process.env.CLIENT_IP_HEADER,
): string | null {
  const headerName = clientIpHeader?.trim().toLowerCase();
  if (headerName) {
    const fromHeader = ipFromAddressHeader(get(headerName));
    if (fromHeader) return fromHeader;
  }
  const last = get("x-forwarded-for")?.split(",").pop()?.trim();
  return last ? last : null;
}
