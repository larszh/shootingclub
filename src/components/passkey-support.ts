"use client";

import { useSyncExternalStore } from "react";
import { browserSupportsWebAuthn } from "@simplewebauthn/browser";

const none = () => () => {};

/** null beim Rendern auf dem Server, danach ob der Browser Passkeys kann. */
export function usePasskeySupport(): boolean | null {
  return useSyncExternalStore(none, () => browserSupportsWebAuthn(), () => null as boolean | null);
}

/** Abgebrochen, abgelaufen oder nichts eingerichtet: Der Browser unterscheidet das absichtlich nicht. */
export const isPasskeyAbort = (e: unknown) => e instanceof Error && (e.name === "NotAllowedError" || e.name === "AbortError");
export const isPasskeyDuplicate = (e: unknown) => e instanceof Error && e.name === "InvalidStateError";
