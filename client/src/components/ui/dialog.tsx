import { X } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

const Close = () => (
  <D.Close className="absolute top-4 right-4 grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
    <X className="size-5" />
    <span className="sr-only">Close</span>
  </D.Close>
);
type Props = { title: string; description?: ReactNode; children: ReactNode; className?: string };
const Header = ({ title, description }: Pick<Props, 'title' | 'description'>) => (
  <header className="border-b px-6 py-5 pr-16">
    <D.Title className="text-lg">{title}</D.Title>
    {description ? <D.Description className="mt-1 text-sm text-muted-foreground">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
  </header>
);

/** A centred dialog, for reading or short decisions. */
export const DialogContent = ({ title, description, children, className }: Props) => (
  <D.Portal>
    <D.Overlay className="fixed inset-0 z-50 animate-overlay bg-navy-950/50" />
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4">
      <D.Content className={cn('pointer-events-auto relative flex max-h-[calc(100dvh-2rem)] w-full max-w-lg animate-dialog flex-col overflow-hidden rounded-lg bg-white shadow-2xl', className)}>
        <Header title={title} description={description} />
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        <Close />
      </D.Content>
    </div>
  </D.Portal>
);

/** A side panel, for longer forms and the mobile menu. */
export const SheetContent = ({ title, description, children, className }: Props) => (
  <D.Portal>
    <D.Overlay className="fixed inset-0 z-50 animate-overlay bg-navy-950/50" />
    <D.Content className={cn('fixed inset-y-0 right-0 z-50 flex w-full max-w-xl animate-sheet flex-col bg-white shadow-2xl', className)}>
      <Header title={title} description={description} />
      {children}
      <Close />
    </D.Content>
  </D.Portal>
);
