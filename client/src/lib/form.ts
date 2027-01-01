import { useState } from 'react';
import { toast } from 'sonner';
import type { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

export type Field<V = any> = { value: V; onChange: (value: V) => void; error?: string; id: string };
export type FormApi<T> = {
  values: T;
  set: (changes: Partial<T>) => void;
  field: <K extends keyof T & string>(name: K) => Field<T[K]>;
  errors: Record<string, string>;
  dirty: boolean;
  busy: boolean;
  submit: (save: (values: any) => Promise<unknown>, done?: string) => (e?: { preventDefault(): void }) => Promise<boolean>;
};

/** Form state checked with the same zod schema the server uses. Server errors land on the same fields. */
export function useForm<T extends Record<string, any>>(schema: z.ZodType, initial: T): FormApi<T> {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (changes: Partial<T>) => {
    setValues((v) => ({ ...v, ...changes }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !Object.keys(changes).includes(k.split('.')[0]!))));
  };
  const show = (fields: Record<string, string>) => {
    setErrors(fields);
    const first = Object.keys(fields)[0]?.split('.')[0];
    requestAnimationFrame(() => {
      const el = document.getElementById(`f-${first}`);
      el?.scrollIntoView({ block: 'center' });
      el?.focus({ preventScroll: true });
    });
  };
  return {
    values,
    set,
    errors,
    busy,
    dirty: JSON.stringify(values) !== JSON.stringify(saved),
    field: (name) => ({ value: values[name], onChange: (v) => set({ [name]: v } as unknown as Partial<T>), error: errors[name], id: `f-${name}` }),
    submit: (save, done = 'Saved') => async (e) => {
      e?.preventDefault();
      const result = schema.safeParse(values);
      if (!result.success) {
        const fields: Record<string, string> = {};
        for (const i of result.error.issues) fields[i.path.join('.')] ??= i.message;
        show(fields);
        toast.error('Check the highlighted fields');
        return false;
      }
      setBusy(true);
      try {
        await save(values);
        setSaved(values);
        toast.success(done);
        return true;
      } catch (err) {
        if (err instanceof ApiError && Object.keys(err.fields).length) show(err.fields);
        toast.error((err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
  };
}

/** Runs a one-off action with a success or error message, then refreshes the named data. */
export function useAction() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const refresh = (...paths: string[]) => Promise.all(paths.map((p) => client.invalidateQueries({ queryKey: [p] })));
  const run = async (action: () => Promise<unknown>, done?: string, ...paths: string[]) => {
    setBusy(true);
    try {
      await action();
      if (done) toast.success(done);
      await refresh(...paths);
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, refresh };
}

/** Fills a blank form from a stored row, turning nulls into empty inputs and dates into date inputs. */
export const fillForm = <T extends Record<string, any>>(empty: T, row: Record<string, any> | null, dates: string[] = [], ids: string[] = []): T =>
  row ? (Object.fromEntries(Object.keys(empty).map((k) => [k, dates.includes(k) ? dateInput(row[k]) : ids.includes(k) ? (row[k] ?? null) : (row[k] ?? '')])) as T) : empty;

export const dateInput = (v: string | null | undefined) => v?.slice(0, 10) ?? '';
