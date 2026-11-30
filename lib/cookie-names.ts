/**
 * Nombres de las cookies del navegador. En producción llevan el prefijo `__Host-` (ASVS V3.3):
 * el navegador solo las acepta con Secure, Path=/ y sin Domain, así ningún subdominio puede
 * sobrescribirlas. En desarrollo (http://localhost) van sin prefijo. Hacia el backend se
 * siguen enviando como `access_token` / `device_token`.
 */
const prefix = process.env.NODE_ENV === "production" ? "__Host-" : "";

export const SESSION_COOKIE = `${prefix}access_token`;
export const DEVICE_COOKIE = `${prefix}device_token`;
export const ROLE_COOKIE = `${prefix}session_role`;

/** Atributos con los que se crean las cookies de sesión (y con los que hay que borrarlas). */
export const SESSION_COOKIE_BASE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

type CookieWriter = { set: (name: string, value: string, options: Record<string, unknown>) => unknown };

/**
 * Borra las cookies de sesión y de rol. Se sobrescriben vacías y vencidas con los MISMOS atributos
 * con que se crearon: el navegador rechaza cualquier Set-Cookie de una cookie `__Host-` sin
 * `Secure` y `Path=/`, así que un `cookies().delete(nombre)` sin atributos no la borra en producción
 * (la sesión quedaba en el navegador, ya revocada en el backend, y /login <-> /dashboard entraban en bucle).
 */
export function clearSessionCookies(store: CookieWriter) {
  for (const name of [SESSION_COOKIE, ROLE_COOKIE]) {
    store.set(name, "", { ...SESSION_COOKIE_BASE, maxAge: 0, expires: new Date(0) });
  }
}

/**
 * Al salir, el navegador borra la caché y el almacenamiento del sitio (ASVS V14): quien use
 * después el mismo equipo no ve datos de pacientes en caché. No se incluye "cookies" para
 * conservar device_token, que identifica al navegador de confianza.
 */
export const CLEAR_SITE_DATA = { "Clear-Site-Data": '"cache", "storage"' };
