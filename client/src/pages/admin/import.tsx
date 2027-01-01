import { useRef, useState } from 'react';
import { DownloadButton, Notice } from '@/components/admin-ui';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { useAction } from '@/lib/form';
import { plural } from '@/lib/utils';

type Result = { added: number; updated: number; problemCount: number; problems: { row: number; message: string }[] };

/** Choose a sheet, see what it would do, then import it. */
export function ImportMedicines({ onClose, refresh }: { onClose: () => void; refresh: string[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const { run, busy } = useAction();
  const send = (chosen: File, apply: boolean) => {
    const body = new FormData();
    body.append('apply', apply ? '1' : '0');
    body.append('file', chosen);
    return api<Result>('/admin/medicines/import', { method: 'POST', body });
  };
  const check = async (chosen: File) => {
    setFile(chosen);
    setResult(null);
    await run(async () => setResult(await send(chosen, false)));
  };
  const total = result ? result.added + result.updated : 0;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl" title="Import from Excel" description="Add your whole list at once, or update it.">
        <ol className="space-y-6">
          <li>
            <p className="font-medium text-navy-900">1. Fill in the sheet</p>
            <p className="mt-1 mb-3 text-sm text-muted-foreground">Copy your list into the blank sheet. If your list is already here, download it from Reports as Excel, change it, and import that file.</p>
            <DownloadButton size="sm" path="/admin/medicines/template.xlsx">Download blank sheet</DownloadButton>
          </li>
          <li>
            <p className="font-medium text-navy-900">2. Choose your file</p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>{file ? 'Choose another file' : 'Choose file'}</Button>
              {file && <span className="min-w-0 break-words">{file.name}{busy && !result && ': checking'}</span>}
            </div>
            <input ref={input} type="file" hidden aria-label="Excel file" accept=".xlsx" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) check(f); }} />
          </li>
          {result && (
            <li aria-live="polite">
              <p className="mb-3 font-medium text-navy-900">3. Check, then import</p>
              {result.problemCount ? (
                <>
                  <Notice tone="red">Nothing was imported. Fix {plural(result.problemCount, 'row')} in Excel, save, and choose the file again.</Notice>
                  <ul className="mt-3 max-h-64 divide-y overflow-y-auto rounded-md border text-sm">
                    {result.problems.map((p) => <li key={p.row} className="flex gap-4 px-4 py-2.5"><span className="w-16 shrink-0 text-muted-foreground">Row {p.row}</span>{p.message}</li>)}
                  </ul>
                  {result.problemCount > result.problems.length && <p className="mt-2 text-sm text-muted-foreground">Showing the first {result.problems.length}.</p>}
                </>
              ) : (
                <Notice tone="green" action={<Button variant="green" disabled={busy} onClick={async () => { if (await run(() => send(file!, true), `${plural(total, 'medicine')} imported. Publish them from Weekly Disclosure.`, ...refresh)) onClose(); }}>{busy ? 'Importing' : `Import ${plural(total, 'medicine')}`}</Button>}>
                  {result.added} new, {result.updated} already in your list and to be updated.
                </Notice>
              )}
            </li>
          )}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
