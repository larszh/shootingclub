import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/tenant";
import { db } from "@/lib/db";
import { todayZurich } from "@/lib/time";
import { formatMoneyLocale } from "@/lib/i18n/core";
import { getRequestLocale, getT } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { highestMemberNumber } from "@/modules/members/create-service";
import { NewMemberForm } from "./form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.newmem.title") };
}

/** Ein einzelnes Mitglied von Hand erfassen, auch ohne E-Mail. */
export default async function NewMemberPage() {
  const ctx = await requirePermission("members.manage");
  const locale = await getRequestLocale();
  const t = getT(locale);
  const [categories, lastNumber] = await Promise.all([
    db.feeCategory.findMany({ where: { tenantId: ctx.tenant.id, isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, amountCents: true } }),
    highestMemberNumber(ctx.tenant.id),
  ]);
  return (
    <div>
      <PageHeader title={t("club.newmem.title")} subtitle={t("club.newmem.subtitle")} back={{ href: "/admin/members", label: t("adm1.members.title") }} />
      <NewMemberForm today={todayZurich()} lastNumber={lastNumber} categories={categories.map((c) => ({ id: c.id, label: `${c.name} (${formatMoneyLocale(c.amountCents, locale)})` }))} />
      <p className="mt-4 px-1 text-sm text-ink-3">
        {t("club.newmem.many")}{" "}
        <Link href="/admin/members/import" className="font-medium underline underline-offset-2">{t("club.newmem.toImport")}</Link>
      </p>
    </div>
  );
}
