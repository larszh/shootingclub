import "server-only";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rm, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { assertTenantKey, buildTestKey, tenantKeyPrefix } from "./keys";
import { storageError } from "./errors";
import { StorageError, type GetResult, type PutOptions, type StorageAdapter } from "./types";

function uploadRoot() {
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.UPLOAD_DIR ?? "./storage/uploads");
}

/**
 * Dateien auf dem eigenen Server unter UPLOAD_DIR/tenant-files/<tenantId>/…
 * Jeder Schlüssel wird gegen das Vereinsverzeichnis geprüft (kein Path Traversal).
 */
export class LocalStorageAdapter implements StorageAdapter {
  readonly provider = "LOCAL" as const;

  constructor(private readonly tenantId: string) {}

  private resolve(key: string) {
    assertTenantKey(this.tenantId, key);
    const root = uploadRoot();
    const tenantDir = path.resolve(root, tenantKeyPrefix(this.tenantId));
    const full = path.resolve(root, key);
    if (!full.startsWith(tenantDir + path.sep)) throw storageError("badPath", "INVALID");
    return full;
  }

  async put(key: string, body: Buffer | ReadableStream<Uint8Array>, opts: PutOptions) {
    void opts;
    const full = this.resolve(key);
    try {
      await mkdir(path.dirname(full), { recursive: true });
      if (Buffer.isBuffer(body)) {
        await writeFile(full, body, { flag: "wx" });
      } else {
        await pipeline(Readable.fromWeb(body as import("node:stream/web").ReadableStream<Uint8Array>), createWriteStream(full, { flags: "wx" }));
      }
    } catch (e) {
      await rm(full, { force: true }).catch(() => undefined);
      throw codeError("localSave", e);
    }
  }

  async get(key: string): Promise<GetResult> {
    const full = this.resolve(key);
    let size: number;
    try {
      const s = await stat(full);
      if (!s.isFile()) throw new Error("not a file");
      size = s.size;
    } catch {
      throw storageError("localNotFound", "NOT_FOUND");
    }
    const nodeStream = createReadStream(full);
    const stream = Readable.toWeb(nodeStream) as unknown as ReadableStream<Uint8Array>;
    return { stream, size, contentType: null };
  }

  async delete(key: string) {
    const full = this.resolve(key);
    try {
      await unlink(full);
    } catch (e) {
      if (errCode(e) !== "ENOENT") throw storageError("localDelete", "UNKNOWN");
    }
  }

  async test() {
    const key = buildTestKey(this.tenantId);
    const payload = Buffer.from(`Standchef Verbindungstest ${new Date().toISOString()}`);
    const full = this.resolve(key);
    try {
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, payload);
      const back = await readFile(full);
      if (!back.equals(payload)) throw storageError("localTestRead", "UNKNOWN");
      await unlink(full);
    } catch (e) {
      await rm(full, { force: true }).catch(() => undefined);
      if (e instanceof StorageError) throw e;
      throw codeError("localNotWritable", e);
    }
  }
}

function errCode(e: unknown): string | null {
  return typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : null;
}

/** Fehler mit Systemcode in Klammern (z.B. «EACCES»), ohne Code mit dem Wort «Fehler». */
function codeError(key: string, e: unknown) {
  const code = errCode(e);
  return code === null ? storageError(key, "UNKNOWN", undefined, { code: "noCode" }) : storageError(key, "UNKNOWN", { code });
}
