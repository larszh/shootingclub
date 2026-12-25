import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));

import { refundThrottle, throttle } from "./auth";

describe("Bremse pro Adresse", () => {
  it("gültige Versuche zählen nicht: 50 Leute treten über dasselbe WLAN bei", () => {
    for (let i = 0; i < 50; i++) {
      expect(throttle("t:ok", 10, 60_000)).toBeNull();
      refundThrottle("t:ok");
    }
  });

  it("Fehlversuche bleiben gezählt, auch mit gültigen dazwischen", () => {
    for (let i = 0; i < 10; i++) {
      expect(throttle("t:bad", 10, 60_000)).toBeNull();
      if (i < 9) {
        throttle("t:bad", 10, 60_000);
        refundThrottle("t:bad");
      }
    }
    expect(throttle("t:bad", 10, 60_000)).toMatch(/Zu viele Versuche/);
  });

  it("Zurücknehmen ohne Zähler ist harmlos", () => {
    refundThrottle("t:none");
    expect(throttle("t:none", 1, 60_000)).toBeNull();
    expect(throttle("t:none", 1, 60_000)).not.toBeNull();
  });
});
