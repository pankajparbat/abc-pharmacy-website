import { createApp } from './app.ts';
import { db } from './db.ts';
import { env, isProduction } from './env.ts';
import { startReminders } from './services/reminders.ts';

const [profile, settings, demoAdmin] = await Promise.all([
  db.pharmacyProfile.count(),
  db.websiteSettings.count(),
  db.adminUser.count({ where: { email: { endsWith: '@example.test' } } }),
]);
if (!profile || !settings) {
  console.error('The database is empty. Run `npm run db:seed` for demo data, or `npm run admin -- create` to start fresh.');
  process.exit(1);
}
if (isProduction && demoAdmin) {
  console.error('A demo admin account still exists. Remove it before going live: `npm run admin -- remove-demo`.');
  process.exit(1);
}

const server = createApp().listen(env.PORT, () => console.log(`Ready on http://localhost:${env.PORT}`));
startReminders();

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    server.close(async () => {
      await db.$disconnect();
      process.exit(0);
    });
    server.closeIdleConnections();
    setTimeout(() => process.exit(1), 10_000).unref();
  });
