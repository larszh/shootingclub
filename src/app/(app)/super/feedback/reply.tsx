"use client";

import { useActionState } from "react";
import { Check, ChevronDown, RotateCcw, Send } from "lucide-react";
import { Alert, Field, Textarea } from "@/components/ui";
import { ActionButton } from "@/components/ui/action-button";
import { SubmitButton, submitKeepingValues } from "@/components/ui/form";
import { useT } from "@/components/locale";
import { replyFeedbackAction, setFeedbackDoneAction } from "@/modules/feedback/actions";
import { FEEDBACK_MAX } from "@/modules/feedback/types";

export function FeedbackReply({ id, reply, done, canReply }: { id: string; reply: string | null; done: boolean; canReply: boolean }) {
  const t = useT();
  const [state, action, pending] = useActionState(replyFeedbackAction.bind(null, id), null);
  return (
    <div className="mt-3 border-t border-line pt-3">
      {reply ? <p className="mb-2 whitespace-pre-line break-words rounded-control bg-surface-2 px-3 py-2.5 text-[15px]">{reply}</p> : null}
      {canReply && !reply ? (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-medium">{t("club.feedback.replyButton")} <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden /></summary>
          <form onSubmit={submitKeepingValues(action)} className="space-y-3 pb-2">
            <Field label={t("club.feedback.replyLabel")}><Textarea name="reply" required maxLength={FEEDBACK_MAX} className="min-h-24" /></Field>
            {state && !state.ok ? <Alert>{state.error}</Alert> : null}
            <SubmitButton pending={pending}><Send className="h-4 w-4" aria-hidden /> {t("club.feedback.replySend")}</SubmitButton>
          </form>
        </details>
      ) : null}
      <ActionButton variant="ghost" className="-ml-4" action={() => setFeedbackDoneAction(id, !done)} refresh>
        {done ? <RotateCcw className="h-4 w-4" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />} {t(done ? "club.feedback.reopen" : "club.feedback.done")}
      </ActionButton>
    </div>
  );
}
