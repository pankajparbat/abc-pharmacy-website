import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `prisma generate` runs at build time without a database, so the URL may be absent there.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
