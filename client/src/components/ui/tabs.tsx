import { Tabs as T } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Tabs = T.Root;
export const TabsContent = ({ className, ...props }: ComponentProps<typeof T.Content>) => <T.Content className={cn('mt-6', className)} {...props} />;
export const TabsList = ({ className, ...props }: ComponentProps<typeof T.List>) => <T.List className={cn('flex gap-1 overflow-x-auto border-b', className)} {...props} />;
export const TabsTrigger = ({ className, ...props }: ComponentProps<typeof T.Trigger>) => (
  <T.Trigger
    className={cn('-mb-px border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:-outline-offset-2 data-[state=active]:border-leaf-600 data-[state=active]:text-navy-900', className)}
    {...props}
  />
);
