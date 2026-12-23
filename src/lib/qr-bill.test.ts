import { describe, expect, it } from "vitest";
import { qrText, renderQrBillSvg } from "./qr-bill";

const creditor = { name: "Société de tir L’Arquebuse Genève", street: "Rue de l’Église 12b", zip: "1204", city: "Genève", iban: "CH93 0076 2011 6238 5295 7" };
const words = (svg: string) => [...svg.matchAll(/<(?:text|tspan)[^>]*>([^<]*)</g)].map((m) => m[1]).join(" ").replace(/&apos;|&#0?39;/g, "'");

describe("qrText", () => {
  it("ersetzt nur, was der Zahlteil nicht darstellen kann", () => {
    expect(qrText("Zoë D’Angelo – Müller")).toBe("Zoë D'Angelo - Müller");
    expect(qrText("Kovačić Œuvre 5 €")).toBe("Kovacic OEuvre 5 EUR");
    expect(qrText("Schützengesellschaft «Tell» Übeschi")).toBe("Schützengesellschaft «Tell» Übeschi");
  });
});

describe("renderQrBillSvg", () => {
  it("verliert keine Wörter bei Apostroph, Strich und Sonderzeichen", async () => {
    const svg = await renderQrBillSvg({ amountCents: 2500, currency: "CHF", creditor, debtor: { name: "Loïc D’Angelo Müller", street: "Chemin de l’Étang 3", zip: "1205", city: "Genève" }, message: "Facture MB-1 – Kovačić Müller", locale: "fr" });
    const text = words(svg!);
    for (const w of ["L'Arquebuse", "Genève", "l'Église", "12b", "D'Angelo", "Müller", "l'Étang", "Kovacic"]) expect(text).toContain(w);
    expect(text).not.toContain("NaN");
  });
});
