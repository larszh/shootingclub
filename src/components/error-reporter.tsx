"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/errors/client";

/** Meldet Skriptfehler ausserhalb der Fehlerseiten (z.B. in Klick-Handlern), nur aus eigenen Dateien. */
export function ErrorReporter() {
  useEffect(() => {
    const own = (file: string | undefined) => !!file && file.startsWith(`${location.origin}/`);
    const onError = (e: ErrorEvent) => {
      if (own(e.filename)) reportClientError(e.error instanceof Error ? e.error : { name: "Error", message: e.message });
    };
    const onReject = (e: PromiseRejectionEvent) => {
      if (e.reason instanceof Error && e.reason.stack?.includes(location.origin)) reportClientError(e.reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
    };
  }, []);
  return null;
}
