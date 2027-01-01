import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const base =
  'w-full rounded-md border border-input/70 bg-white px-3 text-base text-foreground transition-colors placeholder:text-muted-foreground hover:border-input disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive md:text-sm';

export const Input = ({ className, ...props }: ComponentProps<'input'>) => <input className={cn(base, 'h-10', className)} {...props} />;
export const Textarea = ({ className, ...props }: ComponentProps<'textarea'>) => <textarea className={cn(base, 'min-h-24 py-2.5', className)} {...props} />;
export const NativeSelect = ({ className, wrapperClassName, ...props }: ComponentProps<'select'> & { wrapperClassName?: string }) => (
  <span className={cn('relative block', wrapperClassName)}>
    <select className={cn(base, 'h-10 appearance-none truncate pr-9', className)} {...props} />
    <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
  </span>
);
