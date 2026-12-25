"use client";

import { ActionButton } from "@/components/ui/action-button";
import { resolveErrorAction } from "@/modules/feedback/actions";

export function ResolveButton({ id, children }: { id: string; children: React.ReactNode }) {
  return <ActionButton variant="ghost" className="-ml-4 mt-1" action={() => resolveErrorAction(id)} refresh>{children}</ActionButton>;
}
