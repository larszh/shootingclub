/**
 * Zusatz-Wörterbuch «club» (ab Welle G): Anmeldung ohne Konto, Warteliste, Umfragen, Gruppen und Cup, Startassistent, Papierkorb, Rückerstattung, Teilzahlungen.
 * Aufbau: pro Schlüssel ein Tupel [de, fr, it, en] in den Teil-Dateien unter ./club/.
 * Mehrzahl über `<basis>.one`/`<basis>.other` (Platzhalter {n}).
 */
import type { Rows } from "./admin2/row";
import { frSpacing } from "./admin2";
import cancel from "./club/cancel";
import feeRules from "./club/fee-rules";
import passkeys from "./club/passkeys";
import guestPayments from "./club/guest-payments";
import guestBookings from "./club/guest-bookings";
import guests from "./club/guests";
import polls from "./club/polls";
import contests from "./club/contests";
import hub from "./club/hub";
import assembly from "./club/assembly";
import feedback from "./club/feedback";
import memberRsvp from "./club/member-rsvp";
import newMember from "./club/new-member";
import setup from "./club/setup";
import waitlist from "./club/waitlist";
import trash from "./club/trash";
import refunds from "./club/refunds";
import partPayments from "./club/part-payments";

const ROWS: Rows = { ...guests, ...polls, ...contests, ...setup, ...hub, ...waitlist, ...trash, ...refunds, ...partPayments, ...cancel, ...feeRules, ...passkeys, ...guestPayments, ...guestBookings, ...newMember, ...memberRsvp, ...feedback, ...assembly };
const pick = (i: 0 | 1 | 2 | 3, map: (s: string) => string = (s) => s) => Object.fromEntries(Object.entries(ROWS).map(([k, row]) => [k, map(row[i])]));

/** Französisch: Vor ? ! ; : gehört ein Leerzeichen, auch wenn es im Tupel fehlt; frSpacing() macht es schmal. */
const frText = (s: string) => frSpacing(s.replace(/(\S)([?!;:])(?=\s|$)/g, "$1 $2"));

const dict = { de: pick(0), fr: pick(1, frText), it: pick(2), en: pick(3) };
export default dict;
