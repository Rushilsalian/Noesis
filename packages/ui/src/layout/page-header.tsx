import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  /** Usually a shadcn <Breadcrumb>. */
  breadcrumb?: ReactNode;
  /** Buttons/links aligned to the end. */
  actions?: ReactNode;
  className?: string;
}

/** The page's single <h1>, with optional breadcrumb, description and actions. */
export function PageHeader({ title, description, breadcrumb, actions, className }: PageHeaderProps) {
  return (
    <div className={cn('mb-6 flex flex-col gap-2', className)}>
      {breadcrumb}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-h2 text-foreground">{title}</h1>
          {description ? <p className="mt-1 max-w-prose text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
