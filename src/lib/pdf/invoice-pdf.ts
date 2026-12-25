import "server-only";
import type { InvoiceDocumentProps } from "@/components/invoice-document";
import { INTL_LOCALE, formatDate, formatMoneyLocale, getT, normalizeLocale } from "@/lib/i18n/core";
import { compactCode, formatIban, formatQrReference } from "@/lib/qr-reference";
import { qrBillLanguage } from "@/lib/qr-bill";
import { toWinAnsi, toWinAnsiLine } from "./sanitize";

/**
 * Rechnung als A4-PDF, inhaltlich gleich wie <InvoiceDocument> (Druckansicht): Absender, Empfänger,
 * Nummer, Daten, Positionen, Total, Hinweis und QR-Zahlteil. Reicht der Platz auf einer Seite nicht,
 * folgen weitere Seiten; der Zahlteil steht immer unten auf der letzten.
 *
 * Schriften: nur die PDF-Standardschriften (siehe sanitize.ts), es wird nichts eingebettet.
 */

const mm = (v: number) => (v * 72) / 25.4;
const PAGE = { width: 595.28, height: 841.89 };
const LEFT = mm(20);
const WIDTH = PAGE.width - 2 * LEFT;
const TOP = mm(18);
/** Kopfzeile ab Seite 2 («Rechnung MB-2026-0042»), der Inhalt beginnt darunter. */
const TOP_NEXT = mm(24);
const BOTTOM = PAGE.height - mm(12);
const QR_HEIGHT = mm(105);
const AMOUNT_WIDTH = mm(34);

const INK = "#171717";
const INK_2 = "#525252";
const INK_3 = "#737373";
const LINE = "#d4d4d4";

type Align = "left" | "right";
type TextStyle = { size?: number; bold?: boolean; mono?: boolean; color?: string; align?: Align };

export type InvoicePdfInput = {
  /** Gleiche Daten wie die Druckansicht. `qrSvg` entscheidet, ob es einen Zahlteil gibt (Regeln in lib/qr-bill.ts). */
  doc: InvoiceDocumentProps;
  /** Mitteilung im QR-Code (Zahlungszweck), gleich wie in der Druckansicht. */
  qrMessage: string;
};

/** «Bahnhofstrasse 12a» → Strasse und Hausnummer (gleich wie in lib/qr-bill.ts). */
function splitStreet(street: string) {
  const m = street.match(/^(.*?)[\s,]+(\d+[a-zA-Z]?)$/);
  return { address: m ? m[1]! : street, buildingNumber: m ? m[2] : undefined };
}

function qrAddress(a: { name: string; street?: string | null; zip?: string | null; city?: string | null }) {
  const s = splitStreet(toWinAnsiLine(a.street));
  return { name: toWinAnsiLine(a.name), address: s.address, ...(s.buildingNumber ? { buildingNumber: s.buildingNumber } : {}), zip: toWinAnsiLine(a.zip), city: toWinAnsiLine(a.city), country: "CH" as const };
}

/**
 * Zahlteil vorbereiten. Ob die Rechnung einen erhält, hat renderQrBillSvg bereits entschieden (Status,
 * vollständige Angaben, QR-IBAN nur mit gültiger Referenz); hier werden nur noch dieselben Daten übergeben.
 */
async function prepareQrBill({ doc: p, qrMessage }: InvoicePdfInput) {
  if (!p.qrSvg || !p.payee.iban) return null;
  try {
    const { SwissQRBill } = await import("swissqrbill/pdf");
    const d = p.debtor;
    const message = toWinAnsiLine(qrMessage).slice(0, 140);
    return new SwissQRBill(
      {
        currency: p.currency as "CHF" | "EUR",
        amount: (p.totalCents - (p.paidCents ?? 0)) / 100,
        creditor: { ...qrAddress(p.payee), account: compactCode(p.payee.iban) },
        ...(d.name && d.street && d.zip && d.city ? { debtor: qrAddress(d) } : {}),
        ...(p.reference ? { reference: compactCode(p.reference) } : {}),
        ...(message ? { message } : {}),
      },
      { language: qrBillLanguage(p.locale), scissors: true, outlines: true },
    );
  } catch (e) {
    // Ohne Zahlteil weiter: die Zahlungsangaben stehen dann als Text auf der Rechnung.
    console.error("PDF-Rechnung: QR-Zahlteil konnte nicht erzeugt werden:", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function renderInvoicePdf(input: InvoicePdfInput): Promise<Buffer> {
  const p = input.doc;
  const locale = normalizeLocale(p.locale);
  const t = getT(locale);
  const title = p.title ?? t("invoice.title");
  const date = (d: Date) => formatDate(d, locale);
  const money = (cents: number) => formatMoneyLocale(cents, locale, p.currency);
  const [{ default: PDFDocument }, qrBill] = await Promise.all([import("pdfkit"), prepareQrBill(input)]);

  // Seitenränder 0: Umbrüche macht dieses Modul selbst, sonst würde pdfkit im Zahlteil eigene Seiten einfügen.
  const doc = new PDFDocument({
    size: "A4", margin: 0, bufferPages: true, lang: INTL_LOCALE[locale],
    info: { Title: toWinAnsiLine(`${title} ${p.number}`), Author: toWinAnsiLine(p.payee.name), Creator: "Standchef", Producer: "Standchef" },
  });
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  // --- Zeichenhilfen ------------------------------------------------------------
  let y = TOP;
  const apply = (s: TextStyle) => {
    const size = s.size ?? 10;
    doc.font(s.mono ? "Courier" : s.bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(s.color ?? INK);
    return { lineGap: size * 0.2 };
  };
  const heightOf = (text: string, width: number, s: TextStyle = {}) => {
    const clean = toWinAnsi(text);
    if (!clean.trim()) return 0;
    const o = apply(s);
    return doc.heightOfString(clean, { width, ...o });
  };
  /** Schreibt Text an eine feste Stelle und gibt die belegte Höhe zurück. */
  const put = (text: string, x: number, top: number, width: number, s: TextStyle = {}) => {
    const clean = toWinAnsi(text);
    if (!clean.trim()) return 0;
    const h = heightOf(text, width, s);
    doc.text(clean, x, top, { width, align: s.align ?? "left", ...apply(s) });
    return h;
  };
  const rule = (top: number, color = LINE, width = 0.75) => {
    doc.moveTo(LEFT, top).lineTo(LEFT + WIDTH, top).lineWidth(width).strokeColor(color).stroke();
  };
  const newPage = () => {
    doc.addPage({ size: "A4", margin: 0 });
    y = TOP_NEXT;
  };
  /** Neue Seite, falls die Höhe nicht mehr passt. Rückgabe true, wenn umgebrochen wurde. */
  const ensure = (height: number) => {
    if (y + height <= BOTTOM) return false;
    newPage();
    return true;
  };
  /** Absatz mit Zeilenumbrüchen; lange Texte dürfen über mehrere Seiten laufen. */
  const paragraph = (text: string, s: TextStyle) => {
    for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
      const h = heightOf(line, WIDTH, s) || (s.size ?? 10) * 1.2;
      ensure(h);
      put(line, LEFT, y, WIDTH, s);
      y += h;
    }
  };

  // --- Kopf: Absender links, Titel und Daten rechts -----------------------------
  const rightX = LEFT + mm(90);
  const rightWidth = WIDTH - mm(90);
  let leftY = TOP;
  leftY += put(p.payee.name, LEFT, leftY, mm(84), { size: 12, bold: true });
  if (p.payee.street) leftY += put(p.payee.street, LEFT, leftY, mm(84));
  if (p.payee.zip || p.payee.city) leftY += put([p.payee.zip, p.payee.city].filter(Boolean).join(" "), LEFT, leftY, mm(84));
  let rightY = TOP - 2;
  rightY += put(title, rightX, rightY, rightWidth, { size: 18, bold: true, align: "right" }) + 2;
  const meta: TextStyle = { size: 9, color: INK_3, align: "right" };
  rightY += put(t("invoice.number", { number: p.number }), rightX, rightY, rightWidth, meta);
  rightY += put(t("invoice.date", { date: date(p.issuedAt) }), rightX, rightY, rightWidth, meta);
  rightY += put(t("invoice.due", { date: date(p.dueAt) }), rightX, rightY, rightWidth, meta);
  if (p.reference) rightY += put(t("invoice.ref", { ref: formatQrReference(p.reference) }), rightX, rightY, rightWidth, { ...meta, size: 8, mono: true });
  y = Math.max(leftY, rightY) + mm(11);

  // --- Empfänger ------------------------------------------------------------------
  const debtorTop = y;
  y += put(p.debtor.name, LEFT, y, mm(110), { bold: true });
  if (p.debtor.street) y += put(p.debtor.street, LEFT, y, mm(110));
  if (p.debtor.zip || p.debtor.city) y += put([p.debtor.zip, p.debtor.city].filter(Boolean).join(" "), LEFT, y, mm(110));
  if (!p.debtor.street && p.debtor.email) y += put(p.debtor.email, LEFT, y, mm(110), { color: INK_2 });
  if (p.debtor.memberNumber) y += 3 + put(t("invoice.memberNumber", { number: p.debtor.memberNumber }), LEFT, y + 3, mm(110), { size: 9, color: INK_3 });
  y = Math.max(y, debtorTop + mm(22));

  if (p.intro) {
    y += mm(5);
    paragraph(p.intro, { color: INK_2 });
  }

  // --- Positionen -------------------------------------------------------------------
  const labelWidth = WIDTH - AMOUNT_WIDTH - mm(4);
  const amountX = LEFT + WIDTH - AMOUNT_WIDTH;
  const tableHead = () => {
    const head: TextStyle = { size: 9, color: INK_3 };
    put(t("invoice.colItem"), LEFT, y, labelWidth, head);
    y += put(t("invoice.colAmount"), amountX, y, AMOUNT_WIDTH, { ...head, align: "right" }) + 4;
    rule(y);
  };
  /** Zeile der Tabelle zusammenhalten; nach einem Seitenumbruch den Tabellenkopf wiederholen. */
  const ensureRow = (height: number) => {
    if (ensure(height)) {
      tableHead();
      y += 8;
    }
  };

  y += mm(8);
  ensure(60);
  tableHead();
  for (const l of p.lines) {
    y += 8;
    const sub: TextStyle = { color: INK_2 };
    ensureRow(heightOf(l.label, labelWidth, { bold: true }) + (l.sublabel ? heightOf(l.sublabel, labelWidth, sub) : 0) + (l.items?.length ? 22 : 8));
    put(money(l.amountCents), amountX, y, AMOUNT_WIDTH, { align: "right" });
    y += put(l.label, LEFT, y, labelWidth, { bold: true });
    if (l.sublabel) y += put(l.sublabel, LEFT, y, labelWidth, sub);
    if (l.items?.length) {
      y += 4;
      const small: TextStyle = { size: 9, color: INK_2 };
      const dateWidth = mm(22);
      const itemAmount = mm(28);
      const itemWidth = labelWidth - dateWidth - itemAmount - mm(2);
      for (const it of l.items) {
        const h = heightOf(it.label, itemWidth, small) || 11;
        ensureRow(h + 2);
        put(date(it.date), LEFT, y, dateWidth, small);
        put(it.label, LEFT + dateWidth, y, itemWidth, small);
        put(money(it.amountCents), LEFT + labelWidth - itemAmount, y, itemAmount, { ...small, align: "right" });
        y += h + 2;
      }
    }
    y += 8;
    rule(y, "#e5e5e5");
  }
  if (p.discount && p.discount.amountCents > 0) {
    y += 6;
    const h = heightOf(p.discount.label, labelWidth, { color: INK_2 });
    ensureRow(h + 6);
    put(`- ${money(p.discount.amountCents)}`, amountX, y, AMOUNT_WIDTH, { align: "right" });
    put(p.discount.label, LEFT, y, labelWidth, { color: INK_2 });
    y += h + 6;
    rule(y, "#e5e5e5");
  }
  y += 8;
  ensureRow(18);
  put(t("invoice.total"), LEFT, y + 1, labelWidth, { bold: true });
  y += put(money(p.totalCents), amountX - mm(10), y, AMOUNT_WIDTH + mm(10), { size: 12, bold: true, align: "right" }) + 4;
  if (p.paidCents) {
    ensureRow(44);
    put(`- ${money(p.paidCents)}`, amountX - mm(10), y, AMOUNT_WIDTH + mm(10), { align: "right" });
    y += put(t("club.part.already"), LEFT, y, labelWidth, { color: INK_2 }) + 6;
    rule(y, "#e5e5e5");
    y += 8;
    put(t("club.part.open"), LEFT, y + 1, labelWidth, { bold: true });
    y += put(money(p.totalCents - p.paidCents), amountX - mm(10), y, AMOUNT_WIDTH + mm(10), { size: 12, bold: true, align: "right" }) + 4;
  }

  // --- Status, Hinweis, Zahlungsangaben ---------------------------------------------
  if (p.status === "PAID" || p.status === "CANCELLED") {
    const color = p.status === "PAID" ? "#15803d" : "#b91c1c";
    const label = toWinAnsi(t(p.status === "PAID" ? "invoice.paid" : "invoice.cancelled"));
    y += mm(5);
    ensure(22);
    apply({ bold: true });
    const width = doc.widthOfString(label) + 18;
    doc.roundedRect(LEFT, y, width, 20, 3).lineWidth(1).strokeColor(color).stroke();
    put(label, LEFT + 9, y + 5.5, width, { bold: true, color });
    y += 20;
  }
  if (p.note?.trim()) {
    y += mm(7);
    paragraph(p.note.trim(), { color: INK_2 });
  }
  if (!qrBill && p.status === "OPEN") {
    y += mm(7);
    const lines: Array<[string, TextStyle]> = [[t("invoice.payableUntil", { date: date(p.dueAt) }), { bold: true }]];
    if (p.payee.iban) lines.push([t("invoice.iban", { iban: formatIban(p.payee.iban), name: p.payee.name }), {}]);
    else lines.push([t("invoice.askClub"), { color: INK_3 }]);
    lines.push([p.reference ? `${t("invoice.reference")} ${formatQrReference(p.reference)}` : t("invoice.purpose", { title, number: p.number }), {}]);
    ensure(lines.reduce((a, [text, s]) => a + heightOf(text, WIDTH, s), 0));
    for (const [text, s] of lines) y += put(text, LEFT, y, WIDTH, s);
  }

  // --- QR-Zahlteil: unten auf der letzten Seite, sonst auf einer neuen ----------------
  if (qrBill) {
    const qrTop = PAGE.height - QR_HEIGHT;
    if (y + mm(4) > qrTop) newPage();
    // swissqrbill prüft den Platz anhand von doc.y und würde sonst eine eigene Seite anlegen.
    doc.x = 0;
    doc.y = 0;
    doc.fillColor("black");
    qrBill.attachTo(doc, 0, qrTop);
    doc.undash();
  }

  // --- Kopfzeile ab Seite 2 und Seitenzahlen (nur bei mehreren Seiten) ------------------
  const { start, count } = doc.bufferedPageRange();
  if (count > 1) {
    const small: TextStyle = { size: 8, color: INK_3 };
    for (let i = 0; i < count; i++) {
      doc.switchToPage(start + i);
      if (i > 0) put(`${title} ${p.number} · ${p.payee.name}`.slice(0, 110), LEFT, mm(12), WIDTH - mm(32), small);
      put(t("pdf.page", { n: i + 1, total: count }), LEFT + WIDTH - mm(30), mm(12), mm(30), { ...small, align: "right" });
    }
  }
  doc.end();
  return done;
}
