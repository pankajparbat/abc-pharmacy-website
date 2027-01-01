import { Check } from 'lucide-react';
import { Checkbox as C } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Checkbox = ({ className, ...props }: ComponentProps<typeof C.Root>) => (
  <C.Root className={cn('grid size-5 shrink-0 place-items-center rounded border border-input bg-white data-[state=checked]:border-leaf-600 data-[state=checked]:bg-leaf-600', className)} {...props}>
    <C.Indicator>
      <Check className="size-4 text-white" strokeWidth={3} />
    </C.Indicator>
  </C.Root>
);
