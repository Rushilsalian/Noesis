import {
  BadgeCheck,
  BookOpenCheck,
  ClipboardCheck,
  Code,
  Columns2,
  Database,
  FileSearch,
  GitCommitHorizontal,
  GitCompare,
  GitMerge,
  HardDrive,
  KeyRound,
  Layers,
  LayoutDashboard,
  Map,
  Network,
  Palette,
  Share2,
  ShieldCheck,
  Terminal,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react';

/** Content refers to icons by Lucide name; this keeps copy free of React imports. */
const ICONS: Record<string, LucideIcon> = {
  'badge-check': BadgeCheck,
  'book-open-check': BookOpenCheck,
  'clipboard-check': ClipboardCheck,
  code: Code,
  'columns-2': Columns2,
  database: Database,
  'file-search': FileSearch,
  'git-commit-horizontal': GitCommitHorizontal,
  'git-compare': GitCompare,
  'git-merge': GitMerge,
  'hard-drive': HardDrive,
  'key-round': KeyRound,
  layers: Layers,
  'layout-dashboard': LayoutDashboard,
  map: Map,
  network: Network,
  palette: Palette,
  share: Share2,
  'shield-check': ShieldCheck,
  terminal: Terminal,
  'trending-up': TrendingUp,
  users: Users,
};

export function FeatureIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Layers;
  return <Icon aria-hidden="true" className={className} strokeWidth={1.75} />;
}
