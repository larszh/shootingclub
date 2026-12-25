import { NextResponse } from "next/server";
import { serveStoredImage } from "@/app/api/avatars/serve";
import { findPublicBooking } from "@/modules/bookings/public-service";

export const dynamic = "force-dynamic";

/** Vereinslogo für die öffentliche Reservationsseite (nur mit gültigem Link). */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const p = await findPublicBooking((await params).token);
  if (!p?.tenant.logoPath) return new NextResponse("Not found", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  const res = await serveStoredImage(req, p.tenant.logoPath);
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}
