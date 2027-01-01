import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { download } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

export const Page = ({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) => (
  <>
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-2xl tracking-tight">{title}</h1>
        {description && <p className="mt-1.5 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
    {children}
  </>
);

/** Stays in view while a form has unsaved changes. */
export const SaveBar = ({ show, busy, text = 'You have unsaved changes', label = 'Save changes', onDiscard, onSave }: { show: boolean; busy: boolean; text?: string; label?: string; onDiscard?: () => void; onSave?: () => void }) => (
  <div className={cn('sticky bottom-4 z-20 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-navy-900 py-3 pr-3 pl-5 text-sm text-white shadow-xl', !show && 'invisible')}>
    <span role="status">{show ? text : ''}</span>
    <span className="flex gap-2">
      {onDiscard && <Button variant="ghost" className="text-white hover:bg-white/10" onClick={onDiscard}>Discard</Button>}
      <Button variant="green" type={onSave ? 'button' : 'submit'} disabled={busy} onClick={onSave}>{busy ? 'Saving' : label}</Button>
    </span>
  </div>
);

export const DownloadButton = ({ path, children, ...props }: { path: string; children: ReactNode } & React.ComponentProps<typeof Button>) => (
  <Button variant="outline" {...props} onClick={() => toast.promise(download(path), { loading: 'Preparing file', success: 'Downloaded', error: (e) => e.message })}>
    {children}
  </Button>
);

export const Notice = ({ tone = 'amber', children, action }: { tone?: 'amber' | 'red' | 'green'; children: ReactNode; action?: ReactNode }) => (
  <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-lg px-5 py-4 text-sm', { amber: 'bg-amber-50 text-amber-700', red: 'bg-destructive/8 text-destructive', green: 'bg-leaf-50 text-leaf-700' }[tone])}>
    <div className="min-w-0 max-w-3xl">{children}</div>
    {action}
  </div>
);
