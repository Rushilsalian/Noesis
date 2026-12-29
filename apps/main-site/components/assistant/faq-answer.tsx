'use client';

import Link from 'next/link';
import type { FaqEntry, InstallProduct } from '../../lib/assistant/schemas';
import { AnswerCard } from './answer-card';

const actionButton =
  'inline-flex min-h-8 w-fit items-center rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground hover:bg-muted';

/** A curated FAQ answer as a card, with its optional install or contact action. */
export function FaqAnswer({
  faq,
  lab,
  onInstall,
  onNavigate,
}: {
  faq: FaqEntry;
  lab: boolean;
  onInstall: (product: InstallProduct) => void;
  onNavigate: () => void;
}) {
  const action = faq.action;
  return (
    <AnswerCard heading={faq.questions[0]} text={faq.answer} source={faq.source} lab={lab} onNavigate={onNavigate}>
      {action?.kind === 'install' ? (
        <button type="button" className={actionButton} onClick={() => onInstall(action.product)}>
          Open the install helper
        </button>
      ) : null}
      {action?.kind === 'contact' ? (
        <Link href="/contact" onClick={onNavigate} className={actionButton}>
          Contact us
        </Link>
      ) : null}
    </AnswerCard>
  );
}

/** Tappable question suggestions. */
export function QuestionChips({
  faqs,
  onPick,
  firstAutofocus,
}: {
  faqs: readonly FaqEntry[];
  onPick: (faq: FaqEntry) => void;
  firstAutofocus?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {faqs.map((faq, i) => (
        <li key={faq.id}>
          <button
            type="button"
            onClick={() => onPick(faq)}
            data-autofocus={firstAutofocus && i === 0 ? '' : undefined}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-left text-sm text-pretty text-foreground hover:bg-muted"
          >
            {faq.questions[0]}
          </button>
        </li>
      ))}
    </ul>
  );
}
