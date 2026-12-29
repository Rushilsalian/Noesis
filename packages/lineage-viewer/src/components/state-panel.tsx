import type { ReactNode } from 'react';

/** Message card over the canvas: loading, empty and error states. */
export function StatePanel({
  title,
  children,
  role,
}: {
  title: string;
  children?: ReactNode;
  role?: 'alert' | 'status';
}) {
  return (
    <div
      role={role}
      className="absolute inset-0 z-10 flex items-center justify-center bg-background/80 p-6 text-center"
    >
      <div className="max-w-md rounded-lg border bg-card p-6 shadow-md">
        <p className="text-h3 text-foreground">{title}</p>
        {children ? <div className="mt-2 text-small text-muted-foreground">{children}</div> : null}
      </div>
    </div>
  );
}
