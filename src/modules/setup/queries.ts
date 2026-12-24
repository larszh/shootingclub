import "server-only";
import { db } from "@/lib/db";
import { accessStatusWhere } from "@/lib/membership-access";
import type { ActiveTenant, AppContext } from "@/lib/tenant";
import { setupSteps, type SetupStep } from "./steps";

export async function loadSetupSteps(ctx: AppContext & { tenant: ActiveTenant }): Promise<SetupStep[]> {
  const tenantId = ctx.tenant.id;
  const access = { tenantId, status: accessStatusWhere(), user: { deletedAt: null } };
  const [tenant, members, admins, openInvitations, events, resources, profile, feeCategories, ammoProducts, kioskProducts, rules, federal, matches] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { logoPath: true, brandColor: true, city: true, replyToEmail: true, embedToken: true } }),
    db.membership.count({ where: access }),
    db.membership.count({ where: { ...access, role: { in: ["OWNER", "ADMIN"] } } }),
    db.invitation.count({ where: { tenantId, acceptedAt: null, expiresAt: { gt: new Date() } } }),
    db.event.count({ where: { tenantId } }),
    db.resource.count({ where: { tenantId } }),
    db.billingProfile.findUnique({ where: { tenantId }, select: { payeeName: true, iban: true } }),
    db.feeCategory.count({ where: { tenantId } }),
    db.ammoProduct.count({ where: { tenantId } }),
    db.kioskProduct.count({ where: { tenantId } }),
    db.rangeRules.count({ where: { tenantId, isActive: true } }),
    db.federalYear.count({ where: { tenantId, OR: [{ registrationDeadline: { not: null } }, { shootingDeadline: { not: null } }, { reportDeadline: { not: null } }] } }),
    db.match.count({ where: { tenantId } }),
  ]);
  return setupSteps(
    {
      hasBrand: !!(tenant.logoPath || tenant.brandColor), hasContact: !!(tenant.replyToEmail && tenant.city), members, admins, openInvitations, events, resources,
      billingProfile: !!(profile?.payeeName && profile.iban), feeCategories, ammoProducts, kioskProducts, rangeRules: rules > 0, federalDeadlines: federal > 0, matches, hasWidget: !!tenant.embedToken,
    },
    (k) => ctx.hasModule(k),
  );
}

/** Für die Startseite: null, wenn ausgeblendet. */
export async function loadSetupForHome(ctx: AppContext & { tenant: ActiveTenant }) {
  const t = await db.tenant.findUnique({ where: { id: ctx.tenant.id }, select: { setupDismissedAt: true } });
  return t?.setupDismissedAt ? null : loadSetupSteps(ctx);
}
