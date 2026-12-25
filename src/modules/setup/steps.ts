/** Startassistent: Welche Schritte hat ein Verein vor sich? Rein (getestet in steps.test.ts). */
import type { ModuleKey } from "@/lib/modules";

export type SetupFacts = {
  hasBrand: boolean; hasContact: boolean; members: number; admins: number; openInvitations: number;
  events: number; resources: number; billingProfile: boolean; feeCategories: number; ammoProducts: number; kioskProducts: number;
  rangeRules: boolean; federalDeadlines: boolean; matches: number; hasWidget: boolean;
};

export type SetupGroup = "basics" | "modules" | "extra";
export type SetupStep = { key: string; group: SetupGroup; href: string; done: boolean };

type Def = { key: string; group: SetupGroup; href: string; modules?: ModuleKey[]; done: (f: SetupFacts) => boolean };

/** Reihenfolge = empfohlene Reihenfolge. `modules`: nur, wenn eines davon eingeschaltet ist. */
const STEPS: Def[] = [
  { key: "brand", group: "basics", href: "/admin/branding", done: (f) => f.hasBrand },
  { key: "contact", group: "basics", href: "/admin/club", done: (f) => f.hasContact },
  { key: "members", group: "basics", href: "/admin/members/invitations", done: (f) => f.members >= 2 || f.openInvitations > 0 },
  { key: "events", group: "modules", href: "/admin/events/new", modules: ["events"], done: (f) => f.events > 0 },
  { key: "resources", group: "modules", href: "/admin/bookings/resources", modules: ["bookings"], done: (f) => f.resources > 0 },
  { key: "billing", group: "modules", href: "/admin/billing/settings", modules: ["billing", "bookings", "ammo"], done: (f) => f.billingProfile },
  { key: "fees", group: "modules", href: "/admin/billing/categories", modules: ["billing"], done: (f) => f.feeCategories > 0 },
  { key: "ammo", group: "modules", href: "/admin/ammo/products", modules: ["ammo"], done: (f) => f.ammoProducts > 0 },
  { key: "kiosk", group: "modules", href: "/admin/kiosk/products", modules: ["kiosk"], done: (f) => f.kioskProducts > 0 },
  { key: "range", group: "modules", href: "/admin/range/rules", modules: ["range"], done: (f) => f.rangeRules },
  { key: "federal", group: "modules", href: "/federal", modules: ["federal"], done: (f) => f.federalDeadlines },
  { key: "match", group: "modules", href: "/scores/matches/new", modules: ["scores"], done: (f) => f.matches > 0 },
  { key: "deputy", group: "extra", href: "/admin/members", done: (f) => f.admins >= 2 },
  { key: "widget", group: "extra", href: "/admin/embed", done: (f) => f.hasWidget },
];

export function setupSteps(f: SetupFacts, hasModule: (k: ModuleKey) => boolean): SetupStep[] {
  return STEPS.filter((s) => !s.modules || s.modules.some(hasModule)).map((s) => ({ key: s.key, group: s.group, href: s.href, done: s.done(f) }));
}

/** Fortschritt ohne die freiwilligen Schritte. */
export function setupProgress(steps: SetupStep[]) {
  const main = steps.filter((s) => s.group !== "extra");
  const done = main.filter((s) => s.done).length;
  return { done, total: main.length, complete: done === main.length, next: main.filter((s) => !s.done) };
}
