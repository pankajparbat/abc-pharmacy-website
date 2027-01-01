import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { sameOrigin } from './auth.ts';
import { db, getSettings } from './db.ts';
import { env, isProduction } from './env.ts';
import { errorHandler } from './http.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { publicRoutes } from './routes/public.ts';
import { renderIndex, robots, sitemap } from './services/seo.ts';

export function createApp({ loginLimit = 20, apiLimit = 400, dist = resolve('dist') } = {}) {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          frameSrc: ["'self'"],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
          // Would break `npm start` over plain http on localhost.
          upgradeInsecureRequests: null,
        },
      },
      strictTransportSecurity: isProduction,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  app.use(compression());
  app.get('/healthz', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true });
  });

  app.use(
    '/api',
    rateLimit({ windowMs: 60_000, limit: apiLimit, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many requests. Wait a minute, then try again.' } }),
    sameOrigin,
    express.json({ limit: '1mb' }),
    cookieParser(),
  );
  app.use('/api/public', publicRoutes);
  app.use('/api/auth', authRoutes(loginLimit));
  app.use('/api/admin', adminRoutes);
  app.use('/api', (_req, res) => void res.status(404).json({ error: 'Not found' }));

  app.get('/robots.txt', async (_req, res) => void res.type('text/plain').send(await robots()));
  app.get('/sitemap.xml', async (_req, res) => void res.type('application/xml').send(await sitemap()));

  if (existsSync(resolve(dist, 'index.html'))) {
    const template = readFileSync(resolve(dist, 'index.html'), 'utf8');
    app.use('/assets', express.static(resolve(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(dist, { index: false }));
    app.get('/{*path}', async (req, res) => {
      // The bare domain moves to the www address set in Website Settings.
      const { siteUrl } = await getSettings();
      if (isProduction && new URL(siteUrl).host === `www.${req.get('host')}`) return void res.redirect(301, siteUrl + req.originalUrl);
      const { html, status } = await renderIndex(template, req);
      res.status(status).set('Cache-Control', 'no-cache').type('html').send(html);
    });
  }
  app.use(errorHandler);
  return app;
}
