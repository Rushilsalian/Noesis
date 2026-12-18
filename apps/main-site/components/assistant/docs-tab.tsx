'use client';

import { useMemo, useState } from 'react';
import { faqEntries } from '../../content/assistant/faq';
import { questionPools } from '../../content/assistant/questions';
import { drawQuestions } from '../../lib/assistant/questions';
import type { FaqEntry, InstallProduct } from '../../lib/assistant/schemas';
import { FaqAnswer, QuestionChips } from './faq-answer';

const QUESTION_COUNT = 4;

/** One random seed per page session; module state survives client-side navigation, so the set stays stable. */
let sessionSeed: number | null = null;
export function getSessionSeed(): number {
  if (sessionSeed === null) sessionSeed = Math.floor(Math.random() * 2 ** 31);
  return sessionSeed;
}

/** FAQ entries drawn for a route. Client-only (the panel never server-renders), so no hydration mismatch. */
export function useDrawnQuestions(route: string, count = QUESTION_COUNT): FaqEntry[] {
  return useMemo(() => {
    const byId = new Map(faqEntries.map((f) => [f.id, f]));
    return drawQuestions(questionPools, route, getSessionSeed(), count)
      .map((id) => byId.get(id))
      .filter((f): f is FaqEntry => f !== undefined);
  }, [route, count]);
}

export function DocsTab({
  questions,
  labFaqIds,
  pinnedFaqId,
  pinNonce,
  onInstall,
  onNavigate,
}: {
  questions: readonly FaqEntry[];
  labFaqIds: ReadonlySet<string>;
  pinnedFaqId: string | undefined;
  pinNonce: number;
  onInstall: (product: InstallProduct) => void;
  onNavigate: () => void;
}) {
  const [selected, setSelected] = useState<FaqEntry | null>(null);
  const [appliedPin, setAppliedPin] = useState(0);
  if (pinNonce !== appliedPin) {
    setAppliedPin(pinNonce);
    if (pinnedFaqId) setSelected(faqEntries.find((f) => f.id === pinnedFaqId) ?? null);
  }

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
      <p className="text-sm text-pretty text-muted-foreground">
        Common questions for this page. Each answer links to the section it comes from.
      </p>
      {questions.length > 0 ? (
        <QuestionChips faqs={questions} onPick={setSelected} firstAutofocus />
      ) : (
        <p className="text-sm text-muted-foreground">No suggested questions for this page. Try the Chat tab.</p>
      )}
      {selected ? (
        <div role="status" aria-live="polite">
          <FaqAnswer faq={selected} lab={labFaqIds.has(selected.id)} onInstall={onInstall} onNavigate={onNavigate} />
        </div>
      ) : null}
    </div>
  );
}
