import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Site } from '@shared/types.ts';

export class ApiError extends Error {
  status: number;
  fields: Record<string, string>;
  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export async function api<T = void>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const isForm = options.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers: options.body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: isForm ? (options.body as FormData) : options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'Something went wrong. Try again.', data?.fields);
  return data as T;
}

/** Fetches a file and saves it, so a failure shows a message instead of a broken download. */
export async function download(path: string) {
  const res = await fetch(`/api${path}`);
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => null))?.error ?? 'The file could not be created. Try again.');
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'download';
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The path is the cache key, so `invalidate('/admin/medicines')` refreshes every page of it. */
export const useApi = <T>(path: string, enabled = true) =>
  useQuery<T, ApiError>({
    queryKey: [path.split('?')[0], path],
    queryFn: () => api<T>(path),
    placeholderData: keepPreviousData,
    enabled,
  });
export const useSite = () => useApi<Site>('/public/site');
