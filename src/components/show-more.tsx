import Link from "next/link";
import { buttonClasses } from "@/components/ui";
import { getT, type Locale } from "@/lib/i18n/core";

/**
 * Knopf unter langen Listen. Ein normaler Link: die Seite zeigt danach mehr Einträge, bleibt an der
 * gleichen Stelle, und «Zurück» führt weiterhin zur vorherigen Seite.
 * `remaining`: wie viele noch kommen (weglassen, wenn unbekannt).
 */
export function ShowMore({ href, remaining, locale }: { href: string; remaining?: number; locale: Locale }) {
  const t = getT(locale);
  if (remaining !== undefined && remaining <= 0) return null;
  return (
    <div className="mt-3 flex justify-center">
      <Link href={href} replace scroll={false} prefetch={false} className={buttonClasses("secondary", "md")}>
        {remaining === undefined ? t("club.hub.showMore") : t("club.hub.showMoreOf", { n: remaining })}
      </Link>
    </div>
  );
}
