import type { ReactNode } from 'react';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { useAction, useForm, type FormApi } from '@/lib/form';
import { Button } from './ui/button';
import { Dialog, DialogClose, SheetContent } from './ui/dialog';

type Props<T> = { title: string; schema: z.ZodType; initial: T; path: string; id?: number; refresh: string[]; onClose: () => void; children: (form: FormApi<T>) => ReactNode; done?: string };

/** Adds or edits one record in a side panel. */
export const RecordSheet = <T extends Record<string, any>>(props: Props<T>) => (
  <Dialog open onOpenChange={(open) => !open && props.onClose()}>
    <SheetContent title={props.title}><RecordForm {...props} /></SheetContent>
  </Dialog>
);

function RecordForm<T extends Record<string, any>>({ schema, initial, path, id, refresh, onClose, children, done }: Props<T>) {
  const form = useForm(schema, initial);
  const action = useAction();
  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (e) => {
        const ok = await form.submit(async (body) => {
          await api(id ? `${path}/${id}` : path, { method: id ? 'PUT' : 'POST', body });
          await action.refresh(...refresh);
        }, done)(e);
        if (ok) onClose();
      }}
    >
      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">{children(form)}</div>
      <footer className="flex justify-end gap-2 border-t px-6 py-4">
        <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
        <Button type="submit" variant="green" disabled={form.busy}>{form.busy ? 'Saving' : 'Save'}</Button>
      </footer>
    </form>
  );
}
