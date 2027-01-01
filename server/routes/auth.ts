import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { changePasswordSchema, loginSchema } from '../../shared/schemas.ts';
import { changePassword, login, logout, requireAdmin } from '../auth.ts';
import { db } from '../db.ts';
import { HttpError, parse } from '../http.ts';
import { audit } from '../services/audit.ts';

export function authRoutes(loginLimit: number) {
  const routes = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: loginLimit,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => void res.status(429).json({ error: 'Too many attempts. Wait 15 minutes, then try again.' }),
  });

  routes.post('/login', limiter, async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const user = await login(email, password, req, res);
    if (!user) {
      await audit(req, { action: 'sign-in failed', entity: 'Session', summary: 'Sign-in failed' });
      throw new HttpError(401, 'That email and password do not match. After several failed attempts, sign-in pauses for 15 minutes.');
    }
    await audit(req, { action: 'signed in', entity: 'Session', summary: `${user.name} signed in` }, db, user.email);
    res.json({ name: user.name, email: user.email });
  });

  routes.get('/me', requireAdmin, (req, res) => void res.json({ name: req.admin.name, email: req.admin.email }));

  routes.post('/logout', requireAdmin, async (req, res) => {
    await logout(req, res);
    await audit(req, { action: 'signed out', entity: 'Session', summary: `${req.admin.name} signed out` });
    res.status(204).end();
  });

  routes.post('/password', limiter, requireAdmin, async (req, res) => {
    const input = parse(changePasswordSchema, req.body);
    await changePassword(req.admin, input.currentPassword, input.newPassword);
    await audit(req, { action: 'updated', entity: 'Password', summary: 'Password changed; other devices were signed out' });
    res.status(204).end();
  });
  return routes;
}
