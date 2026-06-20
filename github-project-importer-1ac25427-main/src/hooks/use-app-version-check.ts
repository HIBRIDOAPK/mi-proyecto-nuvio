import { useEffect, useRef } from "react";
import { toast } from "sonner";

/**
 * Detecta nuevas versiones de la app comparando el ETag/Last-Modified de
 * index.html. Avisa al usuario con un toast persistente y refresca al
 * recuperar el foco si el usuario aceptó.
 */
const CHECK_INTERVAL_MS = 60_000; // 1 min en background
const STORAGE_KEY = "__nuvio_app_version";

export function useAppVersionCheck() {
  const notified = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;

    const fetchVersion = async (): Promise<string | null> => {
      try {
        const res = await fetch(window.location.origin + "/?_v=" + Date.now(), {
          method: "HEAD",
          cache: "no-store",
        });
        return (
          res.headers.get("etag") ||
          res.headers.get("last-modified") ||
          res.headers.get("x-version") ||
          null
        );
      } catch {
        return null;
      }
    };

    const check = async () => {
      if (cancelled || notified.current) return;
      const current = await fetchVersion();
      if (!current) return;
      const stored = sessionStorage.getItem(STORAGE_KEY);
      if (!stored) {
        sessionStorage.setItem(STORAGE_KEY, current);
        return;
      }
      if (stored !== current && !notified.current) {
        notified.current = true;
        toast.info("Nueva versión disponible", {
          description: "Actualiza para ver las últimas mejoras.",
          duration: Infinity,
          action: {
            label: "Actualizar",
            onClick: () => {
              sessionStorage.setItem(STORAGE_KEY, current);
              window.location.reload();
            },
          },
        });
      }
    };

    // Primera lectura silenciosa
    check();
    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    const onFocus = () => check();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);
}
