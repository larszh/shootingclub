import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getT } from "@/lib/i18n/core";
import { storageError, storageErrorText } from "./errors";
import { assertTenantKey } from "./keys";
import { parseStorageUrl } from "./net";
import { normalisePrefix } from "./s3";
import { StorageError } from "./types";
import { WebdavStorageAdapter } from "./webdav";

function caught(fn: () => unknown): StorageError {
  try {
    fn();
  } catch (e) {
    return e as StorageError;
  }
  throw new Error("kein Fehler");
}

describe("Fehler der Speicher-Adapter", () => {
  it("behalten den deutschen Text und lassen sich übersetzen", () => {
    const e = caught(() => parseStorageUrl("http://cloud.example.ch", "webdav"));
    expect(e).toBeInstanceOf(StorageError);
    expect(e.code).toBe("INVALID");
    expect(e.message).toBe("WebDAV-Adresse: Nur verschlüsselte Verbindungen (https://) sind erlaubt.");
    expect(storageErrorText(getT("de"), e)).toBe(e.message);
    expect(storageErrorText(getT("en"), e)).toBe("WebDAV address: only encrypted connections (https://) are allowed.");
    expect(storageErrorText(getT("fr"), e)).toMatch(/^Adresse WebDAV\s: seules/);
  });

  it("Pfade, Präfix und unvollständige Zugangsdaten", () => {
    expect(caught(() => assertTenantKey("t1", "tenant-files/t2/x")).message).toBe("Ungültiger Speicherpfad");
    expect(caught(() => normalisePrefix("a b")).message).toBe("Präfix: nur Buchstaben, Ziffern, Punkt, Bindestrich und / verwenden.");
    const e = caught(() => new WebdavStorageAdapter("t1", { url: "", username: "", password: "" }));
    expect(e.code).toBe("NOT_CONFIGURED");
    expect(storageErrorText(getT("it"), e)).toContain("WebDAV sono incompleti");
  });

  it("setzt feste und übersetzte Platzhalter ein; ohne Schlüssel gilt der gespeicherte Text", () => {
    const e = storageError("dav.status", "UNKNOWN", { status: 500 }, { what: "dav.what.upload" });
    expect(e.message).toBe("Hochladen: Der WebDAV-Server antwortet mit Status 500.");
    expect(storageErrorText(getT("en"), e)).toBe("Uploading: the WebDAV server responds with status 500.");
    expect(storageErrorText(getT("en"), new StorageError("roh"))).toBe("roh");
  });
});
