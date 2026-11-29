/**
 * El `mfa_token` del login es de un solo uso y dura 5 minutos. Si el backend lo rechaza (401
 * "La verificacion ya se uso o vencio…" / "La verificacion vencio…"), el código ya no sirve:
 * hay que volver al paso de usuario y contraseña. Un código incorrecto también es 401, pero
 * con otro mensaje, y ahí el usuario sigue en el paso del código.
 */
export function isMfaTokenRejected(status: number, msg: string | null | undefined) {
  return status === 401 && /ya se us[oó]|venci[oó]/i.test(msg ?? "");
}
