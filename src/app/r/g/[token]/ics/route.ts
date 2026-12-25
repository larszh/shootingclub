import { appUrl } from "@/lib/mail";
import { getRequestLocale, getT } from "@/lib/i18n";
import { guestBookingPath } from "@/modules/bookings/guest";
import { bookingStatusView } from "@/modules/bookings/i18n";
import { bookingIcsResponse } from "@/modules/bookings/ics";
import { personsSuffix } from "@/modules/bookings/pricing";
import { findGuestBooking } from "@/modules/bookings/public-service";
import { formatDuration } from "@/modules/bookings/types";

export const dynamic = "force-dynamic";

/** Eigene Reservation ohne Konto als Kalenderdatei (Zugang über den persönlichen Link). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = await findGuestBooking(token);
  if (!b) return new Response("Not found", { status: 404 });
  const t = getT(await getRequestLocale());
  const url = appUrl(guestBookingPath(token));
  const description = [[formatDuration(b.durationMinutes, t), personsSuffix(b, t)].filter(Boolean).join(" · "), bookingStatusView(b.status, t).label, url].join("\n");
  return bookingIcsResponse(b, { description, url, cancelledPrefix: `${bookingStatusView("CANCELLED", t).label}: ` });
}
