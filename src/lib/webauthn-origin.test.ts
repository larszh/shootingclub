import { describe, expect, it } from "vitest";
import { relyingParty } from "./webauthn-origin";

describe("relyingParty", () => {
  it("mit und ohne www dieselbe Domain", () => {
    const want = { rpID: "standchef.ch", origins: ["https://standchef.ch", "https://www.standchef.ch"] };
    expect(relyingParty("https://standchef.ch")).toEqual(want);
    expect(relyingParty("https://www.standchef.ch/")).toEqual(want);
  });
  it("lokal mit Port", () => {
    expect(relyingParty("http://localhost:3000")).toEqual({ rpID: "localhost", origins: ["http://localhost:3000"] });
  });
});
