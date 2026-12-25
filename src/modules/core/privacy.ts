import "server-only";
import { randomBytes } from "node:crypto";
import { strToU8, zipSync, type Zippable } from "fflate";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { accessStatusWhere } from "@/lib/membership-access";
import { hashPassword } from "@/lib/auth";
import { deleteStoredFile } from "@/lib/storage";
import { enqueueMail, renderMail } from "@/lib/mail";
import { getT } from "@/lib/i18n";
import { toCsv } from "@/modules/billing/csv";
import { safeJson } from "@/lib/utils";

/**
 * Datenschutz (revDSG): Datenauskunft als ZIP, Kontolöschung mit Pseudonymisierung
 * und Vereinsarchiv für Inhaber. Rein serverseitig – Server Actions liegen in
 * src/app/(app)/me/privacy/actions.ts.
 */

export const DELETED_USER_NAME = "Gelöschtes Mitglied";
/** Vor- und Nachname für Datensätze mit getrennten Pflichtfeldern (z.B. Kursanmeldung). */
export const DELETED_FIRST_NAME = "Gelöschte";
export const DELETED_LAST_NAME = "Person";

/** Pseudonyme Adresse eines gelöschten Kontos (eindeutig, nie zustellbar). */
export function deletedEmailFor(userId: string) {
  return `deleted+${userId}@standchef.invalid`;
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const chf = (cents: number | null | undefined) => (cents == null ? null : (cents / 100).toFixed(2));

/** Zip mit fester Zeitangabe für alle Einträge, kompakt komprimiert. */
export function zipFiles(files: Record<string, string>, now: Date = new Date()): Uint8Array {
  const data: Zippable = {};
  for (const [name, content] of Object.entries(files)) data[name] = [strToU8(content), { level: 6, mtime: now }];
  return zipSync(data);
}

// ---------------------------------------------------------------------------
// Datenauskunft (eigene Daten)
// ---------------------------------------------------------------------------

/** Alle Personendaten eines Benutzers als JSON-taugliches Objekt. */
export async function collectPersonalData(userId: string) {
  const [
    user, memberships, participations, bookings, feeInvoices, ammoOrders, rsvps, messages, files, prefs, pushCount, sessionCount,
    rangeVisits, guestsHosted, rulesAcceptances, qualifications, courseParticipations, weaponLoans, shiftAssignments, workLogs, incidentsReported, rangeDuties,
    kioskEntries, bookingSeries, associationRoles, aiUsage, contentTranslations, pollVotes, contestTeams, contestEntries, refunds, feedback, assemblies,
  ] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, locale: true, street: true, zip: true, city: true, phone: true, birthDate: true, themePref: true, isSuperAdmin: true, totpEnabledAt: true, passwordSetAt: true, createdAt: true, updatedAt: true, avatarPath: true },
    }),
    db.membership.findMany({
      where: { userId },
      select: { role: true, status: true, memberNumber: true, licenseNumber: true, joinedAt: true, leftAt: true, guardianName: true, guardianEmail: true, guardianPhone: true, createdAt: true, feeAmountOverrideCents: true, tenant: { select: { name: true, slug: true } }, feeCategory: { select: { name: true } }, household: { select: { name: true } } },
    }),
    db.matchParticipant.findMany({
      where: { userId },
      select: {
        note: true, total: true, zeros: true, isOfficial: true, attempt: true, passed: true, verifiedAt: true,
        match: { select: { date: true, title: true, status: true, locationNote: true, tenant: { select: { name: true } }, program: { select: { name: true, scoringMode: true } } } },
        results: { select: { stageIndex: true, shotsJson: true, hitsJson: true, total: true }, orderBy: { stageIndex: "asc" } },
      },
      orderBy: { match: { date: "desc" } },
    }),
    db.booking.findMany({
      where: { userId },
      select: { startsAt: true, endsAt: true, persons: true, isFlatRate: true, status: true, paymentMethod: true, paymentStatus: true, totalCents: true, discountCents: true, currency: true, note: true, createdAt: true, cancelledAt: true, refundedAt: true, paidAt: true, seriesId: true, priceRuleLabel: true, tenant: { select: { name: true } }, resource: { select: { name: true } }, invoice: { select: { number: true, issuedAt: true, dueAt: true, status: true, amountCents: true, paidAt: true, cancelledAt: true } } },
      orderBy: { startsAt: "desc" },
    }),
    db.feeInvoice.findMany({
      where: { userId },
      select: { number: true, year: true, memberName: true, memberAddress: true, categoryName: true, amountCents: true, currency: true, issuedAt: true, dueAt: true, status: true, paidAt: true, cancelledAt: true, partPayments: { where: { amountCents: { gt: 0 } }, select: { amountCents: true, paidAt: true, method: true }, orderBy: { paidAt: "asc" } }, tenant: { select: { name: true } } },
      orderBy: { issuedAt: "desc" },
    }),
    db.ammoOrder.findMany({
      where: { userId },
      select: { status: true, totalCents: true, currency: true, invoiceNumber: true, invoiceIssuedAt: true, dueAt: true, paymentStatus: true, paidAt: true, cancelledAt: true, issuedAt: true, createdAt: true, note: true, tenant: { select: { name: true } }, items: { select: { productName: true, caliber: true, quantity: true, unitLabel: true, totalCents: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.eventRsvp.findMany({
      where: { userId },
      select: { status: true, guests: true, note: true, updatedAt: true, event: { select: { title: true, startsAt: true, tenant: { select: { name: true } } } } },
      orderBy: { updatedAt: "desc" },
    }),
    db.chatMessage.findMany({
      where: { senderId: userId, deletedAt: null },
      select: { body: true, createdAt: true, editedAt: true, conversation: { select: { kind: true, title: true, tenant: { select: { name: true } } } } },
      orderBy: { createdAt: "asc" },
      take: 50_000,
    }),
    db.storedFile.findMany({
      where: { uploadedById: userId },
      select: { name: true, mimeType: true, sizeBytes: true, context: true, createdAt: true, tenant: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.notificationPreference.findMany({ where: { userId }, select: { channel: true, topic: true, enabled: true } }),
    db.pushSubscription.count({ where: { userId } }),
    db.session.count({ where: { userId } }),
    db.rangeVisit.findMany({
      where: { userId },
      select: { checkedInAt: true, checkedOutAt: true, lane: true, discipline: true, note: true, rulesAcceptedAt: true, tenant: { select: { name: true } } },
      orderBy: { checkedInAt: "desc" },
    }),
    db.rangeVisit.findMany({
      where: { hostUserId: userId },
      select: { guestName: true, checkedInAt: true, tenant: { select: { name: true } } },
      orderBy: { checkedInAt: "desc" },
    }),
    db.rulesAcceptance.findMany({
      where: { userId },
      select: { acceptedAt: true, rules: { select: { version: true, title: true, tenant: { select: { name: true } } } } },
      orderBy: { acceptedAt: "desc" },
    }),
    db.qualification.findMany({
      where: { userId },
      select: { kind: true, label: true, number: true, validFrom: true, validUntil: true, note: true, createdAt: true, tenant: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.courseParticipant.findMany({
      where: { userId },
      select: {
        firstName: true, lastName: true, birthDate: true, email: true, phone: true, street: true, zip: true, city: true,
        guardianName: true, guardianEmail: true, guardianPhone: true, status: true, note: true, createdAt: true,
        course: { select: { name: true, year: true, tenant: { select: { name: true } } } },
        attendance: { select: { present: true, note: true, session: { select: { title: true, startsAt: true } } } },
        results: { select: { label: true, score: true, passed: true, date: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.weaponLoan.findMany({
      where: { userId },
      select: {
        loanedAt: true, dueAt: true, returnedAt: true, shots: true, isMinor: true, onSiteOnly: true, reportDueAt: true, reportedAt: true, note: true,
        weapon: { select: { name: true, caliber: true, serialNumber: true } }, tenant: { select: { name: true } },
      },
      orderBy: { loanedAt: "desc" },
    }),
    db.shiftAssignment.findMany({
      where: { userId },
      select: { status: true, hours: true, createdAt: true, shift: { select: { title: true, startsAt: true, endsAt: true, tenant: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
    db.workLog.findMany({
      where: { userId },
      select: { date: true, hours: true, description: true, approvedAt: true, tenant: { select: { name: true } } },
      orderBy: { date: "desc" },
    }),
    db.incident.findMany({
      where: { reportedById: userId },
      select: { occurredAt: true, kind: true, severity: true, location: true, description: true, status: true, tenant: { select: { name: true } } },
      orderBy: { occurredAt: "desc" },
    }),
    db.rangeDay.findMany({
      where: { dutyUserId: userId },
      select: { date: true, dutyName: true, openedAt: true, closedAt: true, tenant: { select: { name: true } } },
      orderBy: { date: "desc" },
    }),
    // Eigene Konsumationen in der Schützenstube (nicht die als Thekenperson erfassten fremden Einträge)
    db.kioskEntry.findMany({
      where: { userId },
      select: { productName: true, quantity: true, unitPriceCents: true, totalCents: true, paidCash: true, billedInvoiceId: true, createdAt: true, tenant: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50_000,
    }),
    // Welle D: wiederkehrende Reservationen (Serien) und Rollen in Verbänden
    db.bookingSeries.findMany({
      where: { userId },
      select: { weekdays: true, startTime: true, endTime: true, fromDate: true, untilDate: true, persons: true, note: true, status: true, createdAt: true, tenant: { select: { name: true } }, resource: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.associationAdmin.findMany({
      where: { userId },
      select: { role: true, createdAt: true, association: { select: { name: true, region: true, deletedAt: true } } },
      orderBy: { createdAt: "desc" },
    }),
    // Welle E: Anfragen an Claude (nur Protokoll ohne Inhalt) und selbst bearbeitete Übersetzungen (nur Metadaten)
    db.aiUsage.findMany({
      where: { userId },
      select: { scope: true, feature: true, model: true, inputTokens: true, outputTokens: true, cacheReadTokens: true, cacheWriteTokens: true, ok: true, errorCode: true, createdAt: true, tenant: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 50_000,
    }),
    db.contentTranslation.findMany({
      where: { updatedById: userId },
      select: { entityType: true, entityId: true, field: true, locale: true, status: true, createdAt: true, updatedAt: true, tenant: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 50_000,
    }),
    // Auch Stimmen anonymer Umfragen: Die App zeigt sie niemandem, der Person selbst gehören sie trotzdem.
    db.pollVote.findMany({ where: { userId }, select: { value: true, createdAt: true, option: { select: { label: true } }, poll: { select: { title: true, anonymous: true, tenant: { select: { name: true } } } } }, orderBy: { createdAt: "desc" } }),
    db.contestTeamMember.findMany({ where: { userId }, select: { team: { select: { name: true } }, contest: { select: { name: true, tenant: { select: { name: true } } } } } }),
    db.contestEntry.findMany({ where: { userId }, select: { seed: true, contest: { select: { name: true, tenant: { select: { name: true } } } } } }),
    db.paymentRefund.findMany({
      where: { status: "DONE", payment: { OR: [{ booking: { userId } }, { feeInvoice: { userId } }] } },
      select: { amountCents: true, currency: true, doneAt: true, payment: { select: { provider: true, booking: { select: { startsAt: true } }, feeInvoice: { select: { number: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
    db.feedback.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
    db.assemblyAttendee.findMany({ where: { userId }, select: { state: true, canVote: true, assembly: { select: { tenant: { select: { name: true } }, event: { select: { title: true, startsAt: true } } } } }, orderBy: { createdAt: "desc" } }),
  ]);
  if (!user) return null;
  const kioskInvoiceIds = [...new Set(kioskEntries.map((k) => k.billedInvoiceId).filter((id): id is string => !!id))];
  const kioskInvoices = kioskInvoiceIds.length
    ? await db.feeInvoice.findMany({ where: { id: { in: kioskInvoiceIds }, userId }, select: { id: true, number: true } })
    : [];
  const kioskInvoiceNumber = new Map(kioskInvoices.map((i) => [i.id, i.number]));
  const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
  const passkeys = await db.passkey.findMany({ where: { userId }, select: { label: true, createdAt: true, lastUsedAt: true }, orderBy: { createdAt: "asc" } });

  return {
    exportedAt: new Date().toISOString(),
    note: "Datenauskunft nach Schweizer Datenschutzgesetz (revDSG). Beträge in Franken.",
    profile: {
      id: user.id, email: user.email, name: user.name, locale: user.locale,
      street: user.street, zip: user.zip, city: user.city, phone: user.phone,
      birthDate: user.birthDate ? user.birthDate.toISOString().slice(0, 10) : null,
      theme: user.themePref, superAdmin: user.isSuperAdmin, hasAvatar: !!user.avatarPath,
      twoFactorSince: iso(user.totpEnabledAt), passwordSetAt: iso(user.passwordSetAt),
      createdAt: iso(user.createdAt), updatedAt: iso(user.updatedAt),
      passkeys: passkeys.map((p) => ({ device: p.label, createdAt: iso(p.createdAt), lastUsedAt: iso(p.lastUsedAt) })),
      activeSessions: sessionCount, pushDevices: pushCount,
    },
    memberships: memberships.map((m) => ({
      club: m.tenant.name, clubSlug: m.tenant.slug, role: m.role, status: m.status, memberNumber: m.memberNumber, licenseNumber: m.licenseNumber,
      joinedAt: m.joinedAt ? m.joinedAt.toISOString().slice(0, 10) : null, leftAt: m.leftAt ? m.leftAt.toISOString().slice(0, 10) : null,
      feeCategory: m.feeCategory?.name ?? null, feeOverride: chf(m.feeAmountOverrideCents), household: m.household?.name ?? null,
      guardian: m.guardianName || m.guardianEmail || m.guardianPhone ? { name: m.guardianName, email: m.guardianEmail, phone: m.guardianPhone } : null,
      since: iso(m.createdAt),
      // PENDING = Beitrittsanfrage, noch ohne Zugang zum Verein
      waitingForApproval: m.status === "PENDING",
    })),
    results: participations.map((p) => ({
      club: p.match.tenant.name, date: iso(p.match.date), title: p.match.title, program: p.match.program.name, scoring: p.match.program.scoringMode,
      status: p.match.status, location: p.match.locationNote, total: p.total, zeros: p.zeros, official: p.isOfficial, attempt: p.attempt, passed: p.passed, verifiedAt: iso(p.verifiedAt), note: p.note,
      stages: p.results.map((r) => ({ stage: r.stageIndex + 1, total: r.total, shots: safeJson<number[]>(r.shotsJson, []), hits: safeJson<unknown>(r.hitsJson, null) })),
    })),
    bookings: bookings.map((b) => ({
      club: b.tenant.name, resource: b.resource.name, startsAt: iso(b.startsAt), endsAt: iso(b.endsAt), persons: b.persons, flatRate: b.isFlatRate,
      status: b.status, payment: b.paymentMethod, paymentStatus: b.paymentStatus, priceRule: b.priceRuleLabel, total: chf(b.totalCents), discount: chf(b.discountCents), currency: b.currency,
      note: b.note, createdAt: iso(b.createdAt), cancelledAt: iso(b.cancelledAt), refundedAt: iso(b.refundedAt), paidAt: iso(b.paidAt), partOfSeries: !!b.seriesId,
      invoice: b.invoice ? { number: b.invoice.number, issuedAt: iso(b.invoice.issuedAt), dueAt: iso(b.invoice.dueAt), status: b.invoice.status, amount: chf(b.invoice.amountCents), paidAt: iso(b.invoice.paidAt), cancelledAt: iso(b.invoice.cancelledAt) } : null,
    })),
    invoices: {
      fees: feeInvoices.map((f) => ({ club: f.tenant.name, number: f.number, year: f.year, name: f.memberName, address: f.memberAddress, category: f.categoryName, amount: chf(f.amountCents), currency: f.currency, issuedAt: iso(f.issuedAt), dueAt: iso(f.dueAt), status: f.status, paidAt: iso(f.paidAt), cancelledAt: iso(f.cancelledAt), partPayments: f.partPayments.map((p) => ({ amount: chf(p.amountCents), paidAt: iso(p.paidAt), method: p.method })) })),
      ammo: ammoOrders.map((o) => ({ club: o.tenant.name, status: o.status, invoiceNumber: o.invoiceNumber, total: chf(o.totalCents), currency: o.currency, orderedAt: iso(o.createdAt), issuedAt: iso(o.issuedAt), invoiceIssuedAt: iso(o.invoiceIssuedAt), dueAt: iso(o.dueAt), paymentStatus: o.paymentStatus, paidAt: iso(o.paidAt), cancelledAt: iso(o.cancelledAt), note: o.note, items: o.items.map((i) => ({ product: i.productName, caliber: i.caliber, quantity: i.quantity, unit: i.unitLabel, total: chf(i.totalCents) })) })),
    },
    onlineRefunds: refunds.map((r) => ({ amount: chf(r.amountCents), currency: r.currency, refundedAt: iso(r.doneAt), provider: r.payment.provider, invoice: r.payment.feeInvoice?.number ?? null, booking: r.payment.booking ? iso(r.payment.booking.startsAt) : null })),
    rsvps: rsvps.map((r) => ({ club: r.event.tenant.name, event: r.event.title, startsAt: iso(r.event.startsAt), status: r.status, guests: r.guests, note: r.note, updatedAt: iso(r.updatedAt) })),
    pollVotes: pollVotes.map((v) => ({ club: v.poll.tenant.name, poll: v.poll.title, anonymous: v.poll.anonymous, answer: v.option.label, value: v.value, votedAt: iso(v.createdAt) })),
    contests: [
      ...contestTeams.map((m) => ({ club: m.contest.tenant.name, contest: m.contest.name, team: m.team.name })),
      ...contestEntries.map((e) => ({ club: e.contest.tenant.name, contest: e.contest.name, seed: e.seed })),
    ],
    assemblies: assemblies.map((x) => ({ club: x.assembly.tenant.name, event: x.assembly.event.title, date: iso(x.assembly.event.startsAt), attendance: x.state, votingRight: x.canVote })),
    feedbackToOperator: feedback.map((f) => ({ kind: f.kind, message: f.message, page: f.path, device: f.device, sentAt: iso(f.createdAt), reply: f.reply, repliedAt: iso(f.repliedAt) })),
    chatMessages: messages.map((m) => ({ club: m.conversation.tenant.name, conversation: m.conversation.kind === "GROUP" ? m.conversation.title ?? "Gruppe" : "Direktnachricht", sentAt: iso(m.createdAt), editedAt: iso(m.editedAt), text: m.body })),
    uploadedFiles: files.map((f) => ({ club: f.tenant.name, name: f.name, type: f.mimeType, bytes: f.sizeBytes, area: f.context, uploadedAt: iso(f.createdAt) })),
    notificationPreferences: prefs,
    rangeVisits: rangeVisits.map((v) => ({ club: v.tenant.name, checkedInAt: iso(v.checkedInAt), checkedOutAt: iso(v.checkedOutAt), lane: v.lane, discipline: v.discipline, rulesAcceptedAt: iso(v.rulesAcceptedAt), note: v.note })),
    guestsHosted: guestsHosted.map((g) => ({ club: g.tenant.name, guest: g.guestName, checkedInAt: iso(g.checkedInAt) })),
    rulesAcceptances: rulesAcceptances.map((a) => ({ club: a.rules.tenant.name, rules: a.rules.title, version: a.rules.version, acceptedAt: iso(a.acceptedAt) })),
    qualifications: qualifications.map((q) => ({ club: q.tenant.name, kind: q.kind, label: q.label, number: q.number, validFrom: day(q.validFrom), validUntil: day(q.validUntil), note: q.note, createdAt: iso(q.createdAt) })),
    courses: courseParticipations.map((c) => ({
      club: c.course.tenant.name, course: c.course.name, year: c.course.year, status: c.status,
      firstName: c.firstName, lastName: c.lastName, birthDate: day(c.birthDate), email: c.email, phone: c.phone, street: c.street, zip: c.zip, city: c.city,
      guardian: c.guardianName || c.guardianEmail || c.guardianPhone ? { name: c.guardianName, email: c.guardianEmail, phone: c.guardianPhone } : null,
      note: c.note, registeredAt: iso(c.createdAt),
      attendance: c.attendance.map((a) => ({ session: a.session.title, startsAt: iso(a.session.startsAt), present: a.present, note: a.note })),
      results: c.results.map((r) => ({ label: r.label, score: r.score, passed: r.passed, date: day(r.date) })),
    })),
    weaponLoans: weaponLoans.map((l) => ({
      club: l.tenant.name, weapon: l.weapon.name, caliber: l.weapon.caliber, serialNumber: l.weapon.serialNumber,
      loanedAt: iso(l.loanedAt), dueAt: iso(l.dueAt), returnedAt: iso(l.returnedAt), shots: l.shots, minor: l.isMinor, onSiteOnly: l.onSiteOnly,
      reportDueAt: iso(l.reportDueAt), reportedAt: iso(l.reportedAt), note: l.note,
    })),
    shifts: shiftAssignments.map((a) => ({ club: a.shift.tenant.name, shift: a.shift.title, startsAt: iso(a.shift.startsAt), endsAt: iso(a.shift.endsAt), status: a.status, hours: a.hours, signedUpAt: iso(a.createdAt) })),
    workLogs: workLogs.map((w) => ({ club: w.tenant.name, date: day(w.date), hours: w.hours, description: w.description, approvedAt: iso(w.approvedAt) })),
    incidentsReported: incidentsReported.map((i) => ({ club: i.tenant.name, occurredAt: iso(i.occurredAt), kind: i.kind, severity: i.severity, location: i.location, description: i.description, status: i.status })),
    rangeDuties: rangeDuties.map((r) => ({ club: r.tenant.name, date: day(r.date), name: r.dutyName, openedAt: iso(r.openedAt), closedAt: iso(r.closedAt) })),
    kioskEntries: kioskEntries.map((k) => ({
      club: k.tenant.name, at: iso(k.createdAt), product: k.productName, quantity: k.quantity, unitPrice: chf(k.unitPriceCents), total: chf(k.totalCents),
      status: k.paidCash ? "BAR" : k.billedInvoiceId ? "VERRECHNET" : "OFFEN",
      invoiceNumber: k.billedInvoiceId ? (kioskInvoiceNumber.get(k.billedInvoiceId) ?? null) : null,
    })),
    bookingSeries: bookingSeries.map((b) => ({
      club: b.tenant.name, resource: b.resource.name, weekdays: b.weekdays, startTime: b.startTime, endTime: b.endTime,
      from: day(b.fromDate), until: day(b.untilDate), persons: b.persons, note: b.note, status: b.status, createdAt: iso(b.createdAt),
    })),
    // Verbände sehen nur zusammengefasste Zahlen der Vereine; Namen nur, wenn ein Verein «Namen teilen»
    // eingeschaltet hat (berechnet beim Anzeigen, nichts davon wird beim Verband gespeichert).
    associationRoles: associationRoles.map((a) => ({ association: a.association.name, region: a.association.region, role: a.role, since: iso(a.createdAt), dissolved: !!a.association.deletedAt })),
    // Claude: protokolliert werden nur Funktion, Zeitpunkt und Tokens, nie der Inhalt der Anfrage.
    aiRequests: aiUsage.map((u) => ({
      club: u.tenant?.name ?? null, platform: u.scope === "PLATFORM", feature: u.feature, model: u.model, at: iso(u.createdAt),
      tokens: { input: u.inputTokens, output: u.outputTokens, cacheRead: u.cacheReadTokens, cacheWrite: u.cacheWriteTokens, total: u.inputTokens + u.outputTokens + u.cacheReadTokens + u.cacheWriteTokens },
      ok: u.ok, errorCode: u.errorCode,
    })),
    contentTranslationsEdited: contentTranslations.map((c) => ({ club: c.tenant.name, type: c.entityType, entityId: c.entityId, field: c.field, locale: c.locale, status: c.status, createdAt: iso(c.createdAt), updatedAt: iso(c.updatedAt) })),
  };
}

/** ZIP mit meine-daten.json und einer kurzen Erklärung. */
export async function buildPersonalExportZip(userId: string): Promise<Uint8Array | null> {
  const data = await collectPersonalData(userId);
  if (!data) return null;
  const readme = [
    "Standchef – Datenauskunft",
    "",
    `Erstellt: ${data.exportedAt}`,
    "",
    "meine-daten.json enthält alle Daten, die Standchef zu deinem Konto speichert:",
    "Profil, Mitgliedschaften, Resultate, Reservationen, Rechnungen (Beiträge, Reservationen, Munition),",
    "Anmeldungen zu Anlässen, deine Chat-Nachrichten (nur Text), die Liste deiner hochgeladenen Dateien,",
    "Standbesuche und betreute Gäste, akzeptierte Standordnungen, Qualifikationen, Kurse (Präsenz, Resultate),",
    "Waffenausleihen, Helfereinsätze und Arbeitsstunden, gemeldete Vorfälle, Standdienste,",
    "deine Konsumationen in der Schützenstube, wiederkehrende Reservationen (Serien),",
    "offene Beitrittsanfragen (Mitgliedschaft mit Status PENDING), Rollen in Verbänden,",
    "deine Meldungen an den Betreiber mit den Antworten, deine Präsenz an Versammlungen,",
    "Anfragen an Claude (nur Funktion, Zeitpunkt und Tokens, ohne Inhalt) und von dir bearbeitete",
    "Übersetzungen (nur Metadaten).",
    "",
    "Verbände erhalten von Standchef keine Personendaten, nur zusammengefasste Zahlen der Vereine.",
    "Dein Name erscheint in einer Verbandsrangliste nur, wenn dein Verein «Namen teilen» eingeschaltet hat.",
    "",
    "Die Dateien selbst kannst du in der Dateiablage deines Vereins herunterladen.",
  ].join("\r\n");
  return zipFiles({ "meine-daten.json": JSON.stringify(data, null, 2), "LIESMICH.txt": readme });
}

// ---------------------------------------------------------------------------
// Kontolöschung
// ---------------------------------------------------------------------------

/** Vereine, in denen der Benutzer einziger Inhaber ist (Löschung dann nicht möglich). */
export async function soleOwnerTenants(userId: string): Promise<Array<{ id: string; name: string }>> {
  const owned = await db.membership.findMany({
    where: { userId, role: "OWNER", status: accessStatusWhere(), tenant: { deletedAt: null } },
    select: { tenantId: true, tenant: { select: { name: true } } },
  });
  if (!owned.length) return [];
  const others = await db.membership.groupBy({
    by: ["tenantId"],
    where: { tenantId: { in: owned.map((o) => o.tenantId) }, role: "OWNER", status: accessStatusWhere(), userId: { not: userId }, user: { deletedAt: null } },
    _count: { _all: true },
  });
  const covered = new Set(others.map((o) => o.tenantId));
  return owned.filter((o) => !covered.has(o.tenantId)).map((o) => ({ id: o.tenantId, name: o.tenant.name }));
}

/**
 * Löscht ein Konto durch Pseudonymisierung. Rechnungen, Buchungen und Resultate bleiben
 * (Aufbewahrungspflicht 10 Jahre, OR 958f) und verweisen auf das pseudonymisierte Konto.
 * Als Nachweis bleiben ausserdem Waffenausleihen (Waffengesetz), Standbuch (Standbesuche,
 * Standdienste) und Vorfälle sowie Kurs- und Qualifikationsresultate (NDS, Ranglisten) erhalten;
 * Namenskopien, Kontaktangaben und Notizen darin werden entfernt bzw. pseudonymisiert.
 * Künftige, unbezahlte Buchungen werden storniert, wartende Mails an die alte Adresse verworfen.
 * Prüfungen (Passwort, einziger Inhaber) macht der Aufrufer.
 */
export async function pseudonymizeUser(userId: string): Promise<{ email: string; name: string; locale: string; avatarPath: string | null } | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true, locale: true, avatarPath: true, deletedAt: true } });
  if (!user || user.deletedAt) return null;
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const randomHash = await hashPassword(randomBytes(32).toString("base64url"));
  // Künftige, nicht bezahlte Buchungen werden storniert (wie cancelBookingAction): das Konto kann
  // sich nicht mehr anmelden, nicht stornieren und ist nicht mehr erreichbar. Die Datensätze und
  // Rechnungen bleiben erhalten (Rechnung → CANCELLED); bezahlte Buchungen klärt der Verein (Rückerstattung).
  const futureBookings = await db.booking.findMany({
    where: { userId, startsAt: { gt: now }, status: { in: ["PENDING", "CONFIRMED"] }, paymentStatus: { notIn: ["PAID", "REFUNDED"] } },
    select: { id: true, adminNote: true },
  });
  const futureBookingIds = futureBookings.map((b) => b.id);
  // Schützenstube: verrechnete und bar bezahlte Einträge sind Buchhaltungsbelege und bleiben
  // (ohne Personendaten, nur die pseudonymisierte userId). Offene, nie verrechnete Einträge
  // lassen sich nach der Löschung nicht mehr abrechnen und werden entfernt.
  const cancelNote = "Automatisch storniert: Konto gelöscht.";

  await db.$transaction([
    ...futureBookings.map((b) =>
      db.booking.updateMany({
        where: { id: b.id, status: { in: ["PENDING", "CONFIRMED"] }, paymentStatus: { notIn: ["PAID", "REFUNDED"] } },
        data: { status: "CANCELLED", cancelledAt: now, paymentStatus: "NOT_REQUIRED", adminNote: [b.adminNote, cancelNote].filter(Boolean).join(" ").slice(-191) },
      }),
    ),
    db.invoice.updateMany({ where: { bookingId: { in: futureBookingIds }, status: "OPEN" }, data: { status: "CANCELLED", cancelledAt: now } }),
    // Serien (wiederkehrende Reservationen) enden; künftige Termine sind oben schon storniert.
    db.bookingSeries.updateMany({ where: { userId, status: "ACTIVE" }, data: { status: "CANCELLED" } }),
    db.bookingSeries.updateMany({ where: { userId }, data: { note: null } }),
    // Rollen in Verbänden entfallen ganz (keine Nachweispflicht).
    db.associationAdmin.deleteMany({ where: { userId } }),
    // Noch nicht versandte Mails an die bisherige Adresse entfallen (die Löschbestätigung wird danach eingereiht).
    db.mailMessage.updateMany({ where: { toEmail: user.email, status: "QUEUED" }, data: { status: "SKIPPED", lastError: "Konto gelöscht" } }),
    db.session.deleteMany({ where: { userId } }),
    db.pushSubscription.deleteMany({ where: { userId } }),
    db.passkey.deleteMany({ where: { userId } }),
    db.passkeyChallenge.deleteMany({ where: { userId } }),
    db.authToken.deleteMany({ where: { userId } }),
    db.notificationPreference.deleteMany({ where: { userId } }),
    db.chatMember.deleteMany({ where: { userId } }),
    db.programFavorite.deleteMany({ where: { userId } }),
    db.targetFavorite.deleteMany({ where: { userId } }),
    db.invitation.deleteMany({ where: { email: user.email, acceptedAt: null } }),
    // Offene Beitrittsanfragen haben keine Geschichte: ganz entfernen.
    db.membership.deleteMany({ where: { userId, status: "PENDING" } }),
    // Mitgliedschaften enden; Beitragsrechnungen bleiben über membershipId verknüpft.
    db.membership.updateMany({ where: { userId, status: { not: "LEFT" } }, data: { status: "LEFT", leftAt: today } }),
    db.membership.updateMany({ where: { userId }, data: { role: "MEMBER", licenseNumber: null, guardianName: null, guardianEmail: null, guardianPhone: null, adminNote: null, householdId: null } }),
    // Kursanmeldungen: Präsenz und Resultate bleiben (NDS), Personalien werden entfernt.
    db.courseParticipant.updateMany({
      where: { userId },
      data: {
        firstName: DELETED_FIRST_NAME, lastName: DELETED_LAST_NAME, birthDate: null, email: null, phone: null, street: null, zip: null, city: null,
        guardianName: null, guardianEmail: null, guardianPhone: null, note: null,
      },
    }),
    // Waffenausleihen bleiben als Nachweis (Waffengesetz), ohne Namenskopie.
    db.weaponLoan.updateMany({ where: { userId }, data: { borrowerName: null } }),
    db.rangeDay.updateMany({ where: { dutyUserId: userId }, data: { dutyName: DELETED_USER_NAME } }),
    db.qualification.updateMany({ where: { userId }, data: { number: null, note: null } }),
    // Zugeordnete Gäste: der erhaltene Gastname ist der Name der gelöschten Person
    db.matchParticipant.updateMany({ where: { userId, guestName: { not: null } }, data: { guestName: null } }),
    db.rangeVisit.updateMany({ where: { userId }, data: { note: null } }),
    // Papierkorb: gelöschte Durchgänge bleiben bis zum Ablauf zurückholbar, ohne Namen der Person
    db.feePayment.updateMany({ where: { createdById: userId }, data: { createdByName: DELETED_USER_NAME } }),
    db.paymentRefund.updateMany({ where: { createdById: userId }, data: { createdByName: DELETED_USER_NAME } }),
    db.trashItem.updateMany({ where: { deletedById: userId }, data: { deletedByName: DELETED_USER_NAME } }),
    db.kioskEntry.deleteMany({ where: { userId, billedInvoiceId: null, paidCash: false } }),
    // Claude: Nutzungsprotokoll bleibt für die Abrechnung des Vereins, aber ohne Personenbezug;
    // persönliche Zwischenspeicher (Trainingsauswertungen) werden gelöscht; Vereinsentwürfe
    // (z.B. Jahresbericht mit Änderungen des Vorstands) bleiben erhalten, nur ohne Personenbezug.
    // Meldungen an den Betreiber können Personendaten im Text enthalten: ganz entfernen.
    db.feedback.deleteMany({ where: { userId } }),
    db.aiUsage.updateMany({ where: { userId }, data: { userId: null } }),
    db.aiCache.deleteMany({ where: { userId, feature: "coach" } }),
    db.aiCache.updateMany({ where: { userId }, data: { userId: null } }),
    db.contentTranslation.updateMany({ where: { updatedById: userId }, data: { updatedById: null } }),
    db.user.update({
      where: { id: userId },
      data: {
        name: DELETED_USER_NAME,
        email: deletedEmailFor(userId),
        passwordHash: randomHash,
        isSuperAdmin: false,
        street: null, zip: null, city: null, phone: null, birthDate: null,
        avatarPath: null, calendarToken: null,
        totpSecretEnc: null, totpEnabledAt: null, passwordSetAt: null,
        locale: "de", themePref: "system",
        deletedAt: now,
      },
    }),
  ]);

  if (user.avatarPath) {
    try {
      await deleteStoredFile(user.avatarPath);
    } catch (e) {
      console.warn(`[privacy] Profilbild von ${userId} nicht gelöscht:`, e instanceof Error ? e.message : e);
    }
  }
  return { email: user.email, name: user.name, locale: user.locale, avatarPath: user.avatarPath };
}

/** Bestätigung an die bisherige Adresse (mit Ausnahme von Testadressen). */
export async function sendAccountDeletedMail(to: { email: string; name: string; locale: string }) {
  try {
    if (to.email.endsWith(".invalid")) return;
    const t = getT(to.locale);
    const mail = renderMail({
      locale: to.locale,
      title: t("ops.accountDeleted.title"),
      paragraphs: [t("mail.greeting", { name: to.name }), t("ops.accountDeleted.p1"), t("ops.accountDeleted.p2"), t("ops.accountDeleted.p3")],
      footer: t("mail.footer"),
    });
    await enqueueMail({ kind: "account-deleted", to: to.email, toName: to.name, subject: t("ops.accountDeleted.subject"), html: mail.html, text: mail.text, replyTo: null });
  } catch (e) {
    console.warn("[privacy] Bestätigungsmail nicht eingereiht:", e instanceof Error ? e.message : e);
  }
}

/** Audit-Eintrag für eine Kontolöschung (ohne Personendaten). */
/**
 * Vereine, die von einer Kontolöschung betroffen sind – vor pseudonymizeUser lesen, weil dort
 * offene Beitrittsanfragen (PENDING) gelöscht werden und sonst im Verein spurlos verschwinden.
 */
export async function accountDeletionTenants(userId: string): Promise<{ memberTenantIds: string[]; pending: Array<{ tenantId: string; membershipId: string }> }> {
  const rows = await db.membership.findMany({ where: { userId, status: { not: "LEFT" } }, select: { id: true, tenantId: true, status: true } });
  return {
    memberTenantIds: rows.filter((r) => r.status !== "PENDING").map((r) => r.tenantId),
    pending: rows.filter((r) => r.status === "PENDING").map((r) => ({ tenantId: r.tenantId, membershipId: r.id })),
  };
}

export async function auditAccountDeletion(userId: string, tenants: { memberTenantIds: string[]; pending: Array<{ tenantId: string; membershipId: string }> }) {
  await audit({ actorId: userId, actorName: DELETED_USER_NAME, action: "user.delete.self", entity: "User", entityId: userId, detail: "Konto pseudonymisiert" });
  for (const tenantId of tenants.memberTenantIds) {
    await audit({ tenantId, actorId: userId, actorName: DELETED_USER_NAME, action: "member.delete.self", entity: "User", entityId: userId, detail: "Konto gelöscht, Mitgliedschaft beendet" });
  }
  for (const p of tenants.pending) {
    await audit({ tenantId: p.tenantId, actorId: userId, actorName: DELETED_USER_NAME, action: "member.join.withdraw", entity: "Membership", entityId: p.membershipId, detail: "Beitrittsanfrage durch Kontolöschung zurückgezogen" });
  }
}

// ---------------------------------------------------------------------------
// Vereinsarchiv (Inhaber)
// ---------------------------------------------------------------------------

const d10 = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");
const dt = (d: Date | null | undefined) => (d ? d.toISOString().replace("T", " ").slice(0, 16) : "");

/** CSV-Dateien mit allen wesentlichen Daten eines Vereins (Mitglieder, Resultate, Anlässe, Buchungen, Rechnungen, Dateien). */
export async function buildTenantArchiveFiles(tenantId: string): Promise<Record<string, string>> {
  const [
    tenant, members, participants, events, bookings, feeInvoices, ammoOrders, files,
    rangeVisits, rangeDays, qualifications, courseParticipants, weaponLoans, shiftAssignments, workLogs, incidents, kioskEntries,
    aiSettings, aiUsage,
  ] = await Promise.all([
    db.tenant.findUnique({ where: { id: tenantId }, select: { name: true, slug: true, city: true, canton: true, createdAt: true } }),
    db.membership.findMany({
      where: { tenantId },
      select: { role: true, status: true, memberNumber: true, licenseNumber: true, joinedAt: true, leftAt: true, guardianName: true, guardianEmail: true, guardianPhone: true, workHoursExempt: true, createdAt: true, feeCategory: { select: { name: true } }, household: { select: { name: true } }, user: { select: { name: true, email: true, phone: true, street: true, zip: true, city: true, birthDate: true, deletedAt: true } } },
      orderBy: { user: { name: "asc" } },
    }),
    db.matchParticipant.findMany({
      where: { match: { tenantId } },
      select: { guestName: true, total: true, zeros: true, isOfficial: true, attempt: true, passed: true, verifiedAt: true, user: { select: { name: true } }, match: { select: { date: true, title: true, status: true, finishedAt: true, program: { select: { name: true } } } } },
      orderBy: [{ match: { date: "desc" } }, { sortOrder: "asc" }],
    }),
    db.event.findMany({
      where: { tenantId },
      select: { title: true, kind: true, startsAt: true, endsAt: true, allDay: true, location: true, isCancelled: true, capacity: true, _count: { select: { rsvps: true } } },
      orderBy: { startsAt: "desc" },
    }),
    db.booking.findMany({
      where: { tenantId },
      select: { startsAt: true, endsAt: true, persons: true, isFlatRate: true, status: true, paymentMethod: true, paymentStatus: true, basePriceCents: true, priceRuleLabel: true, discountCents: true, totalCents: true, currency: true, note: true, createdAt: true, paidAt: true, user: { select: { name: true, email: true } }, guestName: true, guestEmail: true, guestPhone: true, guestAnonymizedAt: true, resource: { select: { name: true } }, invoice: { select: { number: true, issuedAt: true, dueAt: true, status: true, amountCents: true, reference: true, paidAt: true } } },
      orderBy: { startsAt: "desc" },
    }),
    db.feeInvoice.findMany({
      where: { tenantId },
      select: { number: true, year: true, memberName: true, memberEmail: true, categoryName: true, amountCents: true, paidCents: true, currency: true, issuedAt: true, dueAt: true, status: true, reference: true, paidAt: true, paymentNote: true, remindedAt: true },
      orderBy: [{ year: "desc" }, { number: "asc" }],
    }),
    db.ammoOrder.findMany({
      where: { tenantId },
      select: { status: true, totalCents: true, currency: true, invoiceNumber: true, invoiceIssuedAt: true, dueAt: true, paymentStatus: true, paidAt: true, reference: true, issuedAt: true, createdAt: true, user: { select: { name: true } }, items: { select: { productName: true, quantity: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.storedFile.findMany({
      where: { tenantId },
      select: { name: true, mimeType: true, sizeBytes: true, provider: true, context: true, createdAt: true, folder: { select: { name: true } }, uploadedBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.rangeVisit.findMany({
      where: { tenantId },
      select: { checkedInAt: true, checkedOutAt: true, lane: true, discipline: true, guestName: true, guestBirthYear: true, guestIdChecked: true, rulesAcceptedAt: true, note: true, user: { select: { name: true } } },
      orderBy: { checkedInAt: "desc" },
    }),
    db.rangeDay.findMany({
      where: { tenantId },
      select: { date: true, dutyName: true, openedAt: true, closedAt: true, usedAm: true, usedPm: true, usedEvening: true, notes: true, resource: { select: { name: true } } },
      orderBy: { date: "desc" },
    }),
    db.qualification.findMany({
      where: { tenantId },
      select: { kind: true, label: true, number: true, validFrom: true, validUntil: true, note: true, createdAt: true, user: { select: { name: true } } },
      orderBy: [{ kind: "asc" }, { createdAt: "desc" }],
    }),
    db.courseParticipant.findMany({
      where: { course: { tenantId } },
      select: {
        firstName: true, lastName: true, birthDate: true, email: true, phone: true, status: true, createdAt: true,
        course: { select: { name: true, year: true } },
        attendance: { select: { present: true } },
        results: { select: { label: true, score: true, passed: true } },
      },
      orderBy: [{ course: { year: "desc" } }, { lastName: "asc" }],
    }),
    db.weaponLoan.findMany({
      where: { tenantId },
      select: { loanedAt: true, dueAt: true, returnedAt: true, shots: true, isMinor: true, onSiteOnly: true, reportDueAt: true, reportedAt: true, borrowerName: true, note: true, user: { select: { name: true } }, weapon: { select: { name: true, serialNumber: true } } },
      orderBy: { loanedAt: "desc" },
    }),
    db.shiftAssignment.findMany({
      where: { shift: { tenantId } },
      select: { status: true, hours: true, user: { select: { name: true } }, shift: { select: { title: true, startsAt: true, endsAt: true } } },
      orderBy: { shift: { startsAt: "desc" } },
    }),
    db.workLog.findMany({
      where: { tenantId },
      select: { date: true, hours: true, description: true, approvedAt: true, user: { select: { name: true } } },
      orderBy: { date: "desc" },
    }),
    db.incident.findMany({
      where: { tenantId },
      select: { occurredAt: true, kind: true, severity: true, location: true, description: true, persons: true, measures: true, status: true },
      orderBy: { occurredAt: "desc" },
    }),
    db.kioskEntry.findMany({
      where: { tenantId },
      select: { createdAt: true, userId: true, guestName: true, productName: true, quantity: true, unitPriceCents: true, totalCents: true, paidCash: true, billedInvoiceId: true },
      orderBy: { createdAt: "desc" },
      take: 100_000,
    }),
    // Claude-Einstellungen ohne Schlüssel (apiKeyEnc/keyHint werden nie gelesen) und Verbrauch nach Monat/Funktion
    db.tenantAiSettings.findUnique({
      where: { tenantId },
      select: { enabled: true, model: true, features: true, memberAccess: true, monthlyTokenLimit: true, consentAt: true, updatedAt: true, apiKeyEnc: false },
    }),
    db.aiUsage.findMany({
      where: { tenantId },
      select: { feature: true, inputTokens: true, outputTokens: true, cacheReadTokens: true, cacheWriteTokens: true, ok: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      take: 200_000,
    }),
  ]);
  if (!tenant) return {};
  const [eventGuests, polls, contests] = await Promise.all([
    db.eventGuest.findMany({ where: { tenantId }, select: { name: true, email: true, phone: true, persons: true, note: true, status: true, source: true, createdAt: true, anonymizedAt: true, unitPriceCents: true, payments: { select: { status: true, amountCents: true, refundedCents: true } }, cash: { select: { amountCents: true } }, event: { select: { title: true, startsAt: true } } }, orderBy: { createdAt: "desc" } }),
    db.poll.findMany({ where: { tenantId }, select: { title: true, kind: true, anonymous: true, createdAt: true, closesAt: true, closedAt: true, options: { orderBy: { sortOrder: "asc" }, select: { label: true, votes: { select: { value: true } } } } }, orderBy: { createdAt: "desc" } }),
    db.contest.findMany({
      where: { tenantId },
      select: { name: true, kind: true, startsOn: true, endsOn: true, isPublished: true, program: { select: { name: true } }, members: { select: { team: { select: { name: true } }, user: { select: { name: true } } } }, entries: { orderBy: { seed: "asc" }, select: { seed: true, guestName: true, user: { select: { name: true } } } } },
      orderBy: { startsOn: "desc" },
    }),
  ]);
  // Schlüssel nur als ja/nein (eigene Abfrage, damit der verschlüsselte Wert nie in den Export gelangt).
  const aiHasKey = (await db.tenantAiSettings.count({ where: { tenantId, apiKeyEnc: { not: null } } })) > 0;
  // KioskEntry hat keine Relation zu User/FeeInvoice: Namen und Rechnungsnummern nachschlagen.
  const kioskUserIds = [...new Set(kioskEntries.map((k) => k.userId).filter((id): id is string => !!id))];
  const kioskInvoiceIds = [...new Set(kioskEntries.map((k) => k.billedInvoiceId).filter((id): id is string => !!id))];
  const [kioskUsers, kioskInvoices] = await Promise.all([
    kioskUserIds.length ? db.user.findMany({ where: { id: { in: kioskUserIds } }, select: { id: true, name: true } }) : Promise.resolve([]),
    kioskInvoiceIds.length ? db.feeInvoice.findMany({ where: { id: { in: kioskInvoiceIds }, tenantId }, select: { id: true, number: true } }) : Promise.resolve([]),
  ]);
  const kioskUserName = new Map(kioskUsers.map((u) => [u.id, u.name]));
  const kioskInvoiceNumber = new Map(kioskInvoices.map((i) => [i.id, i.number]));

  const out: Record<string, string> = {};
  out["mitglieder.csv"] = toCsv([
    ["Name", "E-Mail", "Telefon", "Strasse", "PLZ", "Ort", "Geburtsdatum", "Rolle", "Status", "Mitgliedernummer", "Lizenz", "Eintritt", "Austritt", "Beitragskategorie", "Haushalt", "Gesetzliche Vertretung", "E-Mail Vertretung", "Telefon Vertretung", "Arbeitsstunden befreit", "Erfasst"],
    ...members.map((m) => [
      m.user.name, m.user.deletedAt ? "" : m.user.email, m.user.phone, m.user.street, m.user.zip, m.user.city, d10(m.user.birthDate),
      m.role, m.status, m.memberNumber, m.licenseNumber, d10(m.joinedAt), d10(m.leftAt), m.feeCategory?.name, m.household?.name,
      m.guardianName, m.guardianEmail, m.guardianPhone, m.workHoursExempt ? "ja" : "nein", d10(m.createdAt),
    ]),
  ]);
  out["resultate.csv"] = toCsv([
    ["Datum", "Programm", "Titel", "Schütze", "Gast", "Total", "Nuller", "Amtlich", "Versuch", "Bestanden", "Bestätigt", "Status", "Abgeschlossen"],
    ...participants.map((p) => [
      d10(p.match.date), p.match.program.name, p.match.title, p.user?.name ?? "", p.guestName, p.total, p.zeros,
      p.isOfficial ? "ja" : "nein", p.attempt, p.passed == null ? "" : p.passed ? "ja" : "nein", dt(p.verifiedAt), p.match.status, dt(p.match.finishedAt),
    ]),
  ]);
  out["anlaesse.csv"] = toCsv([
    ["Beginn", "Ende", "Ganztägig", "Titel", "Art", "Ort", "Plätze", "Anmeldungen", "Abgesagt"],
    ...events.map((e) => [dt(e.startsAt), dt(e.endsAt), e.allDay ? "ja" : "nein", e.title, e.kind, e.location, e.capacity, e._count.rsvps, e.isCancelled ? "ja" : "nein"]),
  ]);
  out["anmeldungen-ohne-konto.csv"] = toCsv([
    ["Anlass", "Beginn", "Name", "E-Mail", "Telefon", "Personen", "Status", "Eingetragen durch", "Bemerkung", "Angemeldet am", "Angaben gelöscht am", "Preis pro Person", "Bezahlt online", "Bezahlt bar"],
    ...eventGuests.map((g) => [g.event.title, dt(g.event.startsAt), g.name, g.email, g.phone, g.persons, g.status, g.source === "CLUB" ? "Verein" : "selbst", g.note, dt(g.createdAt), dt(g.anonymizedAt), g.unitPriceCents ? (g.unitPriceCents / 100).toFixed(2) : "",
      (g.payments.reduce((a, p) => a + (p.status === "PAID" || p.status === "REFUNDED" ? p.amountCents - p.refundedCents : 0), 0) / 100).toFixed(2), (g.cash.reduce((a, c) => a + c.amountCents, 0) / 100).toFixed(2)]),
  ]);
  // Umfragen nur mit Zahlen: Bei anonymen darf niemand sehen, wer was gewählt hat.
  const votesOf = (o: { votes: Array<{ value: string }> }, value: string) => o.votes.filter((v) => v.value === value).length;
  out["umfragen.csv"] = toCsv([
    ["Umfrage", "Art", "Anonym", "Erstellt", "Ende", "Antwort", "Ja", "Vielleicht", "Nein"],
    ...polls.flatMap((p) => p.options.map((o) => [p.title, p.kind === "DATE" ? "Terminsuche" : "Auswahl", p.anonymous ? "ja" : "nein", dt(p.createdAt), dt(p.closedAt ?? p.closesAt), o.label, votesOf(o, "YES"), votesOf(o, "MAYBE"), votesOf(o, "NO")])),
  ]);
  out["gruppen-und-cup.csv"] = toCsv([
    ["Wettkampf", "Art", "Programm", "Von", "Bis", "Veröffentlicht", "Gruppe", "Startplatz", "Person"],
    ...contests.flatMap((c) => {
      const head = [c.name, c.kind === "TEAM" ? "Gruppen" : "Cup", c.program.name, d10(c.startsOn), d10(c.endsOn), c.isPublished ? "ja" : "nein"];
      return [...c.members.map((m) => [...head, m.team.name, "", m.user.name]), ...c.entries.map((e) => [...head, "", e.seed, e.user?.name ?? e.guestName ?? ""])];
    }),
  ]);
  out["reservationen.csv"] = toCsv([
    ["Beginn", "Ende", "Ressource", "Person", "E-Mail", "Personen", "Pauschal", "Status", "Zahlungsart", "Zahlungsstatus", "Grundpreis", "Preisregel", "Rabatt", "Total", "Währung", "Rechnung", "Bezahlt am", "Bemerkung", "Erfasst", "Telefon (ohne Konto)", "Angaben gelöscht am"],
    ...bookings.map((b) => [
      dt(b.startsAt), dt(b.endsAt), b.resource.name, b.user?.name ?? b.guestName ?? "", b.user?.email.endsWith(".invalid") ? "" : b.user?.email ?? b.guestEmail, b.persons, b.isFlatRate ? "ja" : "nein",
      b.status, b.paymentMethod, b.paymentStatus, chf(b.basePriceCents), b.priceRuleLabel, chf(b.discountCents), chf(b.totalCents), b.currency, b.invoice?.number, dt(b.paidAt), b.note, dt(b.createdAt), b.guestPhone, dt(b.guestAnonymizedAt),
    ]),
  ]);
  out["rechnungen-beitraege.csv"] = toCsv([
    ["Nummer", "Jahr", "Name", "E-Mail", "Kategorie", "Betrag", "Währung", "Ausgestellt", "Fällig", "Status", "Bezahlt am", "QR-Referenz", "Gemahnt", "Zahlungsnotiz", "Davon als Teilzahlung"],
    ...feeInvoices.map((f) => [f.number, f.year, f.memberName, f.memberEmail, f.categoryName, chf(f.amountCents), f.currency, d10(f.issuedAt), d10(f.dueAt), f.status, d10(f.paidAt), f.reference, d10(f.remindedAt), f.paymentNote, chf(f.paidCents)]),
  ]);
  out["rechnungen-reservationen.csv"] = toCsv([
    ["Nummer", "Person", "Ressource", "Betrag", "Ausgestellt", "Fällig", "Status", "Bezahlt am", "QR-Referenz"],
    ...bookings.filter((b) => b.invoice).map((b) => [b.invoice!.number, b.user?.name ?? "", b.resource.name, chf(b.invoice!.amountCents), d10(b.invoice!.issuedAt), d10(b.invoice!.dueAt), b.invoice!.status, d10(b.invoice!.paidAt), b.invoice!.reference]),
  ]);
  out["rechnungen-munition.csv"] = toCsv([
    ["Rechnungsnummer", "Person", "Bestellt", "Ausgegeben", "Artikel", "Betrag", "Währung", "Status", "Zahlungsstatus", "Rechnung vom", "Fällig", "Bezahlt am", "QR-Referenz"],
    ...ammoOrders.map((o) => [o.invoiceNumber, o.user?.name ?? "", dt(o.createdAt), dt(o.issuedAt), o.items.map((i) => `${i.quantity}× ${i.productName}`).join(", "), chf(o.totalCents), o.currency, o.status, o.paymentStatus, d10(o.invoiceIssuedAt), d10(o.dueAt), d10(o.paidAt), o.reference]),
  ]);
  out["dateien.csv"] = toCsv([
    ["Name", "Ordner", "Typ", "Grösse (Bytes)", "Speicher", "Bereich", "Hochgeladen von", "Hochgeladen am"],
    ...files.map((f) => [f.name, f.folder?.name ?? "", f.mimeType, f.sizeBytes, f.provider, f.context, f.uploadedBy?.name ?? "", dt(f.createdAt)]),
  ]);
  const yn = (b: boolean) => (b ? "ja" : "nein");
  out["standbuch.csv"] = toCsv([
    ["Eingecheckt", "Ausgecheckt", "Person", "Gast", "Gast Jahrgang", "Ausweis geprüft", "Scheibe/Bahn", "Disziplin", "Standordnung akzeptiert", "Bemerkung"],
    ...rangeVisits.map((v) => [dt(v.checkedInAt), dt(v.checkedOutAt), v.user?.name ?? "", v.guestName, v.guestBirthYear, yn(v.guestIdChecked), v.lane, v.discipline, dt(v.rulesAcceptedAt), v.note]),
  ]);
  out["standdienste.csv"] = toCsv([
    ["Datum", "Anlage", "Standdienst", "Geöffnet", "Geschlossen", "Vormittag", "Nachmittag", "Abend", "Notizen"],
    ...rangeDays.map((r) => [d10(r.date), r.resource?.name ?? "", r.dutyName, dt(r.openedAt), dt(r.closedAt), yn(r.usedAm), yn(r.usedPm), yn(r.usedEvening), r.notes]),
  ]);
  out["qualifikationen.csv"] = toCsv([
    ["Person", "Art", "Bezeichnung", "Nummer", "Gültig ab", "Gültig bis", "Notiz", "Erfasst"],
    ...qualifications.map((q) => [q.user.name, q.kind, q.label, q.number, d10(q.validFrom), d10(q.validUntil), q.note, d10(q.createdAt)]),
  ]);
  out["kurse.csv"] = toCsv([
    ["Kurs", "Jahr", "Vorname", "Nachname", "Geburtsdatum", "E-Mail", "Telefon", "Status", "Anwesend", "Lektionen", "Resultate", "Angemeldet"],
    ...courseParticipants.map((c) => [
      c.course.name, c.course.year, c.firstName, c.lastName, d10(c.birthDate), c.email, c.phone, c.status,
      c.attendance.filter((a) => a.present).length, c.attendance.length,
      c.results.map((r) => `${r.label}: ${r.score ?? "–"}${r.passed ? " (bestanden)" : ""}`).join(", "), d10(c.createdAt),
    ]),
  ]);
  out["waffenausleihen.csv"] = toCsv([
    ["Ausgeliehen", "Waffe", "Seriennummer", "Person", "Minderjährig", "Nur am Stand", "Fällig", "Zurück", "Schüsse", "Meldefrist", "Gemeldet", "Notiz"],
    ...weaponLoans.map((l) => [
      dt(l.loanedAt), l.weapon.name, l.weapon.serialNumber, l.user?.name ?? l.borrowerName ?? "", yn(l.isMinor), yn(l.onSiteOnly),
      dt(l.dueAt), dt(l.returnedAt), l.shots, d10(l.reportDueAt), d10(l.reportedAt), l.note,
    ]),
  ]);
  out["helfereinsaetze.csv"] = toCsv([
    ["Beginn", "Ende", "Schicht", "Person", "Status", "Stunden"],
    ...shiftAssignments.map((a) => [dt(a.shift.startsAt), dt(a.shift.endsAt), a.shift.title, a.user.name, a.status, a.hours]),
  ]);
  out["arbeitsstunden.csv"] = toCsv([
    ["Datum", "Person", "Stunden", "Beschreibung", "Bestätigt am"],
    ...workLogs.map((w) => [d10(w.date), w.user.name, w.hours, w.description, dt(w.approvedAt)]),
  ]);
  out["vorfaelle.csv"] = toCsv([
    ["Zeitpunkt", "Art", "Schwere", "Ort", "Beschreibung", "Beteiligte", "Massnahmen", "Status"],
    ...incidents.map((i) => [dt(i.occurredAt), i.kind, i.severity, i.location, i.description, i.persons, i.measures, i.status]),
  ]);
  out["schuetzenstube.csv"] = toCsv([
    ["Zeitpunkt", "Person", "Gast", "Produkt", "Menge", "Einzelpreis", "Total", "Status", "Rechnung"],
    ...kioskEntries.map((k) => [
      dt(k.createdAt), k.userId ? (kioskUserName.get(k.userId) ?? "") : "", k.guestName, k.productName, k.quantity, chf(k.unitPriceCents), chf(k.totalCents),
      k.paidCash ? "bar" : k.billedInvoiceId ? "verrechnet" : "offen", k.billedInvoiceId ? (kioskInvoiceNumber.get(k.billedInvoiceId) ?? "") : "",
    ]),
  ]);
  out["claude-einstellungen.csv"] = toCsv([
    ["Eingeschaltet", "Schlüssel hinterlegt", "Modell", "Funktionen", "Zugang Mitglieder", "Monatslimite (Tokens)", "Zustimmung am", "Geändert"],
    ...(aiSettings
      ? [[yn(aiSettings.enabled), yn(aiHasKey), aiSettings.model, aiSettings.features, aiSettings.memberAccess, aiSettings.monthlyTokenLimit, dt(aiSettings.consentAt), dt(aiSettings.updatedAt)]]
      : []),
  ]);
  const aiMonths = new Map<string, { month: string; feature: string; requests: number; failed: number; input: number; output: number; cacheRead: number; cacheWrite: number }>();
  for (const u of aiUsage) {
    const month = u.createdAt.toISOString().slice(0, 7);
    const k = `${month}|${u.feature}`;
    const row = aiMonths.get(k) ?? { month, feature: u.feature, requests: 0, failed: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    row.requests++;
    if (!u.ok) row.failed++;
    row.input += u.inputTokens;
    row.output += u.outputTokens;
    row.cacheRead += u.cacheReadTokens;
    row.cacheWrite += u.cacheWriteTokens;
    aiMonths.set(k, row);
  }
  out["claude-verbrauch.csv"] = toCsv([
    ["Monat (UTC)", "Funktion", "Anfragen", "Davon fehlgeschlagen", "Input-Tokens", "Output-Tokens", "Cache gelesen", "Cache geschrieben", "Total Tokens"],
    ...[...aiMonths.values()].map((m) => [m.month, m.feature, m.requests, m.failed, m.input, m.output, m.cacheRead, m.cacheWrite, m.input + m.output + m.cacheRead + m.cacheWrite]),
  ]);
  out["LIESMICH.txt"] = [
    `Vereinsarchiv ${tenant.name} (${tenant.slug})`,
    `Erstellt: ${new Date().toISOString()}`,
    "",
    "CSV-Dateien mit Semikolon und UTF-8 (öffnen direkt in Excel/Numbers/LibreOffice).",
    "Zeitangaben in UTC. Beträge in Franken.",
    "Die Dateien der Dateiablage selbst sind nicht enthalten, nur deren Liste (dateien.csv).",
    "Claude: Einstellungen ohne API-Schlüssel (claude-einstellungen.csv) und Verbrauch pro Monat (claude-verbrauch.csv).",
    "",
    "Enthält Personendaten: bitte sicher aufbewahren und nicht weitergeben.",
  ].join("\r\n");
  return out;
}
