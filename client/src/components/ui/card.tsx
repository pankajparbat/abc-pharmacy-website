import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Card = ({ className, ...props }: ComponentProps<'section'>) => <section className={cn('rounded-lg border bg-card', className)} {...props} />;
export const CardHeader = ({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) => (
  <header className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
    <div className="min-w-0">
      <h2 className="text-base">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
    </div>
    {children}
  </header>
);
