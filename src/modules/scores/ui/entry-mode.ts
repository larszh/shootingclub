"use client";

import { useSyncExternalStore } from "react";

/** Eingabe auf dem Tastenfeld oder auf der Scheibe; Wahl pro Gerät gemerkt. */
export type EntryMode = "keypad" | "target";

const KEY = "standchef.scoreEntryMode";
const listeners = new Set<() => void>();
let current: EntryMode | null = null;

function read(): EntryMode {
  if (current === null) {
    try {
      current = localStorage.getItem(KEY) === "target" ? "target" : "keypad";
    } catch {
      current = "keypad";
    }
  }
  return current;
}

export function setEntryMode(mode: EntryMode) {
  current = mode;
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    // Speicher gesperrt: Wahl gilt nur für diese Sitzung
  }
  for (const l of listeners) l();
}

export function useEntryMode(): EntryMode {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    read,
    () => "keypad",
  );
}
