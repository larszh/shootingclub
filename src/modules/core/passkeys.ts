import "server-only";
import { cookies, headers } from "next/headers";
import type { AuthenticationResponseJSON, AuthenticatorTransport, PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { db } from "@/lib/db";
import { hashOpaqueToken } from "@/lib/auth";
import { describeUserAgent } from "@/lib/user-agent";
import { appUrl } from "@/lib/mail";
import { relyingParty } from "@/lib/webauthn-origin";

/**
 * Passkeys (WebAuthn): Serverlogik ohne Actions, absichtlich kein "use server".
 * Das Gerät prüft Fingerabdruck, Gesicht oder PIN selbst (userVerification «required»). Eine Anmeldung
 * per Passkey besteht damit schon aus zwei Faktoren, der Code aus der Authenticator-App entfällt.
 */

export const MAX_PASSKEYS = 10;
const CHALLENGE_COOKIE = "standchef_passkey";
const CHALLENGE_MS = 5 * 60_000;

// Erst bei Bedarf laden: Anmeldung mit Passwort hängt so nie von der WebAuthn-Bibliothek ab.
const lib = () => import("@simplewebauthn/server");
const rp = () => relyingParty(appUrl("/"));

/** Aufgabe merken: im Cookie dieses Browsers und (gehasht) in der Datenbank, dort nur einmal einlösbar. */
async function rememberChallenge(challenge: string, userId: string | null) {
  await db.passkeyChallenge.create({ data: { hash: hashOpaqueToken(challenge), userId, expiresAt: new Date(Date.now() + CHALLENGE_MS) } });
  (await cookies()).set(CHALLENGE_COOKIE, challenge, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", maxAge: CHALLENGE_MS / 1000, path: "/" });
}

/** Aufgabe einlösen. null: abgelaufen, schon benutzt, anderer Browser oder andere Person. */
async function takeChallenge(userId: string | null): Promise<string | null> {
  const jar = await cookies();
  const challenge = jar.get(CHALLENGE_COOKIE)?.value;
  jar.delete(CHALLENGE_COOKIE);
  if (!challenge) return null;
  const res = await db.passkeyChallenge.deleteMany({ where: { hash: hashOpaqueToken(challenge), userId, expiresAt: { gt: new Date() } } });
  return res.count === 1 ? challenge : null;
}

/** Abgelaufene Aufgaben löschen (Job «cleanup»). */
export async function cleanupPasskeyChallenges(): Promise<number> {
  return (await db.passkeyChallenge.deleteMany({ where: { expiresAt: { lt: new Date() } } })).count;
}

const transportsOf = (s: string | null) => (s ? (s.split(",") as AuthenticatorTransport[]) : undefined);

export async function passkeyRegistrationOptions(user: { id: string; email: string; name: string }): Promise<PublicKeyCredentialCreationOptionsJSON | null> {
  const existing = await db.passkey.findMany({ where: { userId: user.id }, select: { credentialId: true, transports: true } });
  if (existing.length >= MAX_PASSKEYS) return null;
  const options = await (await lib()).generateRegistrationOptions({
    rpName: "Standchef", rpID: rp().rpID, userName: user.email, userDisplayName: user.name,
    userID: new TextEncoder().encode(user.id), attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.credentialId, transports: transportsOf(p.transports) })),
    // residentKey: Anmelden ohne E-Mail-Eingabe
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await rememberChallenge(options.challenge, user.id);
  return options;
}

export async function savePasskey(userId: string, response: RegistrationResponseJSON): Promise<{ ok: true; label: string | null } | { ok: false }> {
  const expectedChallenge = await takeChallenge(userId);
  if (!expectedChallenge) return { ok: false };
  const { rpID, origins } = rp();
  try {
    const { verified, registrationInfo } = await (await lib()).verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin: origins, expectedRPID: rpID, requireUserVerification: true });
    if (!verified || registrationInfo.credential.id.length > 512) return { ok: false };
    const { credential, credentialBackedUp } = registrationInfo;
    const label = describeUserAgent((await headers()).get("user-agent"))?.slice(0, 100) ?? null;
    await db.passkey.create({
      data: {
        userId, credentialId: credential.id, publicKey: Buffer.from(credential.publicKey).toString("base64url"), counter: credential.counter,
        transports: credential.transports?.join(",").slice(0, 191) || null, label, synced: credentialBackedUp,
      },
    });
    return { ok: true, label };
  } catch (e) {
    console.warn("Passkey einrichten:", (e as Error).message);
    return { ok: false };
  }
}

export async function passkeyLoginOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
  // Ohne allowCredentials: Das Gerät zeigt selbst, welche Konten es kennt. So verrät die Seite auch nicht, wer ein Konto hat.
  const options = await (await lib()).generateAuthenticationOptions({ rpID: rp().rpID, userVerification: "required" });
  await rememberChallenge(options.challenge, null);
  return options;
}

/** Prüft die Antwort des Geräts und liefert das Konto. `unknown`: Gerät hat einen Passkey, den es hier nicht (mehr) gibt. */
export async function verifyPasskeyLogin(response: AuthenticationResponseJSON): Promise<{ ok: true; user: { id: string; name: string } } | { ok: false; code: "expired" | "unknown" | "failed" }> {
  const expectedChallenge = await takeChallenge(null);
  if (!expectedChallenge) return { ok: false, code: "expired" };
  const key = typeof response?.id === "string" && response.id.length <= 512
    ? await db.passkey.findUnique({ where: { credentialId: response.id }, include: { user: { select: { id: true, name: true, deletedAt: true } } } })
    : null;
  // Die Spalte vergleicht ohne Gross-/Kleinschreibung, die Kennung unterscheidet sie.
  if (!key || key.credentialId !== response.id || key.user.deletedAt) return { ok: false, code: "unknown" };
  const { rpID, origins } = rp();
  try {
    const { verified, authenticationInfo } = await (await lib()).verifyAuthenticationResponse({
      response, expectedChallenge, expectedOrigin: origins, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: key.credentialId, publicKey: new Uint8Array(Buffer.from(key.publicKey, "base64url")), counter: Number(key.counter), transports: transportsOf(key.transports) },
    });
    if (!verified) return { ok: false, code: "failed" };
    await db.passkey.update({ where: { id: key.id }, data: { counter: authenticationInfo.newCounter, synced: authenticationInfo.credentialBackedUp, lastUsedAt: new Date() } });
    return { ok: true, user: { id: key.user.id, name: key.user.name } };
  } catch (e) {
    console.warn("Passkey-Anmeldung:", (e as Error).message);
    return { ok: false, code: "failed" };
  }
}
