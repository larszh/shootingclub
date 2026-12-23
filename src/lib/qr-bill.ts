import "server-only";
import { compactCode, isQrIban, isValidQrReference } from "@/lib/qr-reference";
import { toWinAnsiLine } from "@/lib/pdf/sanitize";

export type QrCreditor = { name: string; street: string; zip: string; city: string; iban: string };
export type QrDebtor = { name: string; street?: string | null; zip?: string | null; city?: string | null };

type QrInput = {
  amountCents: number;
  currency: string;
  creditor: QrCreditor;
  debtor?: QrDebtor | null;
  /** Zusätzliche Mitteilung (Zahlungszweck). Bei QR-IBAN optional, sonst der einzige Verweis. */
  message?: string | null;
  /** QR-Referenz (27 Ziffern). Wird nur zusammen mit einer QR-IBAN verwendet. */
  reference?: string | null;
  /** Sprache des Zahlteils (de | fr | it | en, auch "fr-CH"). Standard: Deutsch. */
  locale?: string | null;
};

/** Sprache für swissqrbill (Zahlteil-Beschriftungen «Zahlteil», «Section paiement», «Sezione pagamento», «Payment part»). */
export function qrBillLanguage(locale: string | null | undefined): "DE" | "FR" | "IT" | "EN" {
  const l = (locale ?? "").trim().toLowerCase().slice(0, 2);
  return l === "fr" ? "FR" : l === "it" ? "IT" : l === "en" ? "EN" : "DE";
}

/**
 * Text für den Zahlteil. swissqrbill kennt nur die Breite von Latin-1-Zeichen; bei ’, – oder ć bricht es
 * die Zeile falsch um und verschluckt die folgenden Wörter («D’Angelo Müller» → «D’Angelo»).
 */
export function qrText(s: string): string {
  return toWinAnsiLine(s)
    .replace(/[‘’‚‹›]/g, "'").replace(/[“”„]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...").replace(/•/g, "·").replace(/€/g, "EUR")
    .replace(/Œ/g, "OE").replace(/œ/g, "oe").replace(/™/g, "TM")
    .normalize("NFC")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, (ch) => ch.normalize("NFD").replace(/[^\x20-\x7e]/g, "") || "?");
}

function splitStreet(street: string) {
  const m = street.match(/^(.*?)[\s,]+(\d+[a-zA-Z]?)$/);
  return { address: m ? m[1]! : street, buildingNumber: m ? m[2] : undefined };
}

/**
 * Schweizer QR-Rechnung (Zahlteil + Empfangsschein) als SVG. Gibt null zurück, wenn Angaben fehlen.
 *
 * - QR-IBAN: verlangt eine gültige QR-Referenz (sonst null), Mitteilung optional.
 * - Normale IBAN: ohne Referenz, nur mit Mitteilung (bisheriges Verhalten).
 */
export async function renderQrBillSvg(input: QrInput): Promise<string | null> {
  const c0 = input.creditor;
  const creditor = { name: qrText(c0.name), street: qrText(c0.street), zip: qrText(c0.zip), city: qrText(c0.city), iban: c0.iban };
  const debtor = input.debtor ? { name: qrText(input.debtor.name), street: qrText(input.debtor.street ?? ""), zip: qrText(input.debtor.zip ?? ""), city: qrText(input.debtor.city ?? "") } : null;
  if (!creditor.iban || !creditor.name || !creditor.street || !creditor.zip || !creditor.city) return null;
  if (input.currency !== "CHF" && input.currency !== "EUR") return null;
  const qrIban = isQrIban(creditor.iban);
  const reference = input.reference ? compactCode(input.reference) : null;
  if (qrIban && (!reference || !isValidQrReference(reference))) {
    console.error("QR-Rechnung: QR-IBAN ohne gültige QR-Referenz.");
    return null;
  }
  try {
    const { SwissQRBill } = await import("swissqrbill/svg");
    const c = splitStreet(creditor.street);
    const debtorComplete = debtor && debtor.name && debtor.street && debtor.zip && debtor.city;
    const d = debtorComplete ? splitStreet(debtor.street) : null;
    const message = input.message ? qrText(input.message).slice(0, 140).trim() || undefined : undefined;
    const svg = new SwissQRBill(
      {
        currency: input.currency,
        amount: input.amountCents / 100,
        creditor: { name: creditor.name, address: c.address, buildingNumber: c.buildingNumber, zip: creditor.zip, city: creditor.city, country: "CH", account: compactCode(creditor.iban) },
        ...(debtorComplete && d ? { debtor: { name: debtor.name, address: d.address, buildingNumber: d.buildingNumber, zip: debtor.zip, city: debtor.city, country: "CH" } } : {}),
        ...(qrIban && reference ? { reference } : {}),
        ...(message ? { message } : {}),
      },
      { language: qrBillLanguage(input.locale), scissors: true, outlines: true },
    );
    return svg.toString();
  } catch (e) {
    console.error("QR-Rechnung konnte nicht erzeugt werden:", e);
    return null;
  }
}
