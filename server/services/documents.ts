import { createHash, randomUUID } from 'node:crypto';
import type { Response } from 'express';
import sharp from 'sharp';
import { DOCUMENT_KINDS, type DocumentKind } from '../../shared/schemas.ts';
import type { UploadedDocument } from '../../generated/prisma/client.ts';
import { db } from '../db.ts';
import { HttpError } from '../http.ts';
import { storage } from './storage.ts';

const EXTENSION: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** Reads the real type from the file's first bytes; the browser's claim is ignored. */
function sniff(b: Buffer): string | null {
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

export async function saveDocument(kind: DocumentKind, file: { buffer: Buffer; originalname: string }, uploadedBy: string, isDemo = false) {
  const rule = DOCUMENT_KINDS[kind];
  let body = file.buffer;
  let mimeType = sniff(body);
  if (!mimeType || !(rule.accept as readonly string[]).includes(mimeType))
    throw new HttpError(422, `${rule.label} must be ${rule.accept.map((t) => EXTENSION[t]!.toUpperCase()).join(', ')}`);
  if (body.length > rule.maxMb * 1024 * 1024) throw new HttpError(413, `Keep this file under ${rule.maxMb} MB`);

  if (mimeType.startsWith('image/')) {
    try {
      // Re-encoding drops location and camera data, and anything hidden after the image.
      const image = sharp(body, { limitInputPixels: 50_000_000 }).rotate();
      if (kind === 'LOGO') {
        body = await image.resize(800, 800, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
        mimeType = 'image/png';
      } else {
        const side = kind === 'PHARMACIST_PHOTO' ? 900 : 2400;
        body = await image.resize(side, side, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 86 }).toBuffer();
        mimeType = 'image/jpeg';
      }
    } catch {
      throw new HttpError(422, 'That image could not be read. Try saving it again as a JPG or PNG.');
    }
  }

  const id = randomUUID();
  const storageKey = `${kind.toLowerCase()}/${id}.${EXTENSION[mimeType]}`;
  await storage.put(storageKey, body, mimeType);
  try {
    return await db.uploadedDocument.create({
      data: {
        id,
        kind,
        // Multer decodes names as latin1; this restores Hindi and other non-English names.
        originalName: Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[\p{Cc}"\\/]/gu, '_').slice(0, 200),
        mimeType,
        sizeBytes: body.length,
        storageKey,
        sha256: createHash('sha256').update(body).digest('hex'),
        uploadedBy,
        isDemo,
      },
    });
  } catch (e) {
    await storage.remove(storageKey).catch(() => {});
    throw e;
  }
}

/** A form may only point at a document of the right kind. */
export async function requireKind(id: string | null, kind: DocumentKind, field: string) {
  if (!id) return;
  const found = await db.uploadedDocument.findUnique({ where: { id }, select: { kind: true } });
  if (found?.kind !== kind) throw new HttpError(422, 'Check the highlighted fields', { [field]: 'Upload this file again' });
}

/** Public only while something published uses it: the logo, a published photo, or a licence copy the owner chose to show. */
export async function findPublicDocument(id: string) {
  return db.uploadedDocument.findFirst({
    where: {
      id,
      OR: [
        { kind: 'LOGO', logoFor: { some: {} } },
        { kind: 'PHARMACIST_PHOTO', photoFor: { some: { isPublished: true } } },
        { kind: 'DRUG_LICENCE', licences: { some: { isPublished: true, showDocument: true } } },
        { kind: 'MEDICINE_PHOTO', medicinePhotos: { some: { isArchived: false } } },
      ],
    },
  });
}

export async function sendDocument(res: Response, doc: UploadedDocument, opts: { cache: string; download?: boolean }) {
  const body = await storage.get(doc.storageKey);
  const extension = EXTENSION[doc.mimeType];
  const base = doc.originalName.replace(/\.[^.]*$/, '');
  res
    .set({
      'Content-Type': doc.mimeType,
      'Cache-Control': opts.cache,
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'Content-Disposition': `${opts.download ? 'attachment' : 'inline'}; filename="${doc.kind.toLowerCase()}.${extension}"; filename*=UTF-8''${encodeURIComponent(`${base}.${extension}`)}`,
    })
    .send(body);
}
