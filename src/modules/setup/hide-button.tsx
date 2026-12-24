"use client";

import { ActionButton } from "@/components/ui/action-button";
import { useT } from "@/components/locale";
import { setSetupHiddenAction } from "./actions";

export function SetupHideButton({ hidden, className }: { hidden: boolean; className?: string }) {
  const t = useT();
  return <ActionButton variant="ghost" className={className} action={() => setSetupHiddenAction(!hidden)} refresh>{t(hidden ? "club.setup.show" : "club.setup.hide")}</ActionButton>;
}
