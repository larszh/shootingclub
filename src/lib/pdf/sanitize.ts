/**
 * Texte für PDF-Standardschriften (Helvetica, Courier). Diese Schriften sind nicht eingebettet und
 * kennen nur WinAnsi (Windows-1252): Umlaute, französische und italienische Akzente, «», –, ’ und €
 * sind dabei, das schmale geschützte Leerzeichen (U+202F), Emojis oder «ć» nicht. pdfkit würde solche
 * Zeichen als falsche Zeichen schreiben, darum werden sie hier ersetzt.
 *
 * Rein funktional, ohne Abhängigkeiten.
 */

/** Zeichen ausserhalb von Latin-1, die Windows-1252 trotzdem kennt. */
const WIN_ANSI_EXTRA = new Set([..."€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"]);

const REPLACEMENTS: Record<string, string> = {
  "\t": " ",
  // Geschützte Leerzeichen bleiben geschützt, übrige Leerzeichen werden normal
  "\u202F": "\u00A0", "\u2007": "\u00A0",
  "\u1680": " ", "\u2000": " ", "\u2001": " ", "\u2002": " ", "\u2003": " ", "\u2004": " ", "\u2005": " ", "\u2006": " ", "\u2008": " ", "\u2009": " ", "\u200A": " ", "\u205F": " ", "\u3000": " ",
  "\u2028": "\n", "\u2029": "\n",
  // Striche und Anführungszeichen
  "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2212": "-", "\u2015": "—",
  "\u2032": "'", "\u2033": "\"", "\u201B": "‘", "\u201F": "“", "\u02BC": "’",
  "→": "->", "←": "<-", "≤": "<=", "≥": ">=", "≈": "~", "●": "•", "∙": "·", "⋅": "·",
  // Buchstaben, die sich nicht in Grundbuchstabe + Akzent zerlegen lassen
  "đ": "d", "Đ": "D", "ł": "l", "Ł": "L", "ı": "i", "ħ": "h", "Ħ": "H", "ŧ": "t", "Ŧ": "T", "ŋ": "n", "Ŋ": "N", "ĸ": "k", "ə": "e", "Ə": "E", "ẞ": "SS",
};

function isWinAnsi(ch: string): boolean {
  const c = ch.codePointAt(0)!;
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff && c !== 0xad) || WIN_ANSI_EXTRA.has(ch);
}

/** Unsichtbar (Steuerzeichen, weiches Trennzeichen, Nullbreite, lose Akzente, Emoji-Hilfszeichen) oder Emoji: ersatzlos weglassen. */
const DROP = /^(?:[\p{Cc}\p{Cf}\p{M}\p{Co}\p{Cs}\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}])$/u;

/** Text auf WinAnsi reduzieren. Zeilenumbrüche (\n) bleiben, Unbekanntes wird zu «?». */
export function toWinAnsi(input: string | null | undefined): string {
  let out = "";
  for (const ch of (input ?? "").replace(/\r\n?/g, "\n").normalize("NFC")) {
    if (ch === "\n" || isWinAnsi(ch)) {
      out += ch;
      continue;
    }
    const direct = REPLACEMENTS[ch];
    if (direct !== undefined) {
      out += direct;
      continue;
    }
    if (DROP.test(ch)) continue;
    // «ć» → «c», «ﬁ» → «fi», «①» → «1»
    let plain = "";
    for (const part of ch.normalize("NFKD")) if (isWinAnsi(part)) plain += part;
    out += plain || "?";
  }
  return out;
}

/** Einzeiler: wie toWinAnsi, aber ohne Umbrüche und mit normalen Leerzeichen (QR-Daten, Metadaten). */
export function toWinAnsiLine(input: string | null | undefined): string {
  return toWinAnsi(input).replace(/[\s\u00A0]+/g, " ").trim();
}
