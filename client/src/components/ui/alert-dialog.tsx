import { AlertDialog as A } from 'radix-ui';
import type { ReactNode } from 'react';
import { Button } from './button';

/** Asks before an action that is hard to undo. `children` is the button that opens it. */
export const Confirm = ({ title, description, action, onConfirm, children, destructive = true }: { title: string; description: string; action: string; onConfirm: () => void; children: ReactNode; destructive?: boolean }) => (
  <A.Root>
    <A.Trigger asChild>{children}</A.Trigger>
    <A.Portal>
      <A.Overlay className="fixed inset-0 z-50 animate-overlay bg-navy-950/50" />
      <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4">
        <A.Content className="pointer-events-auto w-full max-w-md animate-dialog rounded-lg bg-white p-6 shadow-2xl">
          <A.Title className="text-lg">{title}</A.Title>
          <A.Description className="mt-2 text-sm text-muted-foreground">{description}</A.Description>
          <div className="mt-6 flex justify-end gap-2">
            <A.Cancel asChild>
              <Button variant="outline">Cancel</Button>
            </A.Cancel>
            <A.Action asChild>
              <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm}>
                {action}
              </Button>
            </A.Action>
          </div>
        </A.Content>
      </div>
    </A.Portal>
  </A.Root>
);
