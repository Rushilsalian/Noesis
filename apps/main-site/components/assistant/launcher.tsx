'use client';

/**
 * "Ask Noesis" launcher (docs/specs/site-assistant.md §5). Deliberately tiny: it must not import zod, the
 * schemas runtime, content data or the panel statically. The panel and the nudge controller are separate
 * lazy chunks, so this file adds a button, a presence dot and a few listeners to every page.
 */
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { NudgeRule } from '../../lib/assistant/schemas';
import { NudgeBubble } from './nudge-bubble';
import { PANEL_ID, type PanelIntent } from './types';

const AssistantPanel = dynamic(() => import('./panel').then((m) => m.AssistantPanel), { ssr: false });

function whenIdle(fn: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: 2000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 200);
  return () => window.clearTimeout(id);
}

export function AssistantLauncher() {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [intent, setIntent] = useState<PanelIntent | null>(null);
  const [nudge, setNudge] = useState<NudgeRule | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const openedRef = useRef(false);
  const nonceRef = useRef(0);

  useEffect(() => whenIdle(() => setReady(true)), []);

  const openPanel = useCallback((next?: Omit<PanelIntent, 'nonce'>) => {
    openedRef.current = true;
    nonceRef.current += 1;
    setIntent({ mode: next?.mode ?? 'chat', product: next?.product, faqId: next?.faqId, nonce: nonceRef.current });
    setNudge(null);
    setLoaded(true);
    setOpen(true);
  }, []);

  const closePanel = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);

  // Alt+/ opens the assistant from anywhere.
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === '/') {
        e.preventDefault();
        openPanel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, openPanel]);

  // Nudge watcher: timers and a passive scroll listener only (lazy chunk, no network). Resets on route change.
  useEffect(() => {
    if (!ready || pathname.startsWith('/legal')) return;
    let cancelled = false;
    let stop: (() => void) | undefined;
    void import('./nudge-controller').then((m) => {
      if (cancelled) return;
      stop = m.startNudgeWatcher({
        route: pathname,
        onNudge: (rule) => {
          if (!openedRef.current) setNudge(rule);
        },
      });
    });
    return () => {
      cancelled = true;
      stop?.();
      setNudge(null);
    };
  }, [ready, pathname]);

  const dismiss = useCallback((rule: NudgeRule) => {
    setNudge(null);
    void import('./nudge-controller').then((m) => m.dismissNudgeRule(rule.id));
  }, []);

  if (!ready) return null;

  return (
    <div data-noesis-assistant="">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Ask Noesis (automated assistant)"
        title="Ask Noesis (automated assistant), Alt+/"
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={() => (open ? closePanel() : openPanel())}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) closePanel();
        }}
        className="fixed bottom-4 right-4 z-40 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-colors hover:bg-primary/90"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a8 8 0 0 1-11.5 7.2L4 20.5l1.4-4.6A8 8 0 1 1 21 12Z" />
        </svg>
        <span
          aria-hidden="true"
          className="assistant-presence absolute right-0.5 top-0.5 size-3 rounded-full border-2 border-background bg-success"
        />
      </button>
      <NudgeBubble rule={open ? null : nudge} onOpen={(r) => openPanel(r.opens)} onDismiss={dismiss} />
      {loaded ? <AssistantPanel open={open} intent={intent} route={pathname} onClose={closePanel} /> : null}
    </div>
  );
}
