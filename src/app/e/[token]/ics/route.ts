import { NextResponse } from "next/server";
import { appUrl } from "@/lib/mail";
import { buildIcs, icsHeaders } from "@/modules/events/ics";
import { findPublicEvent } from "@/modules/events/public-service";
import { publicSignupPath } from "@/modules/events/public";

export const dynamic = "force-dynamic";

/** Kalendereintrag zum öffentlichen Anlass (ohne Konto). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const e = await findPublicEvent(token);
  if (!e) return new NextResponse("Not found", { status: 404 });
  const ics = buildIcs({
    name: e.tenant.name,
    events: [{
      uid: `event-${e.id}@standchef`, summary: e.title, description: e.description, location: e.location, url: appUrl(publicSignupPath(token)),
      startsAt: e.startsAt, endsAt: e.endsAt, allDay: e.allDay, status: e.isCancelled ? "CANCELLED" : "CONFIRMED", stamp: e.updatedAt, created: e.createdAt,
    }],
  });
  return new NextResponse(ics, { headers: { ...icsHeaders("anlass.ics", true), "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
