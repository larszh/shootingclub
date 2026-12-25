"use client";

import { CreditCard, XCircle } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { useT } from "@/components/locale";
import { cancelGuestBookingAction, payGuestBookingAction } from "../public-actions";

export function PayGuestBookingButton({ manageToken }: { manageToken: string }) {
  const t = useT();
  return (
    <ActionButton size="lg" className="w-full" action={() => payGuestBookingAction(manageToken)} pendingText={t("club.gpay.starting")}>
      <CreditCard className="h-5 w-5" aria-hidden /> {t("club.gpay.pay")}
    </ActionButton>
  );
}

/** `text`: was mit dem Termin und schon Bezahltem passiert. */
export function CancelGuestBookingButton({ manageToken, text }: { manageToken: string; text: string }) {
  const t = useT();
  return (
    <ActionButton variant="secondary" className="w-full text-danger" action={() => cancelGuestBookingAction(manageToken)} refresh
      confirm={{ title: t("bookings.cancel.confirm"), message: text, tone: "danger", confirmLabel: t("bookings.cancel.button"), cancelLabel: t("misc.events.back") }}>
      <XCircle className="h-4 w-4" aria-hidden /> {t("bookings.cancel.button")}
    </ActionButton>
  );
}
