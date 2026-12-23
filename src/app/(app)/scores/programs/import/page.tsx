import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getRequestLocale, getT } from "@/lib/i18n";
import { requireModule } from "@/lib/tenant";
import { ProgramImport } from "./program-import";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("exchange.prog.title") };
}

export default async function ProgramImportPage() {
  const ctx = await requireModule("scores");
  if (!ctx.can("tenant.programs.manage")) redirect("/?denied=1");
  const t = getT(await getRequestLocale());
  return (
    <div>
      <PageHeader title={t("exchange.prog.title")} subtitle={t("exchange.prog.subtitle")} back={{ href: "/scores/programs", label: t("exchange.prog.back") }} />
      <ProgramImport />
    </div>
  );
}
