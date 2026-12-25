import type { Metadata } from "next";
import { getRequestLocale, getT } from "@/lib/i18n";
import { Award, Blocks, BookOpenCheck, Bot, Boxes, CalendarDays, ClipboardList, Clock, Code2, Coffee, CreditCard, FileInput, FileText, FileUp, FolderOpen, Handshake, HandHelping, History, Home, Landmark, ListChecks, Mail, Megaphone, Package, Palette, Server, Settings2, Shield, SquarePen, Trophy, Tv, UserPlus, Users, Wallet } from "lucide-react";
import { requirePermission } from "@/lib/tenant";
import { MODULES } from "@/lib/modules";
import { db } from "@/lib/db";
import { accessStatusWhere } from "@/lib/membership-access";
import { PageHeader, SectionTitle } from "@/components/ui";
import { MenuCard, MenuRow } from "@/components/menu-list";
import { JoinCodeCard } from "./forms";
import { loadSetupSteps } from "@/modules/setup/queries";
import { setupProgress } from "@/modules/setup/steps";
import { TwoFactorHint } from "../me/security/hint";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("adm1.home.title") };
}

/** Einstiegsseite der Verwaltung: nur Links, gruppiert. Formulare haben eigene Seiten. */
export default async function AdminPage() {
  const ctx = await requirePermission("tenant.manage");
  const locale = await getRequestLocale();
  const t = getT(locale);
  const canApprove = ctx.can("members.approve");
  const [tenant, steps, pendingRequests] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: ctx.tenant.id }, include: { _count: { select: { memberships: { where: { status: accessStatusWhere() } } } } } }),
    loadSetupSteps(ctx),
    canApprove ? db.membership.count({ where: { tenantId: ctx.tenant.id, status: "PENDING", user: { deletedAt: null } } }) : Promise.resolve(0),
  ]);
  const base = process.env.APP_URL ?? "";
  const setup = setupProgress(steps);
  const on = (...m: Parameters<typeof ctx.hasModule>[0][]) => m.some((k) => ctx.hasModule(k));
  const modulesOn = MODULES.filter((m) => m.status === "ready" && ctx.hasModule(m.key)).length;

  return (
    <div>
      <PageHeader title={t("adm1.home.title")} subtitle={tenant.name} back={{ href: "/me", label: t("adm1.home.more") }} />
      <TwoFactorHint className="mb-4" />

      <MenuCard>
        {setup.complete ? null : <MenuRow href="/admin/setup" icon={<ListChecks />} label={t("club.setup.title")} value={t("club.setup.adminHint", { done: setup.done, total: setup.total })} />}
        <MenuRow href="/admin/modules" icon={<Blocks />} label={t("adm1.home.modules")} hint={t("club.hub.modulesHint")} value={modulesOn} />
        <MenuRow href="/admin/branding" icon={<Palette />} label={t("adm1.home.branding")} hint={t("club.hub.brandingHint")} />
        <MenuRow href="/admin/club" icon={<SquarePen />} label={t("adm1.home.masterData")} hint={t("club.hub.clubHint")} />
      </MenuCard>

      <SectionTitle>{t("club.hub.group.members")}</SectionTitle>
      <JoinCodeCard locale={locale} code={tenant.joinCode} link={`${base}/register?code=${tenant.joinCode}`} />
      <div className="mt-2.5">
        <MenuCard>
          <MenuRow href="/admin/members" icon={<Users />} label={t("adm1.home.membersRoles")} value={tenant._count.memberships} />
          {canApprove ? (
            <MenuRow href="/admin/members/requests" icon={<UserPlus />} label={t("adm1.home.requests")} hint={t(tenant.joinApproval ? "adm1.home.approvalOn" : "adm1.home.approvalOff")}
              value={pendingRequests || undefined} />
          ) : null}
          {ctx.can("members.manage") ? (
            <>
              <MenuRow href="/admin/members/invitations" icon={<Mail />} label={t("adm1.home.inviteTile")} />
              <MenuRow href="/admin/members/import" icon={<FileUp />} label={t("adm1.home.import")} />
              <MenuRow href="/admin/members/households" icon={<Home />} label={t("adm1.home.households")} />
            </>
          ) : null}
          {ctx.can("qualifications.manage") ? <MenuRow href="/admin/qualifications" icon={<Award />} label={t("adm1.home.qualifications")} hint={t("adm1.home.qualificationsHint")} /> : null}
        </MenuCard>
      </div>

      <SectionTitle>{t("club.hub.group.operations")}</SectionTitle>
      <MenuCard>
        {on("events") ? <MenuRow href="/admin/events" icon={<Megaphone />} label={t("adm1.home.events")} /> : null}
        {on("bookings") ? (
          <>
            <MenuRow href="/admin/bookings" icon={<CalendarDays />} label={t("adm1.home.bookings")} />
            <MenuRow href="/admin/bookings/partners" icon={<Handshake />} label={t("adm1.home.partners")} hint={t("adm1.home.partnersHint")} />
          </>
        ) : null}
        {on("shifts") && ctx.can("shifts.manage") ? (
          <>
            <MenuRow href="/admin/shifts" icon={<HandHelping />} label={t("adm1.home.shifts")} />
            <MenuRow href="/admin/shifts/settings" icon={<Settings2 />} label={t("adm1.home.shiftSettings")} />
          </>
        ) : null}
        {on("range") && ctx.can("range.manage") ? (
          <>
            <MenuRow href="/admin/range" icon={<Settings2 />} label={t("adm1.home.range")} hint={t("adm1.home.rangeOverview")} />
            <MenuRow href="/admin/range/rules" icon={<ClipboardList />} label={t("adm1.home.rangeRules")} />
            <MenuRow href="/admin/range/times" icon={<Clock />} label={t("adm1.home.rangeTimes")} />
          </>
        ) : null}
        {on("weapons") && ctx.can("weapons.manage") ? <MenuRow href="/admin/weapons/settings" icon={<Shield />} label={t("adm1.home.weapons")} hint={t("adm1.home.weaponsHint")} /> : null}
        {on("championship") && ctx.can("championship.manage") ? <MenuRow href="/championship" icon={<Trophy />} label={t("adm1.home.championship")} /> : null}
        {on("scores") && (ctx.can("match.viewAll") || ctx.can("events.manage")) ? <MenuRow href="/admin/live" icon={<Tv />} label={t("adm1.home.live")} hint={t("adm1.home.liveHint")} /> : null}
        {on("scores") && (ctx.can("match.viewAll") || ctx.can("tenant.programs.manage")) ? <MenuRow href="/scores/import" icon={<FileInput />} label={t("adm1.home.scoreImport")} hint="Meyton, SIUS, ShotMarker, CSV" /> : null}
        {on("files") ? <MenuRow href="/admin/files" icon={<FolderOpen />} label={t("adm1.home.files")} /> : null}
        <MenuRow href="/admin/embed" icon={<Code2 />} label={t("adm1.home.embed")} hint={t("adm1.home.embedHint")} />
        <MenuRow href="/admin/association" icon={<Landmark />} label={t("adm1.home.association")} hint={t("adm1.home.associationHint")} />
      </MenuCard>

      {on("billing", "bookings", "ammo", "kiosk") || ctx.can("accounting.export") ? (
        <>
          <SectionTitle>{t("club.hub.group.money")}</SectionTitle>
          <MenuCard>
            {on("billing") ? <MenuRow href="/admin/billing" icon={<CreditCard />} label={t("adm1.home.billing")} /> : null}
            {on("billing", "bookings", "ammo") ? <MenuRow href="/admin/payments" icon={<Wallet />} label={t("adm1.home.payments")} /> : null}
            {on("ammo") ? <MenuRow href="/admin/ammo" icon={<Package />} label={t("adm1.home.ammo")} /> : null}
            {on("ammo") && ctx.can("ammo.manage") ? <MenuRow href="/admin/ammo/stock" icon={<Boxes />} label={t("adm1.home.ammoStock")} hint={t("adm1.home.ammoStockHint")} /> : null}
            {on("kiosk") && ctx.can("kiosk.manage") ? <MenuRow href="/admin/kiosk" icon={<Coffee />} label={t("adm1.home.kiosk")} hint={t("adm1.home.kioskHint")} /> : null}
            {ctx.can("accounting.export") ? <MenuRow href="/admin/accounting" icon={<BookOpenCheck />} label={t("adm1.home.accounting")} hint={t("adm1.home.accountingHint")} /> : null}
          </MenuCard>
        </>
      ) : null}

      <SectionTitle>{t("club.hub.group.more")}</SectionTitle>
      <MenuCard>
        <MenuRow href="/admin/reports" icon={<FileText />} label={t("misc.nav.adminReports")} hint={t("misc.nav.adminReportsHint")} />
        {ctx.can("audit.view") ? <MenuRow href="/admin/audit" icon={<History />} label={t("adm1.home.audit")} hint={t("adm1.home.auditHint")} /> : null}
        {ctx.can("ai.manage") ? <MenuRow href="/admin/ai" icon={<Bot />} label={t("misc.nav.adminAi")} hint={t("misc.nav.adminAiHint")} /> : null}
        {setup.complete ? <MenuRow href="/admin/setup" icon={<ListChecks />} label={t("club.setup.title")} value={t("club.setup.adminHint", { done: setup.done, total: setup.total })} /> : null}
        {ctx.user.isSuperAdmin ? <MenuRow href="/super/system" icon={<Server />} label={t("adm1.home.system")} hint="Super-Admin" /> : null}
      </MenuCard>
    </div>
  );
}
