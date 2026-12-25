import localFont from "next/font/local";

/**
 * Geist Mono wie aus "geist/font/mono", aber ohne Vorabladen: gebraucht wird sie nur für Codes und
 * Nummern, vorab geladen bremst sie auf dem Handy den ersten Aufruf jeder Seite.
 */
export const GeistMono = localFont({
  src: "../../node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  preload: false,
  adjustFontFallback: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Roboto Mono", "Menlo", "Monaco", "Liberation Mono", "DejaVu Sans Mono", "Courier New", "monospace"],
  weight: "100 900",
});
