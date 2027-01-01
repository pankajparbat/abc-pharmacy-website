// Runs a private PostgreSQL for development, on this machine only. Data lives in .localdb/.
// In production use a managed PostgreSQL and set DATABASE_URL instead.
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL ?? '');
if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
  console.error(`DATABASE_URL points at ${url.hostname}, not this machine. Nothing to start.`);
  process.exit(1);
}

const databaseDir = resolve('.localdb');
const server = new EmbeddedPostgres({
  databaseDir,
  user: url.username,
  password: url.password,
  port: Number(url.port),
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
  onLog: () => {},
  onError: (e) => console.error(String(e)),
});

if (!existsSync(resolve(databaseDir, 'PG_VERSION'))) await server.initialise();
await server.start();

const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: '/postgres' }).toString() });
await admin.connect();
for (const name of [url.pathname.slice(1), `${url.pathname.slice(1)}_test`]) {
  const found = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (!found.rowCount) await admin.query(`CREATE DATABASE "${name.replaceAll('"', '')}"`);
}
await admin.end();
console.log(`PostgreSQL is ready on port ${url.port}. Press Ctrl+C to stop it.`);

const stop = async () => {
  await server.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
