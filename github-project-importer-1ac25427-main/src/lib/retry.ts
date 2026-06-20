/**
 * Anti-WiFi-lento: ejecuta una operación con reintentos exponenciales en memoria.
 * Solo reintenta errores de red transitorios (fetch failed, timeout, 5xx).
 * NO reintenta errores de validación, RLS o duplicate-key (idempotencia).
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { retries?: number; baseMs?: number; label?: string } = {},
): Promise<T> {
  const retries = opts.retries ?? 3;
  const baseMs = opts.baseMs ?? 400;
  let lastErr: unknown;
  for (let intento = 0; intento <= retries; intento++) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      const msg = String(err?.message ?? err ?? "").toLowerCase();
      const code = String(err?.code ?? "");
      // Conflictos de unicidad/PK → idempotencia: no reintentar, propagar para manejo upstream
      if (code === "23505" || msg.includes("duplicate key")) throw err;
      // Errores de negocio/permiso → no reintentar
      if (code.startsWith("23") || code === "42501" || code === "PGRST") throw err;

      const transitorio =
        msg.includes("failed to fetch") ||
        msg.includes("networkerror") ||
        msg.includes("network request failed") ||
        msg.includes("timeout") ||
        msg.includes("load failed") ||
        msg.includes("fetch") ||
        err?.name === "AbortError" ||
        err?.status >= 500;

      if (!transitorio || intento === retries) throw err;
      const delay = baseMs * Math.pow(2, intento) + Math.random() * 150;
      console.warn(`[retry] ${opts.label ?? "op"} falló (intento ${intento + 1}/${retries + 1}), reintentando en ${Math.round(delay)}ms`, err);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

/**
 * Genera un UUID v4 (idempotency key) usando crypto si está disponible.
 */
export function newIdempotencyId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
