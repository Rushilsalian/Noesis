import { EMBED_DATASETS } from '../embed/datasets';
import { LINEAGE_DATASETS } from '../lineage/datasets';
import type { Mode } from './progress';
import { INSTALL_SLUG } from './unlock';

export interface Level {
  readonly slug: string;
  readonly name: string;
}

const level = ({ slug, name }: Level): Level => ({ slug, name });

/** Every level of a mode in play order: the install sandbox, then the companies. */
export const LEVELS: Readonly<Record<Mode, readonly Level[]>> = {
  lineage: [{ slug: INSTALL_SLUG, name: 'Install Lineage' }, ...LINEAGE_DATASETS.map(level)],
  embed: [{ slug: INSTALL_SLUG, name: 'Set up Embed' }, ...EMBED_DATASETS.map(level)],
};
