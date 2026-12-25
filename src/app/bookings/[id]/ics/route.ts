import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getAppContext } from "@/lib/tenant";
import { bookerName } from "@/modules/bookings/guest";
import { bookingIcsResponse } from "@/modules/bookings/ics";
import { formatDuration, BOOKING_STATUS } from "@/modules/bookings/types";
import { personsSuffix } from "@/modules/bookings/pricing";
import { bookingAccess } from "@/modules/sharing/logic";

export const dynamic = "force-dynamic";

/** Einzelne Reservation als .ics-Datei (für Besitzer und Verwaltung). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Nicht angemeldet", { status: 401 });
  const ctx = await getAppContext();
  if (!ctx.tenant) return new NextResponse("Nicht gefunden", { status: 404 });
  const { id } = await params;
  if (!id || id.length > 40) return new NextResponse("Nicht gefunden", { status: 404 });
  const b = await db.booking.findUnique({ where: { id }, include: { resource: { select: { name: true } }, tenant: { select: { name: true, city: true } }, user: { select: { name: true } } } });
  // Besitzer und Verwaltung des Eigentümers; bei Partnerbuchungen zusätzlich nur das buchende Mitglied.
  // Partnermitglieder (guest) behalten den Zugriff, auch wenn ihr eigener Verein das Modul ausschaltet.
  const access = b ? bookingAccess(b, { userId: user.id, activeTenantId: ctx.tenant.id, canManageActive: ctx.can("tenant.manage") }) : null;
  if (!b || !access || (access !== "guest" && !ctx.hasModule("bookings"))) return new NextResponse("Nicht gefunden", { status: 404 });

  const appUrl = (process.env.APP_URL ?? "https://standchef.ch").replace(/\/$/, "");
  const description = [
    [b.resource.name, formatDuration(b.durationMinutes), personsSuffix(b)].filter(Boolean).join(" · "),
    b.userId !== user.id ? `Gebucht für ${bookerName(b)}` : null,
    `Status: ${BOOKING_STATUS[b.status]?.label ?? b.status}`,
    b.note ? `Bemerkung: ${b.note}` : null,
    `${appUrl}/bookings/${b.id}`,
  ].filter(Boolean).join("\n");
  return bookingIcsResponse(b, { description, url: `${appUrl}/bookings/${b.id}`, cancelledPrefix: "Abgesagt: " });
}
