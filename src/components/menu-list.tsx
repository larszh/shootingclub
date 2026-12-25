import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui";

/** Liste von Menüzeilen in einer Karte («Mehr», «Einstellungen»). Leere Einträge (null/false) fallen weg. */
export function MenuCard({ children }: { children: React.ReactNode }) {
  return <Card className="animate-rise divide-y divide-line overflow-hidden">{children}</Card>;
}

export function MenuRow({ href, icon, label, hint, value }: { href: string; icon: React.ReactNode; label: string; hint?: string; /** kurze Angabe rechts, z.B. eine Zahl */ value?: string | number }) {
  return (
    <Link href={href} className="flex min-h-13 items-center gap-3 px-4 py-2 hover:bg-surface-2 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
      <span className="text-ink-2 [&>svg]:h-5 [&>svg]:w-5" aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint ? <span className="block text-xs text-ink-3">{hint}</span> : null}
      </span>
      {value !== undefined ? <span className="shrink-0 text-sm tabular-nums text-ink-3">{value}</span> : null}
      <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
    </Link>
  );
}
