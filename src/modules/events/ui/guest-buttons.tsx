"use client";

import { Link2Off, UserMinus, UserPlus2 } from "lucide-react";
import { ActionButton } from "@/components/ui/action-button";
import { useT } from "@/components/locale";
import { cancelGuestAction, removeClubGuestAction, setPublicSignupAction } from "../public-actions";

export function CancelGuestButton({ manageToken, waiting = false }: { manageToken: string; waiting?: boolean }) {
  const t = useT();
  return (
    <ActionButton variant="secondary" className="w-full text-danger" action={() => cancelGuestAction(manageToken)} refresh
      confirm={{ title: t(waiting ? "club.wait.leaveAsk" : "club.guest.cancelAsk"), message: t(waiting ? "club.wait.leaveAskText" : "club.guest.cancelAskText"), tone: "danger", confirmLabel: t(waiting ? "club.wait.leave" : "club.guest.cancel"), cancelLabel: t("misc.events.back") }}>
      <UserMinus className="h-4 w-4" aria-hidden /> {t(waiting ? "club.wait.leave" : "club.guest.cancel")}
    </ActionButton>
  );
}

export function RemoveGuestButton({ guestId, name }: { guestId: string; name: string }) {
  const t = useT();
  return (
    <ActionButton variant="ghost" className="w-11 shrink-0 px-0" aria-label={t("club.guest.admin.removeAria", { name })} action={() => removeClubGuestAction(guestId)} refresh
      confirm={{ title: t("club.guest.admin.removeAsk", { name }), message: t("club.guest.admin.removeAskText"), tone: "danger", confirmLabel: t("club.guest.admin.remove"), cancelLabel: t("misc.events.back") }}>
      <UserMinus className="h-4 w-4" aria-hidden />
    </ActionButton>
  );
}

export function PublicSignupSwitch({ eventId, on }: { eventId: string; on: boolean }) {
  const t = useT();
  return on ? (
    <ActionButton variant="ghost" action={() => setPublicSignupAction(eventId, false)} refresh
      confirm={{ title: t("club.guest.admin.offAsk"), message: t("club.guest.admin.offAskText"), confirmLabel: t("club.guest.admin.off"), cancelLabel: t("misc.events.back") }}>
      <Link2Off className="h-4 w-4" aria-hidden /> {t("club.guest.admin.off")}
    </ActionButton>
  ) : (
    <ActionButton variant="secondary" action={() => setPublicSignupAction(eventId, true)} refresh>
      <UserPlus2 className="h-4 w-4" aria-hidden /> {t("club.guest.admin.on")}
    </ActionButton>
  );
}
