import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Table = ({ className, ...props }: ComponentProps<'table'>) => (
  // Focusable so that a table wider than a phone can be scrolled from the keyboard.
  <div role="region" aria-label="Table" tabIndex={0} className="relative w-full overflow-x-auto">
    <table className={cn('w-full border-collapse text-left text-sm', className)} {...props} />
  </div>
);
export const Th = ({ className, ...props }: ComponentProps<'th'>) => (
  <th scope="col" className={cn('border-b bg-surface px-4 py-3 font-medium whitespace-nowrap text-muted-foreground first:pl-5 last:pr-5', className)} {...props} />
);
export const Td = ({ className, ...props }: ComponentProps<'td'>) => <td className={cn('border-b px-4 py-3.5 align-top first:pl-5 last:pr-5', className)} {...props} />;
export const Tr = ({ className, ...props }: ComponentProps<'tr'>) => <tr className={cn('transition-colors hover:bg-surface/70 [tbody_&:last-child>td]:border-b-0', className)} {...props} />;
