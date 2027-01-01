import { FileText, Upload } from 'lucide-react';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { toast } from 'sonner';
import { DOCUMENT_KINDS, type DocumentKind } from '@shared/constants.ts';
import { api } from '@/lib/api';
import type { Field, FormApi } from '@/lib/form';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Input, NativeSelect, Textarea } from './ui/input';
import { Switch } from './ui/switch';

type Base = { label: string; hint?: ReactNode; field: Field; className?: string; optional?: boolean };
const described = (f: Field, hint?: ReactNode) => ({ id: f.id, 'aria-invalid': !!f.error || undefined, 'aria-describedby': f.error ? `${f.id}-e` : hint ? `${f.id}-h` : undefined });

const Shell = ({ label, hint, field, className, optional, children }: Base & { children: ReactNode }) => (
  <div className={cn('min-w-0', className)}>
    <label htmlFor={field.id} className="mb-1.5 block text-sm font-medium">
      {label}
      {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
    </label>
    {children}
    {field.error ? <p id={`${field.id}-e`} className="mt-1.5 text-sm text-destructive">{field.error}</p> : hint ? <p id={`${field.id}-h`} className="mt-1.5 text-sm text-muted-foreground">{hint}</p> : null}
  </div>
);

export const TextField = ({ label, hint, field, className, optional, ...props }: Base & Omit<ComponentProps<'input'>, 'className'>) => (
  <Shell {...{ label, hint, field, className, optional }}>
    <Input {...props} {...described(field, hint)} value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value)} />
  </Shell>
);
export const AreaField = ({ label, hint, field, className, optional, rows = 4 }: Base & { rows?: number }) => (
  <Shell {...{ label, hint, field, className, optional }}>
    <Textarea rows={rows} {...described(field, hint)} value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value)} />
  </Shell>
);
export const SelectField = ({ label, hint, field, className, optional, options }: Base & { options: readonly (string | { value: string; label: string })[] }) => (
  <Shell {...{ label, hint, field, className, optional }}>
    <NativeSelect {...described(field, hint)} value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value)}>
      {options.map((o) => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </NativeSelect>
  </Shell>
);
export const SwitchField = ({ label, hint, field, className }: Base) => (
  <div className={cn('flex items-start justify-between gap-6', className)}>
    <div>
      <label htmlFor={field.id} className="block text-sm font-medium">{label}</label>
      {field.error ? <p id={`${field.id}-e`} className="mt-1 text-sm text-destructive">{field.error}</p> : hint && <p id={`${field.id}-h`} className="mt-1 text-sm text-muted-foreground">{hint}</p>}
    </div>
    <Switch {...described(field, hint)} checked={!!field.value} onCheckedChange={field.onChange} />
  </div>
);

/** Shown on records that came with the website. The server refuses to clear it while demo wording is left. */
export const DemoField = ({ field }: { field: Field }) => (
  <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
    <SwitchField label="This is demo data" field={field} hint="Visitors see a DEMO DATA label. Replace every detail with the real one, then turn this off." />
  </div>
);

export function FileField({ kind, label, hint, field, className, image }: Base & { kind: DocumentKind; image?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const rule = DOCUMENT_KINDS[kind];
  const src = field.value ? `/api/admin/documents/${field.value}/file` : null;
  const upload = async (file: File) => {
    if (file.size > rule.maxMb * 1024 * 1024) return void toast.error(`Keep this file under ${rule.maxMb} MB`);
    const body = new FormData();
    body.append('kind', kind);
    body.append('file', file);
    setBusy(true);
    try {
      field.onChange((await api<{ id: string }>('/admin/documents', { method: 'POST', body })).id);
      toast.success('File uploaded. Save the form to use it.');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const types = rule.accept.map((t) => t.split('/')[1]!.toUpperCase().replace('JPEG', 'JPG')).join(', ');
  return (
    <Shell {...{ label, field, className }} hint={hint ?? `${types}, up to ${rule.maxMb} MB.`}>
      <div className="flex items-center gap-4 rounded-md border border-dashed border-input/70 p-3">
        {image ? (
          <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-md bg-surface">
            {src ? <img src={src} alt={`Current ${label.toLowerCase()}`} className="size-full object-contain" /> : <Upload aria-hidden className="size-5 text-muted-foreground" />}
          </div>
        ) : (
          <FileText aria-hidden className="ml-1 size-5 shrink-0 text-muted-foreground" />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()} id={field.id}>{busy ? 'Uploading' : src ? 'Replace' : 'Choose file'}</Button>
          {src && !image && <Button asChild variant="ghost" size="sm"><a href={src} target="_blank" rel="noreferrer">View</a></Button>}
          {src && <Button variant="ghost" size="sm" onClick={() => field.onChange(null)}>Remove</Button>}
        </div>
        <input ref={input} type="file" hidden aria-label={label} accept={rule.accept.join(',')} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} />
      </div>
    </Shell>
  );
}

/** Who checked the details. Shared by licences and pharmacists. */
export function VerificationFields({ form }: { form: FormApi<any> }) {
  const checked = form.values.verification === 'INDEPENDENTLY_CHECKED';
  return (
    <fieldset className="space-y-4 rounded-lg bg-surface p-4">
      <legend className="sr-only">Information status</legend>
      <SelectField
        label="Information status"
        field={form.field('verification')}
        options={[{ value: 'OWNER_SUBMITTED', label: 'Submitted by the pharmacy' }, { value: 'INDEPENDENTLY_CHECKED', label: 'Checked against an outside record' }]}
        hint={checked ? 'The website shows the source, date and reference below, and states that this is not a government approval.' : 'The website says these details have not been independently checked.'}
      />
      {checked && (
        <>
          <TextField label="Checked against" field={form.field('verificationSource')} placeholder="For example, the State Pharmacy Council online register" />
          <TextField label="Reference or link" field={form.field('verificationReference')} hint="Something a visitor can use to repeat the check." />
          <TextField label="Date of check" type="date" field={form.field('verifiedOn')} />
        </>
      )}
    </fieldset>
  );
}
