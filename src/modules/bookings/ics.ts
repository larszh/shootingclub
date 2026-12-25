import { slugify } from "@/lib/utils";

function icsDate(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsText(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Zeilen nach RFC 5545 auf 75 Oktette falten. */
function fold(line: string) {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const len = Buffer.byteLength(ch, "utf8");
    if (size + len > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += len;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

type IcsBooking = {
  id: string; startsAt: Date; endsAt: Date; updatedAt: Date; status: string;
  resource: { name: string }; tenant: { name: string; city: string | null };
};

/** Reservation als Kalenderdatei. `cancelledPrefix`: z.B. «Abgesagt: ». */
export function bookingIcsResponse(b: IcsBooking, o: { description: string; url: string; cancelledPrefix: string }): Response {
  const cancelled = b.status === "CANCELLED" || b.status === "REJECTED";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Standchef//Reservationen//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:booking-${b.id}@standchef.ch`,
    `DTSTAMP:${icsDate(b.updatedAt)}`,
    `LAST-MODIFIED:${icsDate(b.updatedAt)}`,
    `DTSTART:${icsDate(b.startsAt)}`,
    `DTEND:${icsDate(b.endsAt)}`,
    `SUMMARY:${icsText(`${cancelled ? o.cancelledPrefix : ""}${b.resource.name} (${b.tenant.name})`)}`,
    `LOCATION:${icsText([b.resource.name, b.tenant.name, b.tenant.city].filter(Boolean).join(", "))}`,
    `DESCRIPTION:${icsText(o.description)}`,
    `URL:${o.url}`,
    `STATUS:${cancelled ? "CANCELLED" : b.status === "PENDING" ? "TENTATIVE" : "CONFIRMED"}`,
    ...(cancelled ? [] : ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(b.resource.name)}`, "TRIGGER:-PT1H", "END:VALARM"]),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const filename = `reservation-${slugify(b.resource.name) || "termin"}-${b.startsAt.toISOString().slice(0, 10)}.ics`;
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
