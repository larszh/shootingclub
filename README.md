# Standchef

**Die App für Schiessvereine und Schiessanlagen in der Schweiz.** Punkteerfassung, Zielscheiben zum Drucken, Anlässe, Reservationen, Mitgliederbeiträge, Dateiablage, Chat und Munitionsverkauf, Bundesübungen, Standbetrieb, Vereinswaffen, Helfereinsätze, Kurse, Jahresmeisterschaft und Live-Rangliste, Vereinsverwaltung mit Mandanten (Tenants) und Rollen, optional mit Claude als Assistent. In Deutsch, Französisch, Italienisch und Englisch. Modular aufgebaut, mobile-first, ohne Verbandsbindung.

> Der *Standchef* führt den Betrieb am Schiessstand: einteilen, organisieren, Resultate führen, abrechnen. Genau das macht die App für den Verein. Domain: standchef.ch

## Deployment

Die App läuft auf **CloudPanel** als Node.js-Site mit **MySQL/MariaDB**, ohne Docker. Anleitung: [`docs/DEPLOY-CLOUDPANEL.md`](docs/DEPLOY-CLOUDPANEL.md). Updates mit `bash scripts/deploy.sh`.

## Schnellstart (lokal)

Voraussetzung: MySQL oder MariaDB läuft lokal, Datenbank `standchef` und Benutzer `standchef` existieren (siehe `.env.example`).

```bash
cp .env.example .env         # DATABASE_URL und AUTH_SECRET anpassen
npm install
npx prisma migrate dev       # Tabellen anlegen
npm run db:seed:demo         # Super-Admin, globale Programme & Scheiben, Demo-Verein
npm run dev                  # http://localhost:3000
```

Nach dem Demo-Seed:

| Konto | Passwort | Rolle |
|---|---|---|
| admin@example.ch | admin1234 | Super-Admin, Inhaber Demo-Verein |
| anna@example.ch | demo1234 | Admin Demo-Verein, Verbandsadmin «Demo Kantonalverband» |
| beat@example.ch | demo1234 | Mitglied Demo-Verein |

Beitrittscode Demo-Verein: `DEMO42`. Im Demo-Verein sind alle Module aktiv, inklusive Dateiablage (Beispielordner), Chat (Gruppe «Vorstand» und eine Direktnachricht) und Munition (Beispielsortiment mit Bestandesjournal), dazu eine offene Anmeldung ohne Konto, zwei Umfragen, ein Gruppenwettkampf und ein Cup sowie Beispieldaten für Bundesübungen, Standbetrieb (Standordnung, Schiesszeiten, Standbücher), Vereinswaffen, Helfereinsätze mit Qualifikationen, Kurse und Jahresmeisterschaft mit Live-Rangliste, Feldschiessen-Limiten (als Beispiel markiert), eine Trainingsserie (dienstags 18–20 Uhr), eine offene Beitrittsanfrage und der «Demo Kantonalverband» (Code `KSVDEMO1`) mit dem Demo-Verein als aktivem Mitglied. Der Seed ist idempotent und kann mehrfach laufen. Ohne Seed wird das allererste registrierte Konto automatisch Super-Admin.

Weitere Befehle: `npm test` (Vitest, reine Funktionen), `npm run typecheck`, `npm run lint`, `npm run build`, `npm run db:deploy` (Migrationen in Produktion), `npm run db:studio`.

## Stack

- Next.js 16 (App Router, Server Actions, Turbopack), React 19, TypeScript
- Tailwind CSS 4 mit eigenen Design-Tokens (hell/dunkel automatisch)
- Prisma 7 mit MySQL/MariaDB (`@prisma/adapter-mariadb`), versionierte Migrationen in `prisma/migrations`. Das Schema verzichtet bewusst auf Enums und Json-Spalten, damit es bei Bedarf auf PostgreSQL portierbar bleibt.
- Eigene Session-Auth (bcrypt, DB-Sessions, httpOnly-Cookie), Zwei-Faktor-Anmeldung (TOTP), kein externer Auth-Dienst
- E-Mail über SMTP (nodemailer) mit Warteschlange in der DB, Web Push (VAPID), Hintergrund-Jobs im Node-Prozess
- Mehrsprachigkeit DE/FR/IT (`src/lib/i18n`) für Mails, Benachrichtigungen und Rechnungen
- Vitest für Unit-Tests
- Datei-Uploads im lokalen `storage/uploads` (`src/lib/storage.ts`); die Dateiablage wählt den Speicherort pro Verein: Server, S3 (AWS, Hetzner, kompatible) oder Nextcloud/WebDAV (`src/lib/file-storage/`)
- Chat-Echtzeit über Server-Sent Events (`/api/chat/stream`) mit In-Process-Bus, passend zum langlebigen Node-Prozess unter PM2 (nicht serverless)

## Architektur

```
src/
  lib/            Kern: db, auth (inkl. Drosselung), tenant-kontext, permissions, modules-registry, storage,
                  crypto, time, money, qr-bill.ts (Schweizer QR-Rechnung als SVG), offline/ (IndexedDB, Outbox, Sync),
                  file-storage/ (Adapter LOCAL, S3, WebDAV mit Verbindungstest), audit.ts, mail/ (Warteschlange,
                  Layout, SMTP-Versand), jobs/ (Runner mit DB-Sperre, Registry), i18n/ (de/fr/it/en, extra/*;
                  im Browser als /i18n/<sprache>-<hash>.json statt im JavaScript),
                  push/ (Web Push), notify.ts (Push + E-Mail nach Einstellungen), totp.ts
  components/     Gemeinsame UI, u.a. invoice-document.tsx (A4-Rechnungslayout)
  modules/
    core/         Auth- und Tenant-Actions (Registrierung, Beitritt, Rollen, Module), invitations, two-factor,
                  privacy (Export, Kontolöschung), tenant-purge (Vereinslöschung), super-actions
    members/      Mitgliederverwaltung: queries, actions, Import (CSV/XLSX), Haushalte
    scores/       Punkteerfassung: types, presets, queries, actions, ui/
    targets/      Zielscheiben: types, presets, svg-generator, queries, actions, ui/
    events/       Anlässe & News: types, queries, actions, ics, seed, ui/
    bookings/     Reservationen: types, availability, pricing, invoice, payments/{stripe,worldline,sumup}, actions, ui/
    billing/      Mitgliederbeiträge: types, queries, actions, render, profile, camt (Bankimport für Beiträge,
                  Reservationen und Munition), overview (Zahlungsübersicht über alle Quellen), ui/
    files/        Dateiablage: types, queries, service (Rechteprüfung pro Ordner), actions, seed, ui/
    chat/         Chat: types, service, queries, actions, bus (In-Process), api, seed, ui/ (Stream-Client, Outbox)
    ammo/         Munition: types, service (Bestand, Ausgabe, Rechnungsnummer, QR-Referenz), queries, actions,
                  payments (markAmmoInvoicePaid), render, seed, ui/; stock* (Munitionskontrolle: Journal, Inventur)
    federal/      Bundesübungen: types (rein), queries, service (shootingDaysForUser, runFederalReminders), actions, seed
    range/        Standbetrieb: logic (rein), queries (listShootingDaysFromVisits), actions, booking-window, seed, ui/
    weapons/      Vereinswaffen: logic (rein), service (createWeaponLoan, returnWeaponLoan, runWeaponReminders), seed, ui/
    shifts/       Helfereinsätze: logic (rein), queries, service (runShiftReminders), actions, seed, ui/
    qualifications/  Qualifikationen: service (QUALIFICATION_KINDS, hasValidQualification, grantQualification)
    courses/      Kurse und Qualifikationsschiessen: logic (rein), queries, actions, seed, ui/
    championship/ Jahresmeisterschaft: ranking (rein), queries, actions, seed, ui/
    contests/     Gruppenwettkämpfe und Cup: bracket, team-ranking, scores (rein), queries, actions, seed, ui/
    polls/        Umfragen und Terminsuche: types (rein), queries, actions, service (Erinnerungen), ui/
    setup/        Startassistent: steps (rein), queries, actions
    live/         Live-Rangliste: logic (rein), service (öffentlicher Snapshot), admin, actions, ui/
  app/
    (auth)/       login (+ 2FA), register, forgot-/reset-/set-password, invite/[token]
    (app)/        eingeloggter Bereich mit App-Shell (Tab-Bar mobil, Sidebar Desktop)
      scores/     Programme, Durchgänge, Statistik, Ranglisten
      targets/    Galerie, Anlegen/Bearbeiten
      events/     Kalender, Anlass-Detail, An-/Abmeldung, Mitteilungen
      bookings/   Reservieren, Detail, Bezahlen, Rücksprung vom Zahlungsanbieter
      billing/    Meine Beiträge
      payments/   Zahlungsübersicht: alle Rechnungen und Zahlungen des Mitglieds
      files/      Dateiablage mit Ordnern
      chat/       Unterhaltungen, neue Nachricht, neue Gruppe
      ammo/       Munition bestellen, eigene Bestellungen
      federal/    Bundesübungen, Schiessnachweis
      range/      Heute am Stand, Check-in, Standordnung, Standbuch, Kontingent, Vorfälle
      weapons/    Vereinswaffen (weapons.loan), Ausleihen
      shifts/     Helfereinsätze (Offen, Meine, Stunden), .ics pro Schicht
      courses/    Kurse, Teilnehmende, Kurstage, Resultate, Qualifikationsschiessen
      championship/  Jahresmeisterschaft, Rangliste, Mitglied-Detail, CSV
      members/    Mitgliederverzeichnis
      me/         Profil, Darstellung, Kalender-Abo; security/ (Passwort, 2FA, Sitzungen),
                  notifications/ (Sprache, Push/E-Mail), privacy/ (Export, Konto löschen)
      help/       Hilfe
      onboarding/ Verein beitreten oder anlegen
      admin/      Tenant-Einstellungen, Module
      admin/members/   Mitgliederliste, Detail, Haushalte, Einladungen, Import
      admin/audit/     Protokoll des Vereins, CSV, Vereinsarchiv
      admin/bookings/  Übersicht, Wochenkalender, Ressourcen, Einstellungen, Zahlungsanbieter
      admin/billing/   Übersicht und Jahreslauf, Mitglieder, Kategorien, Rechnungsprofil, Bankimport
      admin/payments/  Offene Posten über alle Bereiche, CSV-Export (admin/payments/export)
      admin/files/     Speicherort und Limits der Dateiablage
      admin/ammo/      Bestellungen, Ausgabe an der Theke, Sortiment, Einstellungen, Bestand (Munitionskontrolle)
      admin/range/     Standordnung, Schiesszeiten und Kontingent
      admin/shifts/    Einsatzplanung, Stunden und Ersatzabgabe, Einstellungen
      admin/qualifications/  Qualifikationen der Mitglieder
      admin/live/      Live-Ranglisten verwalten
      super/      Super-Admin: Tenants (inkl. Löschen/Wiederherstellen), Benutzer, globale Programme/Scheiben,
                  audit/ (alle Vereine), system/ (Mail-Warteschlange, Jobs)
    offline/      Ersatzseite ohne Empfang (Service Worker)
    targets/[id]/print                Druckansicht ohne App-Shell
    bookings/[id]/invoice             Druckbare Reservations-Rechnung mit QR-Zahlteil
    billing/invoices/[id]/print       Druckbare Beitragsrechnung (optional als Zahlungserinnerung)
    admin/billing/runs/[id]/print     Sammeldruck eines Jahreslaufs
    ammo/[id]/invoice                 Druckbare Munitionsrechnung mit QR-Zahlteil
    federal/print, federal/nachweis/print     SAT-Admin-Liste, Bestätigung Schiesstätigkeit
    range/{qr,quota/print,log/[id]/print,incidents/[id]/print}   QR-Plakat, Jahresbericht, Standbuch, Vorfall
    weapons/loans/[id]/receipt        Ausleihquittung
    courses/[id]/{print,certificate}, courses/qualifications/certificate/[id]   Kursliste, Kursausweis, Qualifikationsnachweis
    championship/[id]/print           GV-Rangliste
    admin/ammo/stock/{inventory,year}/print   Inventur-Differenzbericht, Jahresübersicht Munition
    live/[token]                      Öffentliche Live-Rangliste (ohne Anmeldung, geheimer Link)
    api/live/[token]{,/stream,/logo}  Live-Rangliste: JSON, Server-Sent Events, Logo
    api/files/[id]                    Hochgeladene Dateien (mit Rechteprüfung)
    api/documents/{upload,[id]}       Dateiablage und Chat-Anhänge (Upload, Abruf mit Rechteprüfung)
    api/chat/{stream,unread,[id]/…}   Chat: Server-Sent Events, Ungelesen-Zähler, Nachrichten, Lesestand, Anhänge
    api/avatars/{user,tenant}/[id]    Profilbilder und Vereinslogos
    api/targets/[id]/svg              Scheiben als SVG
    api/ical/{tenant,me,event}        iCal-Abos und Einzeltermine
    api/export/{scores,bookings,billing,events,ammo,federal,range,weapons,courses}  CSV-Exporte
    api/offline/snapshot              Offline-Snapshot des aktiven Vereins
    api/sync                          Übertragung der Offline-Outbox
    api/invoices/[kind]/[id]/pdf      Rechnungen als PDF
    api/payments/stripe/[tenantId]    Stripe-Webhook pro Tenant
    api/export/{me,archive}           Datenexport (eigene Daten, Vereinsarchiv) als ZIP
    api/push/{key,subscribe}          Web Push: öffentlicher Schlüssel, Gerät an-/abmelden
    api/health                        Healthcheck (DB-Verbindung)
prisma/
  schema.prisma, migrations/, seed.ts (Super-Admin, globale Vorlagen, Demo-Verein; --presets-only für Updates)
```

### Tenants und Rollen

Ein Benutzer kann in beliebig vielen Tenants (Verein, Anlage, Gruppe) Mitglied sein, mit je eigener Rolle. Der aktive Tenant wird per Cookie gewechselt (`Mehr` → Verein wählen).

| Rolle | Darf |
|---|---|
| Super-Admin (global) | alles; globale Programme/Scheiben, Tenants und Benutzer verwalten |
| OWNER | wie ADMIN, zusätzlich Inhaber ernennen |
| ADMIN | Mitglieder, Rollen, Module, Tenant-Programme/-Scheiben, verstecken/anzeigen, Beitrittsanfragen freigeben |
| TRAINER | alle Durchgänge im Tenant sehen; amtliche Resultate bestätigen, Standdienst, Vereinswaffen ausleihen, Kurse führen, Serien-Reservationen |
| MEMBER | eigene Durchgänge, Favoriten, eigene Scheiben hochladen |

Rechte sind in `src/lib/permissions.ts` zentral definiert (`can(actor, permission)`).

### Module

Registry in `src/lib/modules.ts`. Jedes Modul ist pro Tenant ein-/ausschaltbar (`TenantModule`). Neue Module: Eintrag in der Registry, Routen unter `src/app/(app)/<key>`, Logik unter `src/modules/<key>`.

**Navigation** (`src/components/app-shell.tsx`): Reihenfolge Start, Schiessen, Chat, Anlässe, Buchen, Scheiben, Dateien, Munition, Zahlungen, danach die Module der Wellen B und C. Auf dem Desktop gruppiert die Seitenleiste in «Schiessen» (Resultate, Scheiben, Bundesübungen, Jahresmeisterschaft, Live-Rangliste, Resultat-Import) und «Verein» (Standbetrieb, Helfereinsätze, Kurse, Vereinswaffen, Schützenstube); Vereinswaffen, Live-Rangliste und Resultat-Import erscheinen nur mit dem nötigen Recht. Unter «Verwaltung» stehen Einstellungen (`/admin`, gruppiertes Menü mit allen Verwaltungsseiten), Mitglieder und Beitrittsanfragen (mit Zähler). Wer nur einzelne Rechte hat (z.B. Buchhaltung oder Schützenstube), sieht dort direkt die eigenen Seiten. Dazu kommen für Verbandsadmins der Verbandsbereich und für Super-Admins die `/super`-Seiten. Die Tab-Leiste auf dem Handy zeigt höchstens fünf Einträge: die ersten vier aktiven plus «Mehr». Vorne steht, was man am Stand und unterwegs am häufigsten braucht (Resultate erfassen, Nachrichten, Termine, Reservieren). Alles Weitere ist unter «Mehr» (`/me`) aufgelistet und auf dem Desktop immer in der Seitenleiste. Der Ungelesen-Zähler des Chats hängt am Chat-Tab oder, wenn der Chat unter «Mehr» liegt, an «Mehr».

**Punkteerfassung** (`scores`)
- Programme mit Waffe, Wertungsmodus (Ringe ganz, Ringe Zehntel, Treffer/Fehler) und beliebig vielen Serien/Stationen (Distanz, Schusszahl, Max-Ring, Zeit, Anschlag, Scheibe, Hinweis). Passt vom 300-m-Stand bis zum Indoor-Parcours mit Hindernissen.
- Global (Super-Admin) oder pro Tenant (Admin). Tenants können globale Programme verstecken. Benutzer setzen Favoriten für den Schnellstart.
- Durchgang starten: Mitglieder des gleichen Tenants als Gegner wählen oder Gast mit Name/Bemerkung. Alle Teilnehmer mit Konto sehen den Durchgang und die Resultate.
- Eingabe mit grossem Tastenfeld, automatisches Speichern pro Serie, Live-Stand, Abschliessen/Wiedereröffnen.
- Persönliche Statistik (Bestleistung pro Programm).

**Zielscheiben** (`targets`)
- Generierte Sujets in Schwarz-Weiss: 10-Ring, 5-Ring, Punkte-Raster, Einschiessraster, Oval-Silhouette, Rauten, jeweils mit Parametern und Live-Vorschau.
- Eigene Uploads (PNG/JPG/SVG/PDF), privat oder mit dem Verein geteilt. Global (Super-Admin) und pro Tenant (Admin), Tenants können verstecken.
- Druckansicht für A4/A5/A6 mit exakten Millimetermassen; unten rechts klein Datum, Benutzer, Verein.

**Reservationen & Zahlungen** (`bookings`, pro Tenant aktivierbar)
- Ressourcen (Anlage, Bahn, Raum) mit Kapazität, optional eigenen Preisen; Sperrzeiten für Anlässe und Unterhalt.
- Pro Tenant: buchbare Dauern mit Preis (z.B. 30/60/90 Min.), Startraster, Öffnungszeiten je Wochentag, Vorlauf, Vorausbuchung, Stornofrist, Rabatt für spontane Buchungen.
- Freigabe durch Admin oder Sofortbuchung; Zahlung per Rechnung (automatische Nummer, Schweizer QR-Rechnung bei hinterlegter IBAN) und/oder Online-Zahlung.
- Zahlungsanbieter pro Tenant mit eigenem Konto: **Payrexx** (TWINT, PostFinance, Karte; Gateway + Webhook), Stripe (Checkout + Webhook), Worldline Saferpay (Payment Page) und SumUp (Hosted Checkout). Gemeinsame Schicht für Reservationen und Beiträge in `src/lib/payments`. Zugangsdaten werden mit AES-256-GCM verschlüsselt gespeichert (`src/lib/crypto.ts`).
- **Reservieren ohne Konto** (`/r/<token>`, Verwaltung `/admin/bookings/guests`, `src/modules/bookings/public-service.ts`): Standard aus. Der Verein wählt die Anlagen und bekommt Link, QR-Code und Aushang. Bezahlt wird online oder vor Ort, bestätigt per Mail mit persönlichem Link (`/r/g/<token>`) zum Bezahlen und Stornieren. Höchstens drei offene Reservationen pro E-Mail-Adresse, Angaben werden 90 Tage nach dem Termin gelöscht.
- **Zahlungsfrist**: Online-Reservationen verfallen 30 Minuten nach der Buchung, nach einer Freigabe erst nach 24 Stunden (`Booking.payBy`, höchstens bis zum Beginn). Das gilt auch für Mitglieder; der Job `booking-expiry` räumt stündlich auf.
- **Rückerstattung** (`/admin/bookings/payments/[id]`, `src/lib/payments/refund.ts`): ganz oder teilweise über alle vier Anbieter. Jeder Auftrag wird zuerst als `PaymentRefund` (PENDING) festgehalten; antwortet der Anbieter nicht klar, bleibt er offen, bis jemand den Ausgang bestätigt, und sperrt weitere Aufträge. So geht das Geld nie zweimal zurück. Vor dem Einsatz mit einer kleinen echten Zahlung testen.
- **Storno mit Rückerstattung** (`src/modules/bookings/cancel.ts`): `cancelBooking()` storniert unter Zeilensperre und erstattet danach auf Wunsch über den Anbieter. `BookingSettings.autoRefund` (Standard aus) schaltet das für Mitglieder ein; klappt es nicht oder ist es aus, geht eine Mitteilung an die Verwaltung.
- **Passkeys** (`src/modules/core/passkeys.ts`, `@simplewebauthn/*`): gelten für die Domain aus `APP_URL` (mit und ohne `www.`). **Ändert sich die Domain, müssen alle ihre Geräte neu einrichten**, das Passwort gilt weiter. Einrichten verlangt Passwort und, falls aktiv, den Zwei-Faktor-Code. Ein Zurücksetzen über «Passwort vergessen» und das Löschen des Kontos entfernen alle Passkeys.
- **Beitragsregeln** (`src/modules/billing/fee-rules.ts`, Einstellungen unter `/admin/billing/categories`): `applyFeeRules()` kürzt zuerst nach Monaten, dann um den Familienrabatt, zuletzt auf den Höchstbetrag pro Haushalt. Das Ergebnis hängt nicht davon ab, wer zuerst eine Rechnung bekam. `recalculateFeeInvoiceAction` storniert eine offene Rechnung und stellt sie neu aus; der Zusatz steht in `FeeInvoice.detail`.
- **Teilzahlungen** (`/admin/billing/invoices/[id]`, `src/modules/billing/part-payments.ts`): Raten an Beitragsrechnungen als `FeePayment`; `FeeInvoice.paidCents` ist deren Summe und wird nur unter Zeilensperre nachgeführt. Offener Betrag immer über `feeOpenCents()`. Der Bankimport bucht kleinere Gutschriften als Teilzahlung und erkennt schon gebuchte über `importKey`. Munition und Reservationen kennen keine Teilzahlungen.
- Mitglieder sehen Verfügbarkeit live, buchen in vier Schritten, stornieren innerhalb der Frist. Admins geben frei, markieren Rechnungen als bezahlt, verwalten Erstattungen.
- Nicht abgeschlossene Online-Zahlungen geben den Slot nach 30 Minuten automatisch wieder frei.

**Mitgliederbeiträge** (`billing`, pro Tenant aktivierbar)
- Beitragskategorien pro Verein (Aktiv, Passiv, Jungschützen, …) mit Betrag; Zuordnung pro Mitglied, optional individueller Betrag und Mitgliedernummer.
- Jahreslauf: ein Klick erstellt für alle Mitglieder mit Beitrag die Rechnung mit fortlaufender Nummer (z.B. `MB-2026-0001`). Neue Mitglieder erhalten ihre Rechnung einzeln.
- Jede Rechnung mit Schweizer QR-Zahlteil (Zahler vorausgefüllt, wenn das Mitglied seine Adresse im Profil hinterlegt hat). Sammeldruck aller offenen Rechnungen, Zahlungserinnerungen für überfällige mit neuer Frist.
- Zahlungsstatus pro Rechnung (offen, bezahlt, storniert), Übersicht pro Jahr mit offenen und bezahlten Beträgen.
- Mitglieder sehen ihre Rechnungen unter «Beiträge» und drucken oder scannen sie direkt.
- **Online bezahlen**: Ist im Rechnungsprofil ein Anbieter für Beiträge gewählt (`BillingProfile.onlineFeeProvider`), zeigen Startseite, «Zahlungen» und «Beiträge» bei offenen Beitragsrechnungen (Jahresbeitrag, Ersatzabgabe, Schützenstube) den Knopf «Online bezahlen» (`/billing/invoices/[id]/pay`, mit Bestätigung). Die Zahlung wird per Webhook oder beim Rücksprung genau einmal und nur bei exakt passendem Betrag verbucht. Munitionsrechnungen sind nie online bezahlbar.

**Anlässe & News** (`events`, standardmässig aktiv)
- Vereinskalender mit Trainings, Wettkämpfen, Obligatorisch-Terminen, Sitzungen, Arbeitseinsätzen. An- und Abmeldung (Zusage, Vielleicht, Absage) mit Gästen, Kapazität und Anmeldeschluss.
- Wiederkehrende Anlässe (wöchentlich, 14-täglich), Absage mit Hinweis, Teilnehmerliste als CSV.
- Anmeldung ohne Konto über Link oder QR-Code (`/e/<token>`), Angaben werden 90 Tage nach dem Anlass gelöscht.
- Preis pro Person für Anmeldungen ohne Konto: online über den eingerichteten Zahlungsanbieter oder bar vor Ort, mit Rückzahlung bei Abmeldung und Absage (`src/modules/events/guest-payment-service.ts`).
- Warteliste bei ausgebuchten Anlässen, für Mitglieder und Personen ohne Konto gemeinsam: Wird ein Platz frei, rückt automatisch nach, wer am längsten wartet.
- **Für jemanden antworten**: Verantwortliche melden Mitglieder an oder ab, auch nach der Frist (`src/modules/events/member-rsvp-actions.ts`). Die Platzlogik liegt für alle Wege in `rsvp-service.ts`.
- **Versammlungen** (`/events/[id]/assembly`, `src/modules/assembly/`): Traktanden mit GV-Vorlage, Präsenz mit Stimmrecht nach Mitgliederstatus, Abstimmungen und Wahlen mit einstellbarer Mehrheit (Standard: Mehrheit der Anwesenden, Art. 66 ZGB), Protokoll mit laufendem Speichern, Freigabe und Sperre, Druck von Einladung, Präsenzliste und Protokoll.
- Umfragen und Terminsuche (`/events/polls`).
- Mitteilungen an alle Mitglieder, anpinnbar, mit Ablaufdatum. Dashboard-Karten für nächste Anlässe und Mitteilungen.
- iCal-Abos: Vereinskalender (`/api/ical/tenant/<token>.ics`, optional `?kind=TRAINING,COMPETITION`) und persönlicher Kalender mit Zusagen, Reservationen (auch bei Partnervereinen), Helfereinsätzen und Kurstagen (`/api/ical/me/<token>.ics`), Download pro Anlass oder Buchung. Zeiten mit `TZID=Europe/Zurich`, abgesagte Termine bleiben 30 Tage als `STATUS:CANCELLED`.

**Zahlungsübersicht** (gemeinsam, sobald Beiträge, Reservationen oder Munition aktiv sind)
- Mitglieder sehen unter «Zahlungen» (`/payments`) alle Rechnungen und Zahlungen im Verein in einer Liste: Beitragsrechnungen, Reservations-Rechnungen, Online-Zahlungen von Reservationen und Munitionsrechnungen. Filter Offen/Bezahlt/Alle, Summen «offen» und «bezahlt dieses Jahr», überfällige rot markiert.
- Offene Rechnungen mit Kopierknöpfen für IBAN, QR-Referenz (bzw. Zahlungszweck) und Betrag; jede Zeile öffnet die Druckansicht mit QR-Zahlteil.
- Admins sehen unter «Offene Posten» (`/admin/payments`) alle unbezahlten Rechnungen aller Bereiche mit Summen pro Bereich, Filter «Nur überfällige» und CSV-Export.
- Bankimport (camt.053/054) ordnet Beiträge, Reservationen und Munitionsrechnungen über QR-Referenz oder Rechnungsnummer und Betrag zu, idempotent.

**Dateiablage** (`files`, pro Tenant aktivierbar)
- Ordner mit Sichtbarkeit pro Rolle (Mitglieder, Trainer, Admins, Inhaber; vererbt sich auf Unterordner), Upload für Mitglieder, Vorschau für Bilder und PDF, Suche.
- Speicherort pro Verein: **Server** (Standard), **S3/AWS**, **S3/Hetzner**, S3-kompatibel oder **Nextcloud** (WebDAV mit App-Passwort). Zugangsdaten verschlüsselt, Verbindungstest beim Speichern, Limit pro Datei und Kontingent pro Verein. Einrichtung: `docs/DEPLOY-CLOUDPANEL.md`.
- Dateien werden nie öffentlich verlinkt, sondern über `/api/documents/[id]` mit Rechteprüfung ausgeliefert.

**Chat** (`chat`, standardmässig aktiv)
- Direktnachrichten und Gruppen unter Mitgliedern eines Vereins, optional eine Vereinsgruppe mit allen Mitgliedern. Anhänge (Bilder, Dokumente), Bearbeiten und Löschen eigener Nachrichten, Stummschalten.
- Echtzeit über Server-Sent Events (`/api/chat/stream`), bei Problemen automatisch Abfragen im Hintergrund. Ungelesen-Zähler in Tab-Leiste und Seitenleiste, Karte auf der Startseite. Hinter nginx `proxy_buffering off` für den Stream setzen (Snippet in `docs/DEPLOY-CLOUDPANEL.md`).
- Wird ein Mitglied aus dem Verein entfernt, verlässt es automatisch alle Unterhaltungen dieses Vereins.

**Munition** (`ammo`, pro Tenant aktivierbar, **nur auf Rechnung**)
- Sortiment mit Kaliber, Verkaufseinheit, Preis und optionalem Bestand. Mitglieder bestellen in der App, Admins geben auf dem Platz aus (optional mit Freigabe und Ausweisprüfung) oder verkaufen direkt an der Theke.
- Bei der Abgabe entsteht eine Rechnung mit fortlaufender Nummer und QR-Zahlteil. Bar-, Karten- und Online-Zahlung sind bewusst nicht vorgesehen: Jede Abgabe ist so einer Person zugeordnet und nachvollziehbar. Die gesetzlichen Pflichten bleiben beim Verein.

**Erscheinungsbild pro Verein**: Logo-Upload mit Zuschnitt, Akzentfarbe und optionale Zweitfarbe (CI) mit Kontrastprüfung, Hell/Dunkel automatisch angepasst. Profilbilder pro Benutzer, Mitgliederverzeichnis, Darstellung System/Hell/Dunkel pro Benutzer.

**Rechnungsprofil** (gemeinsam): Zahlungsempfänger, Adresse, IBAN und Währung des Vereins, genutzt von Reservationen, Mitgliederbeiträgen und Munition. IBAN wird mit Prüfziffer validiert.

**Mitgliederverwaltung** (Berechtigungen `members.view` / `members.manage`)
- `/admin/members`: Liste mit Suche, Filtern (Status, Rolle, Kategorie, Haushalt, Zugang, Minderjährige), Seiten à 50, Sammelaktionen (Status, Kategorie, Zugangsmail, CSV-Export). Detailseite mit allen Feldern (Lizenznummer, Eintritt/Austritt, Erziehungsberechtigte bei Minderjährigen, interne Notiz) und Protokoll.
- **Einzeln erfassen** (`/admin/members/new`): auch ohne E-Mail (intern `noemail+<id>@standchef.invalid`, in Anzeigen immer über `displayEmail()`), mit Rückfrage bei gleichem Namen oder gleicher Nummer. Rechnungen an Mitglieder ohne E-Mail lassen sich im Lauf gesammelt drucken («Nur Post»).
- **Status** Aktiv, Passiv, Ehrenmitglied, Jungschütze, Gönner, Ausgetreten. Ausgetretene behalten ihre Daten (Resultate, Rechnungen), haben aber keinen Zugang mehr zum Verein.
- **Beitritt mit Freigabe** (`Tenant.joinApproval`, Recht `members.approve`): Wer mit dem Beitrittscode beitritt, erhält eine Mitgliedschaft mit Status `PENDING` («Wartet auf Freigabe») ohne Zugang und sieht unter `/onboarding` eine Warteseite (Anfrage zurückziehen möglich). Freigabe oder Ablehnung unter `/admin/members/requests` (Zähler in der Navigation und im Tab «Anfragen»), der Schalter steht auf derselben Seite. Wartende erscheinen in keiner Mitgliederliste, erhalten keine Rechnungen und keine Mitteilungen (Ausnahme: die Ablehnung, `notify({ includePending: true })`). Eine E-Mail-Einladung gibt eine wartende Anfrage sofort frei. Zentral: `NO_ACCESS_STATUSES`/`accessStatusWhere()` in `src/lib/membership-access.ts`.
- **Haushalte**: Familien mit zahlender Person; der Jahreslauf erstellt pro Haushalt eine Sammelrechnung.
- **Import** (`/admin/members/import`): CSV oder Excel (.xlsx), Vorlagen für ClubDesk, WebLing und Excel, Vorschau mit Fehlern und Dubletten, optional Einladungsmail zum Passwort-Setzen.
- **Einladungen** per E-Mail mit Rolle (`/admin/members/invitations`), Annahme unter `/invite/<token>` mit Anmeldung oder Registrierung.

**Konto & Sicherheit** (`/me`)
- **Sprache**: Oberfläche für Mitglieder in Deutsch, Französisch und Italienisch (App-Hülle, Startseite, `/me`, Hilfe, Anmeldung, Onboarding, Zahlungen, Beiträge, Anlässe, Chat, Reservationen, Punkteerfassung, Schiessnachweis, Helfer, Kurse, Meisterschaft, Scheiben, «Meine Konsumationen»). Sprache aus dem Profil, für nicht Angemeldete aus dem Cookie `standchef_locale` (Sprachwahl auf den Anmeldeseiten), sonst Vereinssprache und Browser. Wörterbücher in `src/lib/i18n/{de,fr,it}.ts` und `src/lib/i18n/extra/*.ts`; Server-Seiten nutzen `getT(await getRequestLocale())`, Client-Komponenten `useT()` oder einen `locale`-Prop. Verwaltungs- und Verbandsseiten sind (noch) deutsch.
- Profil mit Telefon und Geburtsdatum; **Sicherheit** (`/me/security`): Passwort ändern, Zwei-Faktor-Anmeldung (TOTP mit QR-Code, 8 Wiederherstellungscodes), aktive Sitzungen beenden. Passwort vergessen per E-Mail-Link.
- **Benachrichtigungen & Sprache** (`/me/notifications`): Sprache DE/FR/IT, Push auf diesem Gerät, pro Thema (Chat, Mitteilungen, Reservationen, Rechnungen, Anlässe, Erinnerungen, System) Push und E-Mail ein/aus. Benachrichtigt wird bei neuen Chatnachrichten (nur wenn nicht online), Mitteilungen, Absagen von Anlässen, Reservationsstatus und Rechnungen.
- **Datenschutz** (`/me/privacy`): alle eigenen Daten als ZIP, Konto löschen (pseudonymisiert; Rechnungen und Resultate bleiben dem Verein erhalten).
  Seit Welle D enthält der Export zusätzlich Serien-Reservationen, Rollen in Verbänden, offene Beitrittsanfragen (`waitingForApproval`) sowie Storno- und Rückerstattungsdaten. Beim Löschen werden offene Beitrittsanfragen entfernt, aktive Serien beendet und Verbandsrollen gelöscht. Verbände speichern keine Personendaten; Namen erscheinen nur in Verbandsranglisten von Vereinen mit «Namen teilen».
  Der Export umfasst auch die Daten der Welle-B-Module (Standbesuche, bestätigte Standordnungen, Qualifikationen, Kursteilnahmen mit Präsenz und Resultaten, Waffenausleihen, Helfereinsätze, Arbeitsstunden, gemeldete Vorfälle, Standdienste) und die eigenen Konsumationen der Schützenstube (mit Status und Rechnungsnummer).
  Beim Löschen werden die Kopien von Personendaten anonymisiert: Name und Kontaktdaten in verknüpften Kursteilnahmen, der Name im Standdienst (`RangeDay.dutyName`), der Ausleihername bei Mitglieder-Ausleihen und Qualifikationsnummern.
  Konsumationen der Schützenstube: verrechnete und bar bezahlte Einträge bleiben als Buchhaltungsbeleg, offene, nie verrechnete werden gelöscht. Das Vereinsarchiv enthält `schuetzenstube.csv`.
  Bewusst erhalten bleiben (mit pseudonymisiertem Konto): Waffenausleihen samt Datum, Schusszahl und Meldefrist (Nachweis der Abgabe von Vereinswaffen, Waffengesetz/kantonale Vorgaben – bitte mit dem Kanton prüfen), Standbuch und Vorfälle (Nachweis des Standbetriebs) sowie Kurs-, Präsenz- und Qualifikationsresultate (Kursnachweis/NDS, Ranglisten). Die Aufbewahrungsfrist legt der Verein fest.

**Vereinsbetrieb (Welle B)** – alle Module pro Verein einschaltbar. Grenzwerte, Fristen und Regeln sind einstellbar und nie als Tatsache hinterlegt («Werte bitte mit den aktuellen Vorgaben (VBS/SSV/Kanton) prüfen»). Die App unterstützt Schützenmeister und Standchef, ersetzt aber nicht deren Verantwortung. AHV-Nummern werden nicht gespeichert.
- **Bundesübungen** (`/federal`, Recht `results.verify`): amtliche Art pro Programm (OP/FS/QUAL) mit Mindestpunkten und Nullern, «Amtlich bestätigen» mit Versuchsnummer und Sperre gegen spätere Änderungen, Durchgang zum Obligatorisch-Anlass, Verbliebene, Fristen pro Jahr, SAT-Admin-Export (CSV, Druckliste), Schiessnachweis (`/federal/nachweis`). Nach dem Update einmal `npm run db:seed:presets` ausführen (setzt die amtliche Art der globalen Vorlagen).
- **Standbetrieb** (`/range`, `range.duty` / `range.manage`): Standbuch mit Standchef und Übergabe, QR-Check-in (`/range/qr`) mit Bestätigung der Standordnung, Gäste, Vereinswaffen am Stand, Tagesabschluss mit Schiesshalbtagen, bewilligte Schiesszeiten (prüfen auch Reservationen) und Kontingent, Vorfälle, Jahresbericht, CSV.
- **Vereinswaffen** (`/weapons`, `weapons.loan` / `weapons.manage`): Inventar, Ausleihe mit Quittung, Rückgabe mit Schusszähler, Wartung, Meldefrist bei Minderjährigen. **Munitionskontrolle** (`/admin/ammo/stock`): Journal aller Bewegungen (Verkäufe automatisch), Inventur, Jahresübersicht nach Finanzierung.
- **Helfereinsätze** (`/shifts`, `shifts.manage`): Schichten zu Anlässen und Standdienst, Ein-/Austragen mit Platzsperre, Arbeitsstunden-Konto, Ersatzabgabe als QR-Rechnung. **Qualifikationen** (`/admin/qualifications`) mit Ablaufwarnung, genutzt von Standbetrieb, Schichten und Kursen.
- **Kurse** (`/courses`, `courses.manage`): Jungschützenkurs, J+S, Ausbildung; Teilnehmende mit CSV-Import, Kurstage mit Präsenz am Handy, Präsenz-CSV für die NDS, Pflichtprogramme, Kursausweis; Qualifikationsschiessen.
- **Jahresmeisterschaft** (`/championship`, `championship.manage`): Programme mit Gewichtung und Streichresultaten, Kategorien mit Bonus, «Mein Stand», Veröffentlichen, GV-Druck, CSV.
- **Live-Rangliste** (`/admin/live`): öffentlicher Vollbild-Link `/live/[token]` für den Bildschirm im Schützenhaus, Aktualisierung per Server-Sent Events. nginx darf `/api/live/*/stream` nicht puffern (wie `/api/chat/stream`).
- **Startseite**: Karten «Stand heute», «Meine nächste Schicht», «Obligatorisch» und «Meisterschaft: mein Rang», sobald das Modul aktiv ist. Anlässe vom Typ Obligatorisch verlinken auf Bundesübungen, Anlässe mit Schichten auf «Helfer gesucht».
- **Erinnerungen** (stündlicher Job `reminders`, `REMINDER_HOOKS`): Schichten (24 h vorher, Unterbesetzung, ablaufende Qualifikationen), Vereinswaffen (überfällige Ausleihen, Meldefristen, Wartung), Bundesübungen (Fristen, Vorabend des Obligatorisch). Jede Erinnerung wird über einen Protokolleintrag höchstens einmal verschickt.

**Anbindungen (Welle C)**
- **Gemeinsame Anlagen** (`src/modules/sharing`): Ein Verein teilt eine Anlage mit einem Partnerverein (`/admin/bookings/resources/[id]`, Suche über Kurzname oder Beitrittscode), mit Partnertarif in %, Pause und Widerruf. Partnermitglieder buchen unter `/bookings/partner/[slug]` nach den Regeln des Eigentümers; die Buchung und Rechnung gehören dem Eigentümerverein (`Booking.viaTenantId` = Gastverein), nur per Rechnung. Bericht und CSV pro Partnerverein unter `/admin/bookings/partners`.
- **Schützenstube** (`kiosk`, `/kiosk`, Rechte `kiosk.sell` / `kiosk.manage`): Theke für Tablets (Mitglied wählen oder «Gast bar», Produktkacheln, Offline-Warteschlange, 2 Minuten rückgängig), «Meine Konsumationen» (`/kiosk/me`), Verwaltung unter `/admin/kiosk` mit Sortiment, Einträgen (Storno, CSV), Kasse pro Tag und Abrechnung: pro Mitglied eine Beitragsrechnung «Schützenstube <Zeitraum>» mit QR-Zahlteil, nie doppelt verrechnet. Braucht für die Abrechnung das Modul «Mitgliederbeiträge».
- **Buchhaltung** (`/admin/accounting`, Recht `accounting.export`): Kontenplan (KMU-Kontenrahmen als Vorschlag), Journal aus Beiträgen, Ersatzabgabe, Schützenstube, Reservationen (Rechnung, online und «Bar / vor Ort»), Munition, Anlässe (Anmeldungen ohne Konto) und Online-Zahlungen inkl. Storno, Rückerstattung und Doppelzahlung; Saldo pro Konto, Export `/api/export/accounting?format=banana|bexio|csv&from=&to=`. Banana: Datei «Banana Buchhaltung» (.txt) in Banana über «Aktionen → In Buchhaltung importieren → Buchungen», Format «Textdatei mit Spaltenüberschriften» einlesen und die Spalten (Date, Doc, Description, AccountDebit, AccountCredit, Amount; Datum JJJJ-MM-TT) prüfen; die Konten müssen im Banana-Kontenplan existieren. bexio: CSV im Buchungsimport öffnen und die Spalten zuordnen. Nur abgeschlossene Zeiträume exportieren; Anbietergebühren und Barverkäufe der Schützenstube von Hand buchen.
- **Resultat-Import** (`/scores/import`, Trainer und Vorstand): Assistent in vier Schritten für Meyton, SIUS (SIUSData), ShotMarker und allgemeines CSV, Spaltenzuordnung mit Vorschau, Namensabgleich mit Mitgliedern, Prüfung gegen die Serien des Programms, ein Durchgang pro Datei, Schutz vor Doppelimport (SHA-256). **Die Vorlagen sind Vorschläge** («Vorlage, bitte mit eigener Exportdatei prüfen»): die Spaltennamen unterscheiden sich je nach Version der Trefferanzeige.
- **Website-Widgets** (`/admin/embed`, öffentlich `/embed/<token>/{calendar,times,ranking,championship}`): Kalender, Schiesszeiten, Rangliste und Jahresmeisterschaft als iframe für die Vereinswebsite, ohne Anmeldung und Cookies, 5 Minuten zwischengespeichert. Ranglisten und Meisterschaft nur mit vom Admin signiertem Link (HMAC aus `AUTH_SECRET`); «Neu erzeugen» macht alle Codes ungültig. Einbetten erlaubt `EMBED_FRAME_ANCESTORS` (Leerzeichen oder Komma, Standard `*` nur wenn leer; die eigene Origin `'self'` ist immer erlaubt für die Vorschau unter `/admin/embed`; ist kein Eintrag gültig, gilt `'self'` mit Build-Warnung; `'none'` sperrt alles). Beispiel:
  ```html
  <iframe src="https://standchef.ch/embed/<token>/calendar?limit=8&theme=auto" title="Termine – Standchef" data-standchef-embed width="100%" height="520" style="width:100%;border:0" loading="lazy" referrerpolicy="no-referrer"></iframe>
  ```
  Das optionale Skript aus `/admin/embed` passt die Höhe automatisch an (postMessage, nur vom App-Ursprung).

**Sprachen, Verband und Reste (Welle D)**
- **Kantonal-/Regionalverband** (kein Vereinsmodul): Super-Admins legen Verbände unter `/super/associations` an (Name, Region, 8-stelliger Code) und ernennen Verbandsadmins (`AssociationAdmin`, Rolle ADMIN oder VIEWER). Vereine verbinden sich unter `/admin/association` (`tenant.manage`) per Code mit ausdrücklicher Einwilligung; der Verband gibt unter `/association/[id]/clubs` frei. Daten teilt ein Verein nur mit Status `APPROVED` und `consentAt`; Namen nur mit «Namen teilen». Verbandsbereich `/association/[id]`: Kennzahlen pro Jahr und Verein, Rangliste über globale Programme (CSV, Druck). Kontaktdaten, Rechnungen, Chat und Dateien werden nie geteilt. Link «Verband» erscheint in der Navigation für Super-Admins und Verbandsadmins.
- **Serien-Reservationen** (`/bookings/series`, Recht `bookings.series` ab TRAINER): Wochentage, Zeit (Europe/Zurich), Zeitraum, Vorschau mit Konflikten, kostenlose bestätigte Einzelbuchungen mit `Booking.seriesId`; Storno einzeln oder für alle künftigen Termine. **Bestätigungs-Mail** bei eigener Buchung und Storno, **Erinnerung** 24 h vorher (07–21 Uhr, Job-Hook `bookings`).
- **Feldschiessen-Auszeichnungen** (`/federal/awards`): Limiten pro Programm und Jahr (`AwardLimit`, «Limiten gemäss Ausschreibung eintragen»), Zuordnung nach Jahrgang, Druckliste und CSV. **Vereinswaffen**: eigener Sperrgrund, Einstellungen unter `/admin/weapons/settings` (Meldefrist Minderjährige, Wartungsintervall). **Arbeitsstunden pro rata** nach Eintritt/Austritt (Schalter in den Einstellungen). SAT-Export mit getrennten Spalten Nachname/Vorname.
- **Finanzen**: Storno- und Rückerstattungsdatum als Felder (`cancelledAt`, `refundedAt`) für die Buchhaltung, Barverkäufe der Schützenstube als Tagesbuchung (Konten `cashAccount` 1000 / `kioskAccount` 3600, abschaltbar mit `kioskCash=0`), Tab «Einzelrechnungen» (`/admin/billing/invoices`), Haushaltsrechnungen über `FeeInvoiceMember`, Partner-Rechnungen unter «Zahlungen» des Gastvereins, natürliche Sortierung der Mitgliedernummern.

**Englisch, Claude und Übersetzungen (Welle E)**
- **Englisch** als vierte Sprache (`Locale` = `de|fr|it|en`, Formate über `en-CH`): Wörterbücher, Hilfe/FAQ, Mails, QR-Zahlteil, Programme und Verbandsmitteilungen. Auswählbar im Profil (**Mehr → Benachrichtigungen & Sprache**), auf den Anmeldeseiten und als Vereinssprache unter `/admin`. Admin-, Trainer-, Verbands- und Super-Admin-Seiten sind in FR/IT/EN übersetzt (`src/lib/i18n/extra/admin1*`, `admin2*`).
- **Übersetzungen anpassen** (`/super/translations`, Super-Admin): jeden Text in jeder Sprache überschreiben (`TranslationOverride`, Scope `global`), Suche, Filter «fehlt/gleich wie Deutsch», Platzhalterprüfung, JSON-Export/-Import, Vorschläge mit Claude (Plattformschlüssel) mit Vorschau vor dem Speichern. Overrides gelten sofort für Server und Browser (`src/lib/i18n/overrides*.ts`).
- **Claude** (Modul `ai` «KI-Assistent», standardmässig aus; Kern in `src/lib/ai`, SDK `@anthropic-ai/sdk`, Modell `claude-opus-5-5` mit serverseitigem Fallback):
  - **Plattform** (`/super/ai`): Schalter, «Vereine dürfen Claude nutzen», Plattformschlüssel (für Übersetzungen und den Support-Assistenten `/super/support`), Modell, Monatsbudget, Verbrauch.
  - **Verein** (`/admin/ai`, Recht `ai.manage`): Datenschutzhinweis mit Zustimmung, **eigener API-Schlüssel des Vereins** (verschlüsselt gespeichert, nur die letzten 4 Zeichen sichtbar, Test ohne Tokenverbrauch), Funktionen mit Mindestrolle, Zugang ALL/STAFF, Monatslimite in Tokens oder CHF, Verbrauch nach Funktion und Rolle.
  - **Funktionen**: Hilfe-Assistent auf `/help` und als schwebender Knopf «Fragen?» (`POST /api/ai/help`, Streaming), Übersetzung von Anlässen, Mitteilungen und Standordnung mit Prüfung vor dem Veröffentlichen (`ContentTranslation`), Schreibhilfe in den Anlass-/Mitteilungsformularen, «Auswertung mit Claude» auf `/scores/stats`, Jahresbericht `/admin/reports` (nur aggregierte Zahlen), Spaltenzuordnung beim Resultat- und Mitglieder-Import (maskierte Beispielzeilen).
  - **Kosten** trägt jeder Verein über sein eigenes Anthropic-Konto; Standchef zeigt den Verbrauch (`AiUsage`, ohne Inhalt) und CHF-Schätzungen. Inhalte aus dem Verein gehen immer als markierte Daten an Claude, nie als Anweisung; AHV-Nummern, Passwörter, Bankdaten und Schlüssel werden nie gesendet.

**Betrieb & Nachvollziehbarkeit**
- **Protokoll** (Audit-Log) für Rollenwechsel, Löschungen, Importe, Exporte und Einstellungen: pro Verein unter `/admin/audit` (mit CSV und Vereinsarchiv als ZIP für Inhaber), für Super-Admins über alle Vereine unter `/super/audit`.
- **Vereine löschen** mit 30 Tagen Frist und «Wiederherstellen»; danach entfernt ein täglicher Job Daten und Dateien endgültig.
- **Meldungen** (`/help/feedback`, Posteingang `/super/feedback`): Mitglieder melden Probleme, Ideen und Fragen an den Betreiber und sehen die Antwort in der App. Auf Fehlerseiten geht der Fehlercode mit.
- **Fehlerprotokoll** (`/super/errors`, `src/lib/errors/`): Serverfehler über `onRequestError` in `src/instrumentation.ts`, Browserfehler über `/api/errors`. Gleiche Fehler zusammengefasst, E-Mails, Links, IDs und Nummern maskiert, nach 90 Tagen ohne Wiederholung gelöscht. Neue Fehler meldet der Job `errors.report` einmal täglich.
- **System** (`/super/system`): SMTP-Status, Mail-Warteschlange, fehlgeschlagene Mails erneut senden, Testmail, Job-Übersicht mit «Jetzt ausführen».
- **Hintergrund-Jobs** (`src/lib/jobs`): Mailversand (30 s), Aufräumen (stündlich), Erinnerungen (stündlich: Schichten, Vereinswaffen, Bundesübungen, Reservationen), Vereinslöschung, Totale nachtragen und abgelaufene KI-Zwischenspeicher entfernen (täglich). Jeder Job ist über eine DB-Sperre gegen Doppelausführung geschützt; ausgelegt auf eine PM2-Instanz.
- **Healthcheck** `GET /api/health` (`{"ok":true}` / HTTP 503) für Deploy und Monitoring; `scripts/deploy.sh` sichert die Datenbank vor jeder Migration.

### Offline-Betrieb & App-Installation (PWA)

Standchef lässt sich auf dem Startbildschirm installieren (Teilen → «Zum Home-Bildschirm» bzw. «App installieren») und funktioniert im Schiessstand auch ohne Empfang.

- **Service Worker** (`public/sw.js`): Besuchte Seiten bleiben offline verfügbar (Netz zuerst, sonst Cache). Statische Dateien kommen aus dem Cache, Profilbilder und Scheiben werden im Hintergrund aufgefrischt. Ohne gespeicherte Seite erscheint `/offline`. Nie gecacht: Server Actions, `/api/sync`, Zahlungen, Login, Live-Rangliste (`/live`). Beim Abmelden werden benutzerbezogene Caches und Offline-Daten gelöscht. Bei Änderungen an `sw.js` die Konstante `VERSION` erhöhen; die App zeigt dann «Neue Version verfügbar – Aktualisieren».
- **Offline-Daten** (`src/lib/offline/`, IndexedDB `standchef-offline`): Snapshot des aktiven Vereins (Programme, Mitglieder, offene Durchgänge, `GET /api/offline/snapshot`) und eine Outbox mit ausstehenden Operationen.
- **Punkteerfassung offline**: Jeder Schuss wird sofort auf dem Gerät gespeichert und über `POST /api/sync` übertragen, sobald Empfang da ist (beim Wiederverbinden, beim Zurückkehren in die App, alle 60 s und per Background Sync). Gleichzeitige Änderungen: die jüngste gewinnt (`MatchResult.clientUpdatedAt`).
- **Durchgang offline starten**: entsteht lokal mit einer Client-ID (`Match.clientId`), wird später idempotent erstellt; die Offline-Ansicht wechselt danach automatisch zur normalen Seite.
- **Statusanzeige**: Eine Pille über der Tab-Leiste zeigt «Offline» und ausstehende oder fehlgeschlagene Übertragungen, mit «Jetzt synchronisieren», erneut versuchen oder verwerfen.
- **Zeitnehmung**: Bei Serien mit Zeitlimit grosser Countdown mit 3-2-1-Vorlauf, Ton, Vibration und wachem Bildschirm; sonst eine Stoppuhr.
- Entwicklung: Der Service Worker ist nur im Produktionsbuild aktiv, lokal mit `NEXT_PUBLIC_SW_DEV=1` einschaltbar.

Weitere Ergänzungen dieser Version:
- **Punkteerfassung**: Ranglisten pro Programm (Jahr/Monat/alle, Podest), Verlaufsdiagramm, persönliche Rekorde und Serien, CSV-Export (eigene Resultate, für Trainer/Admins alle), «Nochmals schiessen» mit denselben Gegnern, Vereinskopie globaler Programme, zwölf zusätzliche Programme.
- **Zielscheiben**: 25 neue Sujets (Präzision 25/50 m, Luftpistole/-gewehr mit Mehrfachblatt, Schweizer A- und P10-Scheibe nachempfunden, Einschiessen, Drills, Spiele, Uhr, Distanzleiter, Silhouetten, Platten), Massstab für Distanz (z.B. 300 m auf 25 m simulieren), mehrere Scheiben pro Blatt (2× A5, 4× A6 auf A4) mit Schnittlinien, Kategorien und Suche.
- **Reservationen**: Wochenkalender für Admins, Buchung im Auftrag eines Mitglieds (Rechnung, bar oder gratis), «Wiederholen», `.ics` pro Buchung, CSV-Export.
- **Beiträge**: QR-IBAN mit automatischer QR-Referenz, Bankimport camt.053/054 mit Vorschau und automatischem Abgleich (`/admin/billing/import`), Sammelmarkierung, Mahnzähler, CSV-Export, Kopierknöpfe für IBAN und Referenz.
- **Bedienung**: Toasts, barrierefreie Bestätigungsdialoge, Hilfe-Seite (`/help`), Erste-Schritte-Checkliste für Admins, Fehler- und 404-Seiten, Passwort anzeigen, Passwort ändern.
- **CI/CD**: GitHub Actions mit Prüfung und SSH-Deploy, siehe `docs/DEPLOY-CLOUDPANEL.md`.

## Produktion

Siehe `docs/DEPLOY-CLOUDPANEL.md` (inkl. SMTP mit SPF/DKIM, VAPID-Schlüssel, Backups und Wiederherstellung, Healthcheck, Jobs). Alle Umgebungsvariablen mit Erklärung stehen in `.env.example`. Kurzfassung: `.env` ausfüllen, `npm ci`, `npx prisma migrate deploy`, `npm run db:seed`, `npm run build`, `pm2 start ecosystem.config.cjs`. Updates mit `bash scripts/deploy.sh`; neue globale Programme und Scheiben ergänzt dabei `npx tsx prisma/seed.ts --presets-only` (legt nur fehlende Vorlagen an, kein Konto).
