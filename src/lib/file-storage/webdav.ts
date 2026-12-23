import "server-only";
import http from "node:http";
import https from "node:https";
import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { assertTenantKey, buildTestKey } from "./keys";
import { assertPublicHost, isPrivateAddressError, parseStorageUrl, privateHostError, storageHttpAgent, storageHttpsAgent } from "./net";
import { storageError } from "./errors";
import { type StorageError, type GetResult, type PutOptions, type StorageAdapter, type WebdavCredentials } from "./types";

const TIMEOUT_MS = 60_000;
/** Bereits angelegte Ordner pro Basis-URL (lange laufender Node-Prozess). */
const knownCollections = new Set<string>();

function statusError(status: number, action: "mkdir" | "upload" | "download" | "delete" | "check"): StorageError {
  const what = { what: `dav.what.${action}` };
  if (status === 401) return storageError("dav.auth", "AUTH");
  if (status === 403) return storageError("dav.forbidden", "AUTH");
  if (status === 404) return storageError("dav.notFound", "NOT_FOUND", undefined, what);
  if (status === 405) return storageError("dav.notFolder", "INVALID");
  if (status === 507) return storageError("dav.full", "UNKNOWN");
  if (status >= 300 && status < 400) return storageError("dav.redirect", "INVALID");
  return storageError("dav.status", "UNKNOWN", { status }, what);
}

type RequestBody = string | Uint8Array | ReadableStream<Uint8Array>;

/**
 * HTTP-Anfrage über die Speicher-Agents (DNS-Prüfung beim Verbindungsaufbau, keine Weiterleitungen).
 * Die Zeitbegrenzung gilt bis zu den Antwort-Headern und für Stillstand der Verbindung,
 * nicht für die gesamte Übertragung grosser Dateien.
 */
function storageRequest(url: string, method: string, headers: Record<string, string>, body: RequestBody | undefined): Promise<Response> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const isHttps = u.protocol === "https:";
    const hdrs: Record<string, string> = { ...headers };
    if (typeof body === "string" || body instanceof Uint8Array) hdrs["Content-Length"] = String(Buffer.byteLength(body));
    const req = (isHttps ? https : http).request(u, { method, headers: hdrs, agent: isHttps ? storageHttpsAgent : storageHttpAgent });
    let settled = false;
    const fail = (e: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(e);
    };
    const timer = setTimeout(() => {
      const e = new Error("timeout");
      e.name = "TimeoutError";
      req.destroy(e);
    }, TIMEOUT_MS);
    req.setTimeout(TIMEOUT_MS, () => {
      const e = new Error("timeout");
      e.name = "TimeoutError";
      req.destroy(e);
    });
    req.on("error", fail);
    req.on("response", (res) => {
      clearTimeout(timer);
      if (settled) return void res.destroy();
      settled = true;
      const status = res.statusCode ?? 500;
      const resHeaders = new Headers();
      for (const [k, v] of Object.entries(res.headers)) {
        if (v === undefined) continue;
        if (Array.isArray(v)) v.forEach((x) => resHeaders.append(k, x));
        else resHeaders.set(k, v);
      }
      const noBody = status === 204 || status === 205 || status === 304 || method === "HEAD";
      if (noBody) res.resume();
      resolve(new Response(noBody ? null : (Readable.toWeb(res) as unknown as ReadableStream<Uint8Array>), { status: status < 200 || status > 599 ? 500 : status, headers: resHeaders }));
    });
    if (body === undefined) req.end();
    else if (typeof body === "string" || body instanceof Uint8Array) req.end(body);
    else {
      const src = Readable.fromWeb(body as unknown as NodeWebReadableStream<Uint8Array>);
      src.on("error", (e) => req.destroy(e));
      src.pipe(req);
    }
  });
}

/** Nextcloud / ownCloud / andere WebDAV-Server (PUT, GET, DELETE, MKCOL, PROPFIND). */
export class WebdavStorageAdapter implements StorageAdapter {
  readonly provider = "WEBDAV" as const;
  private readonly base: URL;
  private readonly auth: string;

  constructor(
    private readonly tenantId: string,
    creds: WebdavCredentials,
  ) {
    if (!creds.url || !creds.username || !creds.password) {
      throw storageError("dav.incomplete", "NOT_CONFIGURED");
    }
    const u = parseStorageUrl(creds.url, "webdav");
    u.search = "";
    u.hash = "";
    if (!u.pathname.endsWith("/")) u.pathname += "/";
    this.base = u;
    this.auth = "Basic " + Buffer.from(`${creds.username}:${creds.password}`, "utf8").toString("base64");
  }

  private urlFor(path: string) {
    const encoded = path.split("/").map(encodeURIComponent).join("/");
    return new URL(encoded, this.base).toString();
  }

  private async request(method: string, url: string, init: { body?: RequestBody; headers?: Record<string, string> } = {}) {
    await assertPublicHost(this.base, "webdav");
    try {
      return await storageRequest(url, method, { Authorization: this.auth, ...init.headers }, init.body);
    } catch (e) {
      if (isPrivateAddressError(e)) throw privateHostError("webdav");
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) throw storageError("dav.timeout", "NETWORK");
      throw storageError("dav.unreachable", "NETWORK");
    }
  }

  /** Legt alle übergeordneten Ordner eines Schlüssels an (MKCOL, 405 = existiert schon). */
  private async ensureParents(key: string) {
    const parts = key.split("/").slice(0, -1);
    let acc = "";
    for (const p of parts) {
      acc += p + "/";
      const url = this.urlFor(acc);
      if (knownCollections.has(url)) continue;
      const res = await this.request("MKCOL", url);
      await res.body?.cancel();
      if (res.status === 201 || res.status === 405 || res.status === 301) {
        knownCollections.add(url);
        continue;
      }
      throw statusError(res.status, "mkdir");
    }
    if (knownCollections.size > 5000) knownCollections.clear();
  }

  async put(key: string, body: Buffer | ReadableStream<Uint8Array>, opts: PutOptions) {
    assertTenantKey(this.tenantId, key);
    await this.ensureParents(key);
    const res = await this.request("PUT", this.urlFor(key), {
      body,
      headers: { "Content-Type": opts.contentType || "application/octet-stream", "OC-Total-Length": String(opts.size) },
    });
    await res.body?.cancel();
    if (res.status !== 201 && res.status !== 204 && res.status !== 200) throw statusError(res.status, "upload");
  }

  async get(key: string): Promise<GetResult> {
    assertTenantKey(this.tenantId, key);
    const res = await this.request("GET", this.urlFor(key));
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      if (res.status === 404) throw storageError("dav.fileNotFound", "NOT_FOUND");
      throw statusError(res.status, "download");
    }
    const len = Number(res.headers.get("content-length"));
    return { stream: res.body, size: Number.isFinite(len) && len >= 0 && res.headers.has("content-length") ? len : null, contentType: res.headers.get("content-type") };
  }

  async delete(key: string) {
    assertTenantKey(this.tenantId, key);
    const res = await this.request("DELETE", this.urlFor(key));
    await res.body?.cancel();
    if (!res.ok && res.status !== 404) throw statusError(res.status, "delete");
  }

  async test() {
    const probe = await this.request("PROPFIND", this.base.toString(), { headers: { Depth: "0", "Content-Type": "application/xml" }, body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>' });
    await probe.body?.cancel();
    if (probe.status !== 207 && probe.status !== 200) throw statusError(probe.status, "check");

    const key = buildTestKey(this.tenantId);
    const payload = Buffer.from(`Standchef Verbindungstest ${new Date().toISOString()}`);
    await this.put(key, payload, { contentType: "text/plain", size: payload.length });
    try {
      const got = await this.get(key);
      const back = Buffer.from(await new Response(got.stream).arrayBuffer());
      if (!back.equals(payload)) throw storageError("testBack", "UNKNOWN");
    } catch (e) {
      await this.delete(key).catch(() => undefined);
      throw e;
    }
    await this.delete(key);
  }
}
