"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { AuthenticationResponseJSON, PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { db } from "@/lib/db";
import { THROTTLE, clearPendingTwoFactor, clientIp, createSession, getCurrentUser, peekThrottle, resetThrottle, throttle, verifyPassword } from "@/lib/auth";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/audit";
import { getRequestLocale, getT, type TFunction } from "@/lib/i18n";
import { mailSecurityNotice } from "@/lib/mail/platform-mails";
import { safeNextPath } from "@/lib/utils";
import { verifySecondFactor } from "./two-factor";
import { MAX_PASSKEYS, passkeyLoginOptions, passkeyRegistrationOptions, savePasskey, verifyPasskeyLogin } from "./passkeys";

const translator = async () => getT(await getRequestLocale());
const minutes = (t: TFunction, msg: string) => {
  const n = Number(/(\d+) Minute/.exec(msg)?.[1] ?? 1);
  return n === 1 ? t("shell.msg.throttleOne") : t("shell.msg.throttle", { minutes: n });
};

// --- Anmelden ----------------------------------------------------------------

export async function passkeyLoginOptionsAction(): Promise<ActionResult<PublicKeyCredentialRequestOptionsJSON>> {
  const t = await translator();
  const ip = await clientIp();
  const limited = peekThrottle(`login-ip:${ip}`, THROTTLE.loginIp.limit) ?? throttle(`passkey-ip:${ip}`, THROTTLE.passkeyIp.limit, THROTTLE.passkeyIp.windowMs);
  if (limited) return fail(minutes(t, limited));
  return ok(await passkeyLoginOptions());
}

export async function passkeyLoginAction(response: AuthenticationResponseJSON, next: string | null): Promise<ActionResult> {
  const t = await translator();
  const ipKey = `login-ip:${await clientIp()}`;
  const limited = peekThrottle(ipKey, THROTTLE.loginIp.limit);
  if (limited) return fail(minutes(t, limited));
  const res = await verifyPasskeyLogin(response);
  if (!res.ok) {
    throttle(ipKey, THROTTLE.loginIp.limit, THROTTLE.loginIp.windowMs);
    return fail(t(`club.passkey.err.${res.code}`));
  }
  await clearPendingTwoFactor();
  await createSession(res.user.id);
  redirect(safeNextPath(next) ?? "/");
}

// --- Verwalten (eigenes Konto) -------------------------------------------------

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/me/security");
  return user;
}

/** Einrichten beginnt mit dem Passwort (und dem Code bei aktiver Zwei-Faktor-Anmeldung): Ein offen gelassenes Gerät genügt nicht. */
export async function startPasskeyAction(password: string, code: string): Promise<ActionResult<PublicKeyCredentialCreationOptionsJSON>> {
  const user = await requireUser();
  const t = await translator();
  const key = `security:${user.id}`;
  const limited = peekThrottle(key, THROTTLE.twoFactor.limit);
  if (limited) return fail(minutes(t, limited));
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true, totpEnabledAt: true } });
  const miss = () => throttle(key, THROTTLE.twoFactor.limit, THROTTLE.twoFactor.windowMs);
  if (!(await verifyPassword(String(password ?? "").slice(0, 200), row.passwordHash))) {
    miss();
    return fail(t("shell.security.msg.passwordWrong"), { password: t("shell.security.msg.wrong") });
  }
  if (row.totpEnabledAt && !(await verifySecondFactor(user.id, String(code ?? "").slice(0, 40)))) {
    miss();
    return fail(t("shell.security.msg.codeWrong"), { code: t("shell.security.msg.wrong") });
  }
  resetThrottle(key);
  const options = await passkeyRegistrationOptions(user);
  return options ? ok(options) : fail(t("club.passkey.err.max", { n: MAX_PASSKEYS }));
}

export async function finishPasskeyAction(response: RegistrationResponseJSON): Promise<ActionResult> {
  const user = await requireUser();
  const t = await translator();
  const res = await savePasskey(user.id, response);
  if (!res.ok) return fail(t("club.passkey.err.save"));
  await audit({ actorId: user.id, actorName: user.name, action: "auth.passkey.add", entity: "User", entityId: user.id, detail: res.label ?? undefined });
  await mailSecurityNotice(user, "passkeyAdded").catch(() => null);
  revalidatePath("/me/security");
  return ok(undefined, t("club.passkey.added"));
}

export async function removePasskeyAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const t = await translator();
  const res = await db.passkey.deleteMany({ where: { id: String(id), userId: user.id } });
  if (res.count) {
    await audit({ actorId: user.id, actorName: user.name, action: "auth.passkey.remove", entity: "User", entityId: user.id });
    await mailSecurityNotice(user, "passkeyRemoved").catch(() => null);
  }
  revalidatePath("/me/security");
  return ok(undefined, t("club.passkey.removed"));
}
