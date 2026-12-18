'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { faqEntries } from '../../content/assistant/faq';
import { DEBOUNCE_MS, MAX_QUERY_CHARS } from '../../lib/assistant/config';
import type { AnswerResult, FaqEntry, InstallProduct } from '../../lib/assistant/schemas';
import { AnswerCard } from './answer-card';
import { FaqAnswer, QuestionChips } from './faq-answer';
import type { Engine } from './use-engine';

type ChunkOf = Extract<AnswerResult, { kind: 'chunks' }>['chunks'][number]['chunk'];

/** FAQ chunks render as their curated FAQ answer (once per FAQ); anything else, or an unknown id, stays a plain chunk card. */
function chunkCards(chunks: readonly ChunkOf[]): { chunk: ChunkOf; faq: FaqEntry | null }[] {
  const seen = new Set<string>();
  const cards: { chunk: ChunkOf; faq: FaqEntry | null }[] = [];
  for (const chunk of chunks) {
    const faq = chunk.kind === 'faq' && chunk.faqId ? (faqEntries.find((f) => f.id === chunk.faqId) ?? null) : null;
    if (faq) {
      if (seen.has(faq.id)) continue;
      seen.add(faq.id);
    }
    cards.push({ chunk, faq });
  }
  return cards;
}

function resultCount(result: AnswerResult | null): string {
  if (!result) return '';
  switch (result.kind) {
    case 'faq':
      return '1 answer';
    case 'chunks': {
      const n = chunkCards(result.chunks.map((c) => c.chunk)).length;
      return `${n} ${n === 1 ? 'answer' : 'answers'}`;
    }
    case 'install':
      return 'Opening the install helper';
    case 'no-match':
      return 'No match found';
  }
}

export function ChatTab({
  engine,
  suggestions,
  pinnedFaqId,
  pinNonce,
  onInstall,
  onNavigate,
  inputRef,
}: {
  engine: Engine;
  suggestions: readonly FaqEntry[];
  pinnedFaqId: string | undefined;
  pinNonce: number;
  onInstall: (product: InstallProduct | null) => void;
  onNavigate: () => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const [input, setInput] = useState('');
  const [submitted, setSubmitted] = useState('');
  /** The last question sent with Enter or Ask. Its answer stays on screen after the input box is cleared. */
  const [asked, setAsked] = useState('');
  const [pinned, setPinned] = useState<FaqEntry | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const handledInstall = useRef<string>('');
  /** The query last sent with Enter or Ask: only an explicit submit hands over to the install helper. */
  const explicitQuery = useRef<string>('');

  // A nudge or docs chip can ask the chat to show one FAQ answer.
  const [appliedPin, setAppliedPin] = useState(0);
  if (pinNonce !== appliedPin) {
    setAppliedPin(pinNonce);
    if (pinnedFaqId) {
      setPinned(faqEntries.find((f) => f.id === pinnedFaqId) ?? null);
      setInput('');
      setSubmitted('');
      setAsked('');
    }
  }

  // Debounce typing; a newer query always supersedes an older one.
  useEffect(() => {
    window.clearTimeout(timer.current);
    const q = input.trim().slice(0, MAX_QUERY_CHARS);
    if (!q) return;
    timer.current = window.setTimeout(() => setSubmitted(q), DEBOUNCE_MS);
    return () => window.clearTimeout(timer.current);
  }, [input]);

  // While typing, the debounced text drives live results; with the box empty, the last asked question does.
  const active = input.trim() ? submitted : asked;
  const { answer, semantic } = engine;
  const [answered, setAnswered] = useState<{ query: string; value: AnswerResult } | null>(null);
  useEffect(() => {
    if (!answer || !active) return;
    let cancelled = false;
    void answer(active).then((value) => {
      if (!cancelled && value) setAnswered({ query: active, value });
    });
    return () => {
      cancelled = true;
    };
    // `semantic` is a dependency so a query answered by BM25 while the model loaded is asked again once it is ready.
  }, [answer, active, semantic]);
  // Only ever show the answer to the query that is current now.
  const result = answered && answered.query === active ? answered.value : null;

  useEffect(() => {
    // While typing, the install card below offers the helper; the tab only switches on an explicit submit.
    if (result?.kind === 'install' && handledInstall.current !== active && explicitQuery.current === active) {
      handledInstall.current = active;
      onInstall(result.product);
    }
  }, [result, active, onInstall]);

  function submitNow(): void {
    window.clearTimeout(timer.current);
    const q = input.trim().slice(0, MAX_QUERY_CHARS);
    if (!q) return;
    explicitQuery.current = q;
    setSubmitted(q);
    setAsked(q);
    setInput('');
    inputRef.current?.focus();
  }

  function pick(faq: FaqEntry): void {
    setInput('');
    setSubmitted('');
    setAsked('');
    setPinned(faq);
  }

  const showPinned = pinned !== null && !active;
  const loading = engine.status === 'loading' && active !== '';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        <p className="text-sm text-pretty text-muted-foreground">
          I am an automated assistant, not a person. I search the text on this site and link you to where it lives.
        </p>
        {engine.status === 'faq-only' ? (
          <p className="text-caption text-muted-foreground">Basic search: answering from common questions only.</p>
        ) : null}
        {/* Static label, outside the live region, so it is not announced on every query. */}
        {engine.status === 'ready' && engine.basicSearch ? (
          <p className="text-caption text-muted-foreground">Basic search</p>
        ) : null}

        {loading ? (
          <div aria-hidden="true" className="space-y-2">
            <div className="h-16 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
            <div className="h-16 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
          </div>
        ) : null}

        {!input.trim() && asked ? (
          <p className="text-sm text-foreground">
            <span className="text-muted-foreground">You asked: </span>
            {asked}
          </p>
        ) : null}

        {showPinned ? (
          <FaqAnswer faq={pinned} lab={engine.labFaqIds.has(pinned.id)} onInstall={onInstall} onNavigate={onNavigate} />
        ) : null}

        {result?.kind === 'faq' ? (
          <FaqAnswer faq={result.faq} lab={engine.labFaqIds.has(result.faq.id)} onInstall={onInstall} onNavigate={onNavigate} />
        ) : null}

        {result?.kind === 'chunks'
          ? chunkCards(result.chunks.map((c) => c.chunk)).map((card) =>
              card.faq ? (
                <FaqAnswer
                  key={`faq:${card.faq.id}`}
                  faq={card.faq}
                  lab={engine.labFaqIds.has(card.faq.id) || card.chunk.lab}
                  onInstall={onInstall}
                  onNavigate={onNavigate}
                />
              ) : (
                <AnswerCard
                  key={card.chunk.id}
                  heading={card.chunk.title}
                  text={card.chunk.text}
                  source={{ url: card.chunk.url, anchor: card.chunk.anchor, title: card.chunk.title }}
                  lab={card.chunk.lab}
                  onNavigate={onNavigate}
                />
              ),
            )
          : null}

        {result?.kind === 'install' ? (
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3.5 text-sm">
            <p className="text-pretty text-muted-foreground">
              This looks like an install question. The install helper has step-by-step commands.
            </p>
            <button
              type="button"
              onClick={() => onInstall(result.product)}
              className="inline-flex min-h-8 w-fit items-center rounded-md border border-border bg-background px-3 font-medium hover:bg-muted"
            >
              Open the install helper
            </button>
          </div>
        ) : null}

        {result?.kind === 'no-match' ? (
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 text-sm">
            <p className="text-pretty text-muted-foreground">
              I could not find a good answer to that on this site. A person can help:{' '}
              <Link href="/contact" onClick={onNavigate} className="font-medium text-primary underline-offset-4 hover:underline">
                contact Noesis
              </Link>
              . These may be close:
            </p>
            <QuestionChips faqs={result.suggestions.slice(0, 3)} onPick={pick} />
          </div>
        ) : null}

        {!result && !showPinned && !loading && !active ? (
          <div className="space-y-2">
            <p className="font-mono text-caption uppercase tracking-[0.12em] text-muted-foreground">Try asking</p>
            <QuestionChips faqs={suggestions} onPick={pick} />
          </div>
        ) : null}

        <div role="status" aria-live="polite" className="sr-only">
          {resultCount(result)}
        </div>
      </div>

      <div className="border-t border-border p-3">
        {/* Not a <form>: Enter is handled here so site-wide GTM form-submit triggers never see this input. */}
        <div className="flex gap-2">
          <label htmlFor="noesis-assistant-input" className="sr-only">
            Ask a question about Noesis
          </label>
          <input
            ref={inputRef}
            id="noesis-assistant-input"
            type="text"
            value={input}
            maxLength={MAX_QUERY_CHARS}
            data-autofocus=""
            autoComplete="off"
            enterKeyHint="send"
            placeholder="Ask about Lineage, GitQL, Embed..."
            onChange={(e) => {
              setPinned(null);
              setInput(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submitNow();
              }
            }}
            className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground sm:text-sm"
          />
          <button
            type="button"
            onClick={submitNow}
            className="h-10 shrink-0 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Ask
          </button>
        </div>
      </div>
    </div>
  );
}
