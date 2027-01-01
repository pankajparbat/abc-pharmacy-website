import { createHash, randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { db } from './db.ts';
import { isProduction } from './env.ts';
import { HttpError } from './http.ts';

const HOUR = 3600_000;
const IDLE_MS = 12 * HOUR;
const ABSOLUTE_MS = 7 * 24 * HOUR;
const MAX_FAILED = 10;
const LOCK_MS = 15 * 60_000;

// The __Host- prefix makes browsers refuse the cookie unless it is Secure and bound to this exact host.
export const COOKIE = isProduction ? '__Host-session' : 'session';
const cookieOptions: CookieOptions = { httpOnly: true, secure: isProduction, sameSite: 'strict', path: '/' };

const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export const hashPassword = (password: string) => hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
// Verified against when the email is unknown, so response time does not reveal which emails exist.
const decoy = hashPassword(randomBytes(16).toString('hex'));

export async function login(email: string, password: string, req: Request, res: Response) {
  const user = await db.adminUser.findUnique({ where: { email } });
  const locked = !!user?.lockedUntil && user.lockedUntil > new Date();
  const ok = await verify(user?.passwordHash ?? (await decoy), password);
  if (!user || !ok || locked) {
    if (user && !locked) {
      const { failedLogins } = await db.adminUser.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } } });
      if (failedLogins >= MAX_FAILED)
        await db.adminUser.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } });
    }
    return null;
  }
  const token = randomBytes(32).toString('base64url');
  await db.$transaction([
    db.adminSession.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    db.adminUser.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } }),
    db.adminSession.create({
      data: {
        tokenHash: digest(token),
        adminId: user.id,
        expiresAt: new Date(Date.now() + ABSOLUTE_MS),
        userAgent: req.get('user-agent')?.slice(0, 300),
      },
    }),
  ]);
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: ABSOLUTE_MS });
  return user;
}

export type Admin = { id: number; name: string; email: string; sessionHash: string };
declare global {
  namespace Express {
    interface Request {
      admin: Admin;
    }
  }
}

export async function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  const tokenHash = typeof token === 'string' ? digest(token) : '';
  const session = tokenHash ? await db.adminSession.findUnique({ where: { tokenHash }, include: { admin: true } }) : null;
  const now = Date.now();
  if (!session || session.expiresAt.getTime() < now || session.lastSeenAt.getTime() < now - IDLE_MS)
    throw new HttpError(401, 'Sign in to continue');
  if (session.lastSeenAt.getTime() < now - 60_000)
    await db.adminSession.updateMany({ where: { tokenHash }, data: { lastSeenAt: new Date() } });
  req.admin = { id: session.admin.id, name: session.admin.name, email: session.admin.email, sessionHash: tokenHash };
  next();
}

export async function logout(req: Request, res: Response) {
  await db.adminSession.deleteMany({ where: { tokenHash: req.admin.sessionHash } });
  res.clearCookie(COOKIE, cookieOptions);
}

export async function changePassword(admin: Admin, current: string, next: string) {
  const user = await db.adminUser.findUniqueOrThrow({ where: { id: admin.id } });
  if (!(await verify(user.passwordHash, current)))
    throw new HttpError(422, 'Check the highlighted fields', { currentPassword: 'That is not your current password' });
  await db.$transaction([
    db.adminUser.update({ where: { id: admin.id }, data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date() } }),
    // Anyone signed in elsewhere is signed out.
    db.adminSession.deleteMany({ where: { adminId: admin.id, tokenHash: { not: admin.sessionHash } } }),
  ]);
}

/** Blocks cross-site writes. SameSite=Strict already does most of this; it is the second lock. */
export function sameOrigin(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  let host: string | null = null;
  try {
    host = origin ? new URL(origin).host : null;
  } catch {
    /* an unreadable origin is refused below */
  }
  if (host !== req.host) throw new HttpError(403, 'This request did not come from the website');
  next();
}
