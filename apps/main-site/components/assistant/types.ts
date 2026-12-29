import type { AssistantMode, InstallProduct } from '../../lib/assistant/schemas';

/** A request from the launcher (or a nudge) for how the panel should open. */
export interface PanelIntent {
  mode: AssistantMode;
  product?: InstallProduct | undefined;
  faqId?: string | undefined;
  /** Changes on every request so the panel re-applies an identical intent. */
  nonce: number;
}

export const PANEL_ID = 'noesis-assistant-panel';
export const PANEL_TITLE_ID = 'noesis-assistant-title';
