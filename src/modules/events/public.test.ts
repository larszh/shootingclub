import { describe, expect, it } from "vitest";
import { canCancelGuest, clubGuestSchema, freeSeats, guestSignupSchema, isTokenLike, publicEventState, relevantChange, retentionCutoff } from "./public";

const now = new Date("2027-01-10T12:00:00Z");
const ev = { publicSignup: true, rsvpEnabled: true, isCancelled: false, startsAt: new Date("2027-01-12T12:00:00Z"), rsvpDeadline: null };

describe("Anmeldung ohne Konto", () => {
  it("Zustand der öffentlichen Seite", () => {
    expect(publicEventState(ev, null, now)).toBe("open");
    expect(publicEventState(ev, 0, now)).toBe("full");
    expect(publicEventState({ ...ev, publicSignup: false }, null, now)).toBe("off");
    expect(publicEventState({ ...ev, rsvpEnabled: false }, null, now)).toBe("off");
    expect(publicEventState({ ...ev, isCancelled: true, publicSignup: false }, null, now)).toBe("cancelled");
    expect(publicEventState({ ...ev, startsAt: now }, null, now)).toBe("started");
    expect(publicEventState({ ...ev, rsvpDeadline: new Date("2027-01-09T12:00:00Z") }, 5, now)).toBe("deadline");
  });
  it("Plätze", () => {
    expect(freeSeats(null, 99)).toBeNull();
    expect(freeSeats(10, 12)).toBe(0);
  });
  it("abmelden bis zum Beginn, auch nach der Frist", () => {
    expect(canCancelGuest(ev, now)).toBe(true);
    expect(canCancelGuest({ ...ev, startsAt: now }, now)).toBe(false);
  });
  it("prüft die Eingaben und vereinheitlicht die Adresse", () => {
    expect(guestSignupSchema.parse({ name: " Rita Muster ", email: " Rita@Example.CH ", phone: "", persons: "2", note: "" })).toEqual({ name: "Rita Muster", email: "rita@example.ch", phone: undefined, persons: 2, note: undefined });
    const bad = guestSignupSchema.safeParse({ name: "R", email: "x", phone: "abc", persons: "11", note: "" });
    expect(bad.success ? [] : bad.error.issues.map((i) => i.message)).toEqual(["club.guest.v.name", "club.guest.v.phone", "club.guest.v.persons", "club.guest.v.email"]);
    expect(clubGuestSchema.parse({ name: "Rita", email: "", persons: 1 }).email).toBeUndefined();
  });
  it("keine Links im Namen (steht in der Mail an fremde Adressen)", () => {
    const ok = (name: string) => clubGuestSchema.safeParse({ name, email: "", persons: 1 }).success;
    expect(["Dr.med. J.-P. Müller", "D’Angelo Rita"].map(ok)).toEqual([true, true]);
    expect(["https://boese.example", "Gratis www.boese.example", "a@b.ch"].map(ok)).toEqual([false, false, false]);
  });
  it("Tokens", () => {
    expect(isTokenLike("abcDEF-_1234")).toBe(true);
    expect(["kurz", "a".repeat(65), "abc/def/ghijkl", null].some(isTokenLike)).toBe(false);
  });
  it("nur Zeit und Ort lösen eine Mitteilung aus", () => {
    const a = { startsAt: now, endsAt: null, allDay: false, location: null };
    expect(relevantChange(a, { ...a, startsAt: new Date(now), location: " " })).toBe(false);
    expect(relevantChange(a, { ...a, location: "Stand 2" })).toBe(true);
    expect(relevantChange(a, { ...a, endsAt: now })).toBe(true);
  });
  it("Aufbewahrung 90 Tage", () => expect(retentionCutoff(now).toISOString()).toBe("2026-10-12T12:00:00.000Z"));
});
