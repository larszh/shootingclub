export const FEEDBACK_KINDS = ["PROBLEM", "IDEA", "QUESTION"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const isFeedbackKind = (k: unknown): k is FeedbackKind => typeof k === "string" && (FEEDBACK_KINDS as readonly string[]).includes(k);
export const FEEDBACK_MAX = 3000;

/** Link zum Formular, z.B. von einer Fehlerseite aus. */
export function feedbackHref(opts: { from?: string | null; code?: string | null } = {}) {
  const p = new URLSearchParams();
  if (opts.from) p.set("from", opts.from);
  if (opts.code) p.set("code", opts.code);
  const q = p.toString();
  return `/help/feedback${q ? `?${q}` : ""}`;
}
