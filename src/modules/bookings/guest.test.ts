import { describe, expect, it } from "vitest";
import { bookerName, guestContactSchema, guestPayChoices, payByAfterApproval, payDeadline } from "./guest";

const MIN = 60_000;
const now = new Date("2027-03-01T18:00:00Z");
const at = (min: number) => new Date(now.getTime() + min * MIN);

describe("Reservieren ohne Konto", () => {
  it("Name: Mitglied, sonst angegebener Name, sonst Gast", () => {
    expect(bookerName({ user: { name: "Anna" }, guestName: "X" })).toBe("Anna");
    expect(bookerName({ user: null, guestName: "Rita" })).toBe("Rita");
    expect(bookerName({ user: null, guestName: null })).toBe("Gast");
  });

  it("Frist nach der Freigabe: 24 Stunden, höchstens bis zum Beginn, mindestens 30 Minuten", () => {
    expect(payByAfterApproval(now, at(5 * 24 * 60))).toEqual(at(24 * 60));
    expect(payByAfterApproval(now, at(180))).toEqual(at(180));
    expect(payByAfterApproval(now, at(10))).toEqual(at(30));
  });

  it("Zahlungsfrist nur bei offener Online-Zahlung", () => {
    const b = { status: "CONFIRMED", paymentMethod: "ONLINE", paymentStatus: "UNPAID", payBy: null, confirmedAt: now, createdAt: at(-500) };
    expect(payDeadline(b)).toEqual(at(30));
    expect(payDeadline({ ...b, confirmedAt: null, createdAt: now })).toEqual(at(30));
    expect(payDeadline({ ...b, payBy: at(1440) })).toEqual(at(1440));
    expect(payDeadline({ ...b, paymentStatus: "FAILED" })).toEqual(at(30));
    for (const x of [{ status: "PENDING" }, { status: "CANCELLED" }, { paymentMethod: "CASH" }, { paymentStatus: "PAID" }, { paymentStatus: "REFUNDED" }]) expect(payDeadline({ ...b, ...x })).toBeNull();
  });

  it("Zahlungsarten", () => {
    expect(guestPayChoices({ guestOnline: true, guestOnsite: true }, true)).toEqual(["ONLINE", "CASH"]);
    expect(guestPayChoices({ guestOnline: true, guestOnsite: true }, false)).toEqual(["CASH"]);
    expect(guestPayChoices({ guestOnline: true, guestOnsite: false }, false)).toEqual([]);
  });

  it("Kontakt: Name und gültige E-Mail sind Pflicht, die Adresse wird vereinheitlicht", () => {
    expect(guestContactSchema.safeParse({ name: "", email: "a@b.ch", phone: "" }).success).toBe(false);
    expect(guestContactSchema.safeParse({ name: "Rita", email: "nein", phone: "" }).success).toBe(false);
    expect(guestContactSchema.parse({ name: "Rita Muster", email: "Rita@Example.org", phone: "" })).toMatchObject({ name: "Rita Muster", email: "rita@example.org" });
  });
});
