import { inputClass } from '@noesis/ui/components/input';

/** Native `<select>` and month inputs share the shadcn field look (32 px, token ring on focus). */
export const FIELD = inputClass;

/** Native checkbox: 24 px so the box is a valid target on its own; rows around it are at least 32 px. */
export const CHECKBOX = 'size-6 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed';
