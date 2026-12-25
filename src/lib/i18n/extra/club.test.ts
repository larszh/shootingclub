import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getT } from "../core";
import dict from "./club";
import contests from "./club/contests";
import cancel from "./club/cancel";
import feeRules from "./club/fee-rules";
import passkeys from "./club/passkeys";
import guestPayments from "./club/guest-payments";
import guestBookings from "./club/guest-bookings";
import hub from "./club/hub";
import guests from "./club/guests";
import polls from "./club/polls";
import partPayments from "./club/part-payments";
import refunds from "./club/refunds";
import assembly from "./club/assembly";
import feedback from "./club/feedback";
import memberRsvp from "./club/member-rsvp";
import newMember from "./club/new-member";
import setup from "./club/setup";
import trash from "./club/trash";
import waitlist from "./club/waitlist";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("Wörterbuch «club»", () => {
  const keys = Object.keys(dict.de);

  it("Teile überschneiden sich nicht, alle Sprachen haben dieselben Schlüssel und Platzhalter", () => {
    expect(keys.length).toBe([guests, polls, contests, setup, hub, waitlist, trash, refunds, partPayments, cancel, feeRules, passkeys, guestPayments, guestBookings, newMember, memberRsvp, feedback, assembly].reduce((a, p) => a + Object.keys(p).length, 0));
    expect(keys.filter((k) => !k.startsWith("club."))).toEqual([]);
    for (const l of ["fr", "it", "en"] as const) {
      expect(keys.filter((k) => !dict[l][k]?.trim())).toEqual([]);
      expect(keys.filter((k) => JSON.stringify(placeholders(dict[l][k]!)) !== JSON.stringify(placeholders(dict.de[k]!)))).toEqual([]);
    }
    expect(keys.filter((k) => k.endsWith(".one") && !(k.replace(/\.one$/, ".other") in dict.de))).toEqual([]);
  });

  it("Typografie: kein ß, keine Gedankenstriche im Text, französische Leerzeichen, englische Anführungszeichen", () => {
    for (const l of ["de", "fr", "it", "en"] as const) expect(keys.filter((k) => /ß|—| – /.test(dict[l][k]!))).toEqual([]);
    expect(keys.filter((k) => /«(?!\u202f)|(?<!\u202f)»| [?!;:](?=\s|$)|[^\u202f\u00a0][?!;](?=\s|$)/.test(dict.fr[k]!))).toEqual([]);
    expect(keys.filter((k) => /[«»]/.test(dict.en[k]!))).toEqual([]);
  });

  it("ist im Übersetzer eingebunden (core.ts)", () => {
    expect(getT("it")("club.poll.title")).toBe("Sondaggi");
  });

  it("alle im Code verwendeten Schlüssel existieren", () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? (n === "generated" || n === "extra" ? [] : walk(p)) : /\.tsx?$/.test(n) && !n.includes(".test.") ? [p] : [];
    });
    const missing = new Set<string>();
    for (const f of walk(join(__dirname, "../../.."))) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/["'`](club\.[a-zA-Z0-9_.]*[a-zA-Z0-9])["'`]/g)) if (!(m[1]! in dict.de) && !(`${m[1]}.one` in dict.de)) missing.add(`${f}: ${m[1]}`);
      // Zusammengesetzte Schlüssel: Der feste Anfang muss vorkommen
      for (const m of src.matchAll(/`(club\.[a-zA-Z0-9_.]+\.)\$\{/g)) if (!keys.some((k) => k.startsWith(m[1]!))) missing.add(`${f}: ${m[1]}…`);
    }
    expect([...missing]).toEqual([]);
  });
});
