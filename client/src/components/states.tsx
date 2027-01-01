import type { ReactNode } from 'react';
import type { ApiError } from '@/lib/api';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';

export const Loading = ({ rows = 4 }: { rows?: number }) => (
  <div role="status" className="space-y-3">
    <span className="sr-only">Loading</span>
    {Array.from({ length: rows }, (_, i) => (
      <Skeleton key={i} className="h-16" />
    ))}
  </div>
);
export const Failed = ({ error, retry }: { error: ApiError; retry?: () => void }) => (
  <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
    <p className="font-medium">{error.message}</p>
    {retry && (
      <Button variant="outline" size="sm" className="mt-3" onClick={retry}>
        Try again
      </Button>
    )}
  </div>
);
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="px-6 py-14 text-center">
    <p className="font-medium text-navy-900">{title}</p>
    {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{children}</div>}
  </div>
);
export const Pager = ({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) =>
  pages > 1 ? (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 px-5 py-4 text-sm">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span className="text-muted-foreground">
        Page {page} of {pages}
      </span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </nav>
  ) : null;
