/**
 * Sandbox steps. One definition drives the guided terminal, the click-through wizard and the tasks
 * inside later levels. Nothing here runs a command: output is content, checked against the real CLI.
 */
export type Surface = 'shell' | 'sql' | 'console' | 'editor';
export type Tone = 'out' | 'error' | 'ok' | 'dim';

export interface Line {
  readonly text: string;
  readonly tone?: Tone;
}

export interface WrongOption {
  readonly text: string;
  readonly reason: string;
}

export type Accept =
  /** A CLI command: flag order, quotes, aliases and spacing do not matter. */
  | { readonly kind: 'command' }
  /** Text compared without case, spacing or a trailing semicolon; `pattern` accepts other valid forms. */
  | { readonly kind: 'text'; readonly pattern?: RegExp };

export interface Step {
  readonly id: string;
  readonly title: string;
  readonly surface: Surface;
  /** What to do. */
  readonly brief: string;
  /** Why it matters, shown once the step is done. */
  readonly why: string;
  readonly hint: string;
  readonly answer: string;
  /** Present when the step can be typed; otherwise the player picks an option. */
  readonly accept?: Accept;
  /** Wrong options for the wizard and for steps that are picked, each with its reason. */
  readonly wrong: readonly WrongOption[];
  readonly output: readonly Line[];
  /** Code or settings shown for context; ___ marks the gap the answer fills. */
  readonly snippet?: string;
  /** Label of the settings field on the console surface. */
  readonly field?: string;
  /** Real setup only: where to do this step. */
  readonly link?: { readonly label: string; readonly href: string };
}
