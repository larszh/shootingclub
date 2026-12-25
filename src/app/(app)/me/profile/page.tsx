import type { Metadata } from "next";
import { getAppContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { tenantLogoUrl } from "@/components/avatar";
import { TenantLogo } from "@/components/logo";
import { formatDate, getRequestLocale, getT, type TFunction } from "@/lib/i18n";
import { todayZurich } from "@/lib/time";
import { accessStatusWhere } from "@/lib/membership-access";
import { dateOnly } from "@/modules/members/types";
import { AvatarCard, ProfileForm, ThemePicker } from "../forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getT(await getRequestLocale())("club.hub.profile") };
}

/** Übersetzt einen Schlüssel mit Rückfall auf den Rohwert (z.B. unbekannte Rolle). */
function labelOr(t: TFunction, key: string, raw: string) {
  const v = t(key);
  return v === key ? raw : v;
}

/** Eigenes Profil: Foto, Angaben, Darstellung und Mitgliedschaften. */
export default async function ProfilePage() {
  const ctx = await getAppContext();
  const locale = await getRequestLocale();
  const t = getT(locale);
  const roleLabel = (r: string) => labelOr(t, `role.${r}`, r);

  const profile = await db.user.findUniqueOrThrow({ where: { id: ctx.user.id }, select: { phone: true, birthDate: true } });
  const memberships = await db.membership.findMany({
    where: { userId: ctx.user.id },
    select: {
      id: true,
      role: true,
      status: true,
      memberNumber: true,
      createdAt: true,
      joinedAt: true,
      tenant: { select: { id: true, name: true, kind: true, city: true, logoPath: true, updatedAt: true, _count: { select: { memberships: { where: { status: accessStatusWhere() } } } } } },
    },
    orderBy: { createdAt: "asc" },
  });

  return (
    <div>
      <PageHeader title={t("club.hub.profile")} subtitle={ctx.user.email} back={{ href: "/me", label: t("shell.nav.more") }} />
      <AvatarCard name={ctx.user.name} avatarUrl={ctx.user.avatarUrl} title={t("shell.me.avatar")} />

      <SectionTitle>{t("shell.me.profile")}</SectionTitle>
      <ProfileForm
        today={todayZurich()}
        profile={{ name: ctx.user.name, phone: profile.phone, birthDate: dateOnly(profile.birthDate), street: ctx.user.street, zip: ctx.user.zip, city: ctx.user.city }}
      />

      <SectionTitle>{t("shell.me.theme")}</SectionTitle>
      <ThemePicker value={ctx.user.themePref} />

      <SectionTitle>{t("shell.me.clubSection")}</SectionTitle>
      {memberships.length ? (
        <Card className="animate-rise divide-y divide-line overflow-hidden">
          {memberships.map((m) => (
            <div key={m.id} className="flex items-center gap-3 px-4 py-3">
              <TenantLogo src={tenantLogoUrl(m.tenant)} size={40} />
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{m.tenant.name}</div>
                <div className="text-xs text-ink-3 truncate">
                  {m.status === "LEFT"
                    ? t("members.status.LEFT")
                    : m.status === "PENDING"
                      ? t("shell.me.pendingApproval")
                      : t("shell.me.memberSince", { date: formatDate(m.joinedAt ?? m.createdAt, locale) })}
                  {m.memberNumber ? ` · ${t("shell.me.memberNumber", { number: m.memberNumber })}` : ""}
                  {m.tenant.city ? ` · ${m.tenant.city}` : ""}
                  {` · ${t(m.tenant._count.memberships === 1 ? "shell.me.membersOne" : "shell.me.membersMany", { count: m.tenant._count.memberships })}`}
                </div>
              </div>
              {m.status === "LEFT" || m.status === "PENDING" ? <Badge tone={m.status === "PENDING" ? "warn" : "outline"}>{labelOr(t, `members.status.${m.status}`, m.status === "PENDING" ? t("shell.me.pendingShort") : m.status)}</Badge> : <Badge tone={m.role === "OWNER" || m.role === "ADMIN" ? "accent" : "neutral"}>{roleLabel(m.role)}</Badge>}
            </div>
          ))}
        </Card>
      ) : (
        <p className="text-sm text-ink-3">{t("shell.me.noClub")}</p>
      )}
    </div>
  );
}
