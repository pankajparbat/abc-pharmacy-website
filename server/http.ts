import type { ErrorRequestHandler, Request } from 'express';
import multer from 'multer';
import type { z } from 'zod';
import { Prisma } from '../generated/prisma/client.ts';

export class HttpError extends Error {
  status: number;
  fields?: Record<string, string>;
  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join('.')] ??= issue.message;
  throw new HttpError(422, 'Check the highlighted fields', fields);
}

export function idParam(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) throw new HttpError(404, 'Not found');
  return id;
}

export const uuidParam = (req: Request): string => {
  const id = String(req.params.id);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new HttpError(404, 'Not found');
  return id;
};

export function paging(req: Request, size: number) {
  const page = Math.min(Math.max(Math.trunc(Number(req.query.page)) || 1, 1), 100_000);
  return { page, size, skip: (page - 1) * size };
}

export const query = (req: Request, name: string) => {
  const value = req.query[name];
  return typeof value === 'string' ? value.trim().slice(0, 200) : '';
};

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message, fields: err.fields });
  if (err instanceof multer.MulterError)
    return void res.status(413).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'That file is too large' : 'Upload one file at a time' });
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') return void res.status(404).json({ error: 'Not found' });
    if (err.code === 'P2002') return void res.status(409).json({ error: 'An entry with these details already exists' });
  }
  if (err?.status === 404) return void res.status(404).json({ error: 'Not found' });
  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large')
    return void res.status(400).json({ error: 'The request could not be read' });
  console.error(`${req.method} ${req.path} failed:`, err);
  res.status(500).json({ error: 'Something went wrong on our side. Nothing was changed.' });
};
