import { z } from "zod";
import { MEMBER_STATUSES, isValidEmail, toDbDate } from "./types";

/** Prüfregeln der Mitgliederdaten (Bearbeiten und Erfassen). Meldungen werden über lfail() übersetzt. */
const optText = (max: number, label: string) =>
  z.string().trim().max(max, `${label}: höchstens ${max} Zeichen`).transform((v) => v || null);
const optDate = (label: string) =>
  z.string().trim().refine((v) => !v || toDbDate(v) !== null, `${label}: ungültiges Datum`).transform((v) => (v ? v : null));

export const memberSchema = z.object({
  name: z.string().trim().min(2, "Name: mindestens 2 Zeichen").max(191, "Name zu lang"),
  email: z.string().trim().toLowerCase().max(191),
  phone: optText(40, "Telefon"),
  birthDate: optDate("Geburtsdatum"),
  street: optText(80, "Strasse"),
  zip: optText(12, "PLZ"),
  city: optText(80, "Ort"),
  memberNumber: optText(40, "Mitgliedernummer"),
  licenseNumber: optText(40, "Lizenznummer"),
  status: z.enum(MEMBER_STATUSES),
  joinedAt: optDate("Eintritt"),
  leftAt: optDate("Austritt"),
  feeCategoryId: z.string().max(64).transform((v) => v || null),
  feeOverride: z.string().trim().max(20),
  householdId: z.string().max(64).transform((v) => v || null),
  guardianName: optText(191, "Name der Vertretung"),
  guardianEmail: z.string().trim().toLowerCase().max(191).refine((v) => !v || isValidEmail(v), "E-Mail der Vertretung ist ungültig").transform((v) => v || null),
  guardianPhone: optText(40, "Telefon der Vertretung"),
  adminNote: optText(5000, "Notiz"),
  workHoursExempt: z.boolean(),
});

/** Neues Mitglied von Hand: die wichtigsten Felder, der Rest folgt bei Bedarf auf der Mitgliederseite. */
export const newMemberSchema = memberSchema
  .pick({ name: true, email: true, phone: true, birthDate: true, street: true, zip: true, city: true, memberNumber: true, joinedAt: true, feeCategoryId: true, status: true })
  .extend({ email: z.string().trim().toLowerCase().max(191).refine((v) => !v || isValidEmail(v), "Ungültige E-Mail-Adresse.") });
