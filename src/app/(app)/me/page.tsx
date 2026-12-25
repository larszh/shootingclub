import type { Metadata } from "next";
import Link from "next/link";
import { Bell, BookUser, CalendarDays, ChevronRight, CreditCard, FileUp, FolderOpen, History, Home, KeyRound, LogOut, Mail, Megaphone, MessageCircle, Package, Server, Settings, Shield, ShieldCheck, Target, Users, BarChart3, Wallet, BadgeCheck, Trophy, Tv, DoorOpen, HandHelping, GraduationCap, Award, Boxes, Clock, Coffee, FileInput, BookOpenCheck, Landmark, UserPlus, UserRound, Bot, FileText, Languages, LifeBuoy } from "lucide-react";
import { getAppContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { LogoutForm } from "@/components/logout-form";
import { Card, SectionTitle } from "@/components/ui";
import { Avatar, tenantLogoUrl } from "@/components/avatar";
import { getRequestLocale, getT, type TFunction } from "@/lib/i18n";
import { hasAssociationArea } from "@/modules/association/queries";
import { TenantSwitcher } from "./forms";
import { MenuRow } from "@/components/menu-list";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("shell.nav.more") };
}

/** Übersetzt einen Schlüssel mit Rückfall auf den Rohwert (z.B. unbekannte Rolle). */
function labelOr(t: TFunction, key: string, raw: string) {
  const v = t(key);
  return v === key ? raw : v;
}

export default async function MePage() {
  const ctx = await getAppContext();
  const locale = await getRequestLocale();
  const t = getT(locale);
  const roleLabel = (r: string) => labelOr(t, `role.${r}`, r);
  const canManage = ctx.tenant ? ctx.can("tenant.manage") : false;
  const canManageAmmo = ctx.tenant ? ctx.can("ammo.manage") : false;
  const canViewMembers = ctx.tenant ? ctx.can("members.view") : false;
  const canManageMembers = ctx.tenant ? ctx.can("members.manage") : false;
  const canAudit = ctx.tenant ? ctx.can("audit.view") : false;
  const paymentsOn = ctx.hasModule("billing") || ctx.hasModule("bookings") || ctx.hasModule("ammo");
  // Welle B: Schiessen und Verein (nur aktive Module und passende Rechte)
  const can = (p: Parameters<typeof ctx.can>[0]) => (ctx.tenant ? ctx.can(p) : false);
  const canLive = ctx.hasModule("scores") && (can("match.viewAll") || can("events.manage"));
  const canWeapons = ctx.hasModule("weapons") && can("weapons.loan");
  const canScoreImport = ctx.hasModule("scores") && (can("match.viewAll") || can("tenant.programs.manage"));
  const kioskOn = ctx.hasModule("kiosk");
  const shootingOn = ctx.hasModule("federal") || ctx.hasModule("championship") || canLive || canScoreImport;
  const clubOn = ctx.hasModule("range") || ctx.hasModule("shifts") || ctx.hasModule("courses") || canWeapons || kioskOn;
  // Welle C: Buchhaltung, Website-Widgets, Schützenstube, Partner-Anlagen
  const adminAccounting = can("accounting.export");
  const adminKiosk = kioskOn && can("kiosk.manage");
  const adminRange = ctx.hasModule("range") && can("range.manage");
  const adminShifts = ctx.hasModule("shifts") && can("shifts.manage");
  const adminQuali = can("qualifications.manage") || canViewMembers;
  const adminStock = ctx.hasModule("ammo") && canManageAmmo;
  // Welle D: Beitrittsanfragen, Verband
  const canApprove = can("members.approve");
  const canAiManage = can("ai.manage");
  const [pendingRequests, associationArea] = await Promise.all([
    canApprove && ctx.tenant ? db.membership.count({ where: { tenantId: ctx.tenant.id, status: "PENDING", user: { deletedAt: null } } }) : Promise.resolve(0),
    hasAssociationArea(ctx.user),
  ]);

  return (
    <div>
      <Link href="/me/profile" className="press animate-fade mb-5 -mx-2 flex items-center gap-4 rounded-card p-2 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent">
        <Avatar name={ctx.user.name} src={ctx.user.avatarUrl} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight leading-tight truncate">{ctx.user.name}</h1>
          <p className="text-ink-3 text-sm mt-0.5 truncate">{ctx.user.email}</p>
          <p className="mt-0.5 text-sm font-medium text-accent">{t("club.hub.profile")}</p>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-ink-3" aria-hidden />
      </Link>

      <SectionTitle>{t("shell.me.clubSection")}</SectionTitle>
      <TenantSwitcher
        activeId={ctx.tenant?.id ?? null}
        labels={{ join: t("shell.me.joinAnother"), help: t("shell.me.helpFaq"), offline: t("shell.me.offline") }}
        tenants={ctx.user.memberships.map((m) => ({ id: m.tenantId, name: m.tenant.name, role: roleLabel(m.role), logoUrl: tenantLogoUrl(m.tenant) }))}
      />

      {ctx.tenant ? (
        <>
          <SectionTitle>{ctx.tenant.name}</SectionTitle>
          <Card className="animate-rise divide-y divide-line overflow-hidden">
            {/* Alle Module, auch die, die mobil nicht in die Tableiste passen */}
            {ctx.hasModule("chat") ? <MenuRow href="/chat" icon={<MessageCircle />} label={t("shell.me.row.chat")} /> : null}
            {ctx.hasModule("events") ? <MenuRow href="/events" icon={<Megaphone />} label={t("shell.me.row.events")} /> : null}
            {ctx.hasModule("bookings") ? <MenuRow href="/bookings" icon={<CalendarDays />} label={t("shell.me.row.bookings")} /> : null}
            {ctx.hasModule("targets") ? <MenuRow href="/targets" icon={<Target />} label={t("shell.me.row.targets")} /> : null}
            {ctx.hasModule("files") ? <MenuRow href="/files" icon={<FolderOpen />} label={t("shell.me.row.files")} /> : null}
            {ctx.hasModule("ammo") ? <MenuRow href="/ammo" icon={<Package />} label={t("shell.me.row.ammo")} /> : null}
            {paymentsOn ? <MenuRow href="/payments" icon={<Wallet />} label={t("shell.me.row.payments")} /> : null}
            {ctx.hasModule("billing") ? <MenuRow href="/billing" icon={<CreditCard />} label={t("shell.me.row.billing")} /> : null}
            {ctx.hasModule("scores") ? <MenuRow href="/scores/stats" icon={<BarChart3 />} label={t("shell.me.row.stats")} /> : null}
            <MenuRow href="/members" icon={<BookUser />} label={t("shell.me.row.directory")} />
          </Card>
          {shootingOn ? (
            <>
              <SectionTitle>{t("shell.nav.group.shooting")}</SectionTitle>
              <Card className="animate-rise divide-y divide-line overflow-hidden">
                {ctx.hasModule("federal") ? <MenuRow href="/federal" icon={<BadgeCheck />} label={t("shell.me.row.federal")} hint={t("shell.me.hint.federal")} /> : null}
                {ctx.hasModule("championship") ? <MenuRow href="/championship" icon={<Trophy />} label={t("shell.me.row.championship")} /> : null}
                {canLive ? <MenuRow href="/admin/live" icon={<Tv />} label={t("shell.me.row.live")} hint={t("shell.me.hint.live")} /> : null}
                {canScoreImport ? <MenuRow href="/scores/import" icon={<FileInput />} label={t("shell.me.row.scoreImport")} hint={t("shell.me.hint.scoreImport")} /> : null}
              </Card>
            </>
          ) : null}
          {clubOn ? (
            <>
              <SectionTitle>{t("shell.nav.group.club")}</SectionTitle>
              <Card className="animate-rise divide-y divide-line overflow-hidden">
                {ctx.hasModule("range") ? <MenuRow href="/range" icon={<DoorOpen />} label={t("shell.me.row.range")} hint={t("shell.me.hint.range")} /> : null}
                {ctx.hasModule("shifts") ? <MenuRow href="/shifts" icon={<HandHelping />} label={t("shell.me.row.shifts")} hint={t("shell.me.hint.shifts")} /> : null}
                {ctx.hasModule("courses") ? <MenuRow href="/courses" icon={<GraduationCap />} label={t("shell.me.row.courses")} /> : null}
                {canWeapons ? <MenuRow href="/weapons" icon={<Shield />} label={t("shell.me.row.weapons")} /> : null}
                {kioskOn ? (
                  can("kiosk.sell")
                    ? <MenuRow href="/kiosk" icon={<Coffee />} label={t("shell.me.row.kiosk")} hint={t("shell.me.hint.kiosk")} />
                    : <MenuRow href="/kiosk/me" icon={<Coffee />} label={t("shell.me.row.kioskMe")} hint={t("shell.me.hint.kioskMe")} />
                ) : null}
              </Card>
            </>
          ) : null}
          {canManage || canAiManage || canManageAmmo || canViewMembers || canAudit || canApprove || adminRange || adminShifts || adminQuali || adminAccounting || adminKiosk ? (
            <>
              <SectionTitle>{t("shell.nav.group.admin")}</SectionTitle>
              <Card className="animate-rise divide-y divide-line overflow-hidden">
                {canManage ? <MenuRow href="/admin" icon={<Settings />} label={t("shell.me.row.admin")} /> : null}
                {canViewMembers ? <MenuRow href="/admin/members" icon={<Users />} label={t("shell.me.row.adminMembers")} /> : null}
                {canApprove ? <MenuRow href="/admin/members/requests" icon={<UserPlus />} label={t("shell.me.row.adminRequests")} hint={pendingRequests ? t("shell.me.hint.adminRequests", { n: pendingRequests }) : undefined} /> : null}
                {/* Wer die Einstellungen öffnen darf, findet alles Weitere dort. */}
                {canManage ? null : (
                  <>
                    {canManageMembers ? <MenuRow href="/admin/members/invitations" icon={<Mail />} label={t("shell.me.row.adminInvite")} /> : null}
                    {canManageMembers ? <MenuRow href="/admin/members/import" icon={<FileUp />} label={t("shell.me.row.adminImport")} /> : null}
                    {canManageMembers ? <MenuRow href="/admin/members/households" icon={<Home />} label={t("shell.me.row.adminHouseholds")} /> : null}
                    {canManageAmmo && ctx.hasModule("ammo") ? <MenuRow href="/admin/ammo" icon={<Package />} label={t("shell.me.row.adminAmmo")} /> : null}
                    {adminStock ? <MenuRow href="/admin/ammo/stock" icon={<Boxes />} label={t("shell.me.row.adminStock")} hint={t("shell.me.hint.adminStock")} /> : null}
                    {adminRange ? <MenuRow href="/admin/range" icon={<Clock />} label={t("shell.me.row.adminRange")} /> : null}
                    {adminShifts ? <MenuRow href="/admin/shifts" icon={<HandHelping />} label={t("shell.me.row.adminShifts")} /> : null}
                    {adminQuali ? <MenuRow href="/admin/qualifications" icon={<Award />} label={t("shell.me.row.adminQuali")} /> : null}
                    {adminKiosk ? <MenuRow href="/admin/kiosk" icon={<Coffee />} label={t("shell.me.row.adminKiosk")} hint={t("shell.me.hint.adminKiosk")} /> : null}
                    {adminAccounting ? <MenuRow href="/admin/accounting" icon={<BookOpenCheck />} label={t("shell.me.row.adminAccounting")} hint={t("shell.me.hint.adminAccounting")} /> : null}
                    {canAiManage ? <MenuRow href="/admin/ai" icon={<Bot />} label={t("misc.nav.adminAi")} hint={t("misc.nav.adminAiHint")} /> : null}
                    {canAudit ? <MenuRow href="/admin/audit" icon={<History />} label={t("shell.me.row.adminAudit")} /> : null}
                  </>
                )}
              </Card>
            </>
          ) : null}
        </>
      ) : null}

      {associationArea && !ctx.user.isSuperAdmin ? (
        <>
          <SectionTitle>{t("shell.me.row.associationArea")}</SectionTitle>
          <Card className="animate-rise divide-y divide-line overflow-hidden">
            <MenuRow href="/association" icon={<Landmark />} label={t("shell.me.row.associationArea")} hint={t("shell.me.hint.associationArea")} />
          </Card>
        </>
      ) : null}

      {ctx.user.isSuperAdmin ? (
        <>
          <SectionTitle>{t("shell.me.superAdmin")}</SectionTitle>
          <Card className="animate-rise divide-y divide-line overflow-hidden">
            <MenuRow href="/super" icon={<Shield />} label={t("shell.me.row.super")} />
            <MenuRow href="/super/associations" icon={<Landmark />} label={t("shell.me.row.superAssociations")} />
            <MenuRow href="/association" icon={<Landmark />} label={t("shell.me.row.associationArea")} hint={t("shell.me.hint.associationArea")} />
            <MenuRow href="/super/translations" icon={<Languages />} label={t("misc.nav.superTranslations")} />
            <MenuRow href="/super/ai" icon={<Bot />} label={t("misc.nav.superAi")} />
            <MenuRow href="/super/support" icon={<LifeBuoy />} label={t("misc.nav.superSupport")} />
            <MenuRow href="/super/system" icon={<Server />} label={t("shell.me.row.system")} />
          </Card>
        </>
      ) : null}

      <SectionTitle>{t("shell.me.account")}</SectionTitle>
      <Card className="animate-rise divide-y divide-line overflow-hidden">
        <MenuRow href="/me/profile" icon={<UserRound />} label={t("club.hub.profile")} hint={t("club.hub.profileHint")} />
        <MenuRow href="/me/security" icon={<ShieldCheck />} label={t("shell.me.row.security")} hint={t("shell.me.hint.security")} />
        <MenuRow href="/me/notifications" icon={<Bell />} label={t("shell.me.row.notifications")} />
        <MenuRow href="/me/privacy" icon={<KeyRound />} label={t("shell.me.row.privacy")} hint={t("shell.me.hint.privacy")} />
      </Card>

      <LogoutForm className="mt-8">
        <button type="submit" className="press w-full h-11 rounded-control border border-line text-ink-2 inline-flex items-center justify-center gap-2 hover:bg-surface-2">
          <LogOut className="h-4 w-4" /> {t("shell.me.logout")}
        </button>
      </LogoutForm>
      <p className="text-center text-xs text-ink-3 mt-6">{t("shell.me.version", { version: "0.2" })}</p>
    </div>
  );
}
