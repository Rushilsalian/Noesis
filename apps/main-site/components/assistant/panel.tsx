'use client';

/**
 * Lazy chunk: loaded on the first open. Owns the dialog shell, the three tabs and the index fetch.
 * Everything heavy (zod, the index schema, FAQ/flow/snippet content, retrieval) is imported only from here.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { markOpened, writeSession } from '../../lib/assistant/storage';
import type { AssistantMode, InstallProduct } from '../../lib/assistant/schemas';
import { ChatTab } from './chat-tab';
import { DocsTab, useDrawnQuestions } from './docs-tab';
import { InstallTab } from './install-tab';
import { PANEL_ID, PANEL_TITLE_ID, type PanelIntent } from './types';
import { useEngine } from './use-engine';

const TABS: readonly { id: AssistantMode; label: string }[] = [
  { id: 'chat', label: 'Chat' },
  { id: 'install', label: 'Install' },
  { id: 'docs', label: 'Docs' },
];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useIsSheet(): boolean {
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const update = (): void => setSheet(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return sheet;
}

export function AssistantPanel({
  open,
  intent,
  route,
  onClose,
}: {
  open: boolean;
  intent: PanelIntent | null;
  route: string;
  onClose: () => void;
}) {
  const engine = useEngine();
  const questions = useDrawnQuestions(route);
  const sheet = useIsSheet();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<AssistantMode>('chat');
  const [installProduct, setInstallProduct] = useState<InstallProduct | null>(null);
  const [pin, setPin] = useState<{ faqId: string | undefined; nonce: number }>({ faqId: undefined, nonce: 0 });
  const [focusTick, setFocusTick] = useState(0);

  // Apply a request from the launcher or a nudge.
  const [appliedNonce, setAppliedNonce] = useState(0);
  if (intent && intent.nonce !== appliedNonce) {
    setAppliedNonce(intent.nonce);
    setTab(intent.mode);
    if (intent.mode === 'install' && intent.product) setInstallProduct(intent.product);
    setPin({ faqId: intent.faqId, nonce: intent.nonce });
    setFocusTick((t) => t + 1);
  }

  // Remember (locally) that the widget was used, which stops nudges for this session.
  useEffect(() => {
    if (!open) return;
    markOpened();
    writeSession({ opened: true });
  }, [open]);

  // Opening focuses the input (Chat) or the first control of the active tab.
  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      const target = rootRef.current?.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden]) [data-autofocus]');
      target?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, focusTick]);

  const handleInstall = useCallback((product: InstallProduct | null) => {
    setInstallProduct(product);
    setTab('install');
    setFocusTick((t) => t + 1);
  }, []);

  // Picking or changing a product unmounts the clicked button: move focus to the new step heading
  // (or the first product button) so it never falls to <body>.
  const handleProductChange = useCallback((product: InstallProduct | null) => {
    setInstallProduct(product);
    setFocusTick((t) => t + 1);
  }, []);

  const handleNavigate = useCallback(() => {
    if (sheet) onClose();
  }, [sheet, onClose]);

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'Tab' && sheet) {
      const nodes = Array.from(rootRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
        (el) => el.getClientRects().length > 0,
      );
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function onTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, index: number): void {
    const last = TABS.length - 1;
    let next = index;
    if (e.key === 'ArrowRight') next = index === last ? 0 : index + 1;
    else if (e.key === 'ArrowLeft') next = index === 0 ? last : index - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    else return;
    e.preventDefault();
    const target = TABS[next];
    if (!target) return;
    setTab(target.id);
    rootRef.current?.querySelector<HTMLElement>(`#${PANEL_ID}-tab-${target.id}`)?.focus();
  }

  return (
    <div
      ref={rootRef}
      id={PANEL_ID}
      role="dialog"
      aria-labelledby={PANEL_TITLE_ID}
      aria-modal={sheet ? 'true' : undefined}
      onKeyDown={onKeyDown}
      className={`fixed inset-x-0 bottom-0 z-50 h-[min(88dvh,40rem)] min-w-[22.5rem] flex-col rounded-t-xl border border-border bg-popover text-popover-foreground shadow-lg sm:inset-x-auto sm:bottom-20 sm:right-4 sm:h-[min(36rem,calc(100dvh-7rem))] sm:w-[24rem] sm:rounded-xl ${open ? 'flex' : 'hidden'}`}
    >
      <header className="flex items-start justify-between gap-3 border-b border-border px-4 pb-2 pt-3">
        <div>
          <h2 id={PANEL_TITLE_ID} className="font-display text-lg font-medium leading-tight">
            Ask Noesis
          </h2>
          <p className="text-caption text-muted-foreground">Automated assistant. Answers come from this site.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close assistant"
          className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </header>

      <div role="tablist" aria-label="Assistant modes" className="flex gap-1 border-b border-border px-3 pt-2">
        {TABS.map((t, i) => {
          const selected = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${PANEL_ID}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${PANEL_ID}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => {
                setTab(t.id);
                setFocusTick((n) => n + 1);
              }}
              onKeyDown={(e) => onTabKeyDown(e, i)}
              className={`-mb-px h-9 rounded-t-md border-b-2 px-3 text-sm font-medium ${
                selected
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${PANEL_ID}-panel-chat`}
        aria-labelledby={`${PANEL_ID}-tab-chat`}
        hidden={tab !== 'chat'}
        className={tab === 'chat' ? 'flex min-h-0 flex-1 flex-col' : undefined}
      >
        <ChatTab
          engine={engine}
          suggestions={questions}
          pinnedFaqId={pin.faqId}
          pinNonce={pin.nonce}
          onInstall={handleInstall}
          onNavigate={handleNavigate}
          inputRef={inputRef}
        />
      </div>
      <div
        role="tabpanel"
        id={`${PANEL_ID}-panel-install`}
        aria-labelledby={`${PANEL_ID}-tab-install`}
        hidden={tab !== 'install'}
        className={tab === 'install' ? 'flex min-h-0 flex-1 flex-col' : undefined}
      >
        <InstallTab product={installProduct} onProductChange={handleProductChange} onNavigate={handleNavigate} />
      </div>
      <div
        role="tabpanel"
        id={`${PANEL_ID}-panel-docs`}
        aria-labelledby={`${PANEL_ID}-tab-docs`}
        hidden={tab !== 'docs'}
        className={tab === 'docs' ? 'flex min-h-0 flex-1 flex-col' : undefined}
      >
        <DocsTab
          questions={questions}
          labFaqIds={engine.labFaqIds}
          pinnedFaqId={pin.faqId}
          pinNonce={pin.nonce}
          onInstall={handleInstall}
          onNavigate={handleNavigate}
        />
      </div>
    </div>
  );
}
