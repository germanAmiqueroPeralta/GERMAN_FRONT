import { headers } from "next/headers";
import { resolveClientIp } from "@/lib/api/client-ip";

/**
 * Datos del navegador que el backend usa para la sesión, el rate limit y la auditoría.
 * Sin esto el backend solo vería la IP del servidor de Next. La IP se resuelve en
 * `resolveClientIp`: con CLIENT_IP_HEADER (p. ej. detrás de CloudFront) se usa ese encabezado;
 * si no, la última entrada de X-Forwarded-For, que agrega el proxy más cercano y el cliente no
 * controla. En producción con nginx el proxy debe reescribir el encabezado
 * (`proxy_set_header X-Forwarded-For $remote_addr;`).
 */
export async function forwardedHeaders(): Promise<Record<string, string>> {
  const h = await headers();
  const ip = resolveClientIp((name) => h.get(name));
  return { "User-Agent": h.get("user-agent") ?? "", ...(ip ? { "X-Forwarded-For": ip } : {}) };
}
