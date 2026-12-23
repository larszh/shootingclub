/**
 * Zusatz-Wörterbuch «Rechnung als PDF»: Download-Knopf, Seitenzahlen im PDF, Einstellung für den
 * Mail-Anhang. Aufbau pro Schlüssel [de, fr, it, en], Platzhalter identisch in allen Sprachen.
 */
type Row = readonly [de: string, fr: string, it: string, en: string];

const ROWS: Record<string, Row> = {
  "pdf.button": ["PDF", "PDF", "PDF", "PDF"],
  "pdf.buttonAria": ["Rechnung als PDF herunterladen", "Télécharger la facture en PDF", "Scarica la fattura in PDF", "Download invoice as PDF"],
  "pdf.buttonAriaNumber": ["Rechnung {number} als PDF herunterladen", "Télécharger la facture {number} en PDF", "Scarica la fattura {number} in PDF", "Download invoice {number} as PDF"],
  "pdf.page": ["Seite {n} von {total}", "Page {n} sur {total}", "Pagina {n} di {total}", "Page {n} of {total}"],
  "pdf.notFound": ["Rechnung nicht gefunden.", "Facture introuvable.", "Fattura non trovata.", "Invoice not found."],
  "pdf.failed": [
    "Das PDF konnte nicht erstellt werden. Bitte die Druckansicht verwenden oder später nochmals versuchen.",
    "Le PDF n’a pas pu être créé. Merci d’utiliser l’aperçu avant impression ou de réessayer plus tard.",
    "Non è stato possibile creare il PDF. Usa la vista di stampa o riprova più tardi.",
    "The PDF could not be created. Please use the print view or try again later.",
  ],
  "pdf.settings.title": ["Rechnung als PDF anhängen", "Joindre la facture en PDF", "Allega la fattura in PDF", "Attach invoice as PDF"],
  "pdf.settings.text": [
    "Mails zu neuen Rechnungen, Zahlungserinnerungen und Reservationen auf Rechnung enthalten die Rechnung mit QR-Zahlteil als PDF.",
    "Les e-mails concernant les nouvelles factures, les rappels de paiement et les réservations sur facture contiennent la facture avec section paiement QR en PDF.",
    "Le e-mail relative a nuove fatture, solleciti di pagamento e prenotazioni su fattura contengono la fattura con sezione pagamento QR in PDF.",
    "Emails about new invoices, payment reminders and bookings on invoice include the invoice with QR payment part as a PDF.",
  ],
};

const pick = (i: 0 | 1 | 2 | 3) => Object.fromEntries(Object.entries(ROWS).map(([k, r]) => [k, r[i]]));

const dict: { de: Record<string, string>; fr: Record<string, string>; it: Record<string, string>; en: Record<string, string> } = { de: pick(0), fr: pick(1), it: pick(2), en: pick(3) };
export default dict;
