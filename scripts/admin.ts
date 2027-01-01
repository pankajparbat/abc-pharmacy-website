// Admin account tasks for whoever runs the server. Usage: npm run admin -- <create|reset|remove-demo>
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { loginSchema, newPassword } from '../shared/schemas.ts';
import { hashPassword } from '../server/auth.ts';
import { db } from '../server/db.ts';
import { ensureBaseRows } from '../server/defaults.ts';

let hidden = false;
const output = new Writable({
  write(chunk, _enc, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });
const ask = async (question: string, secret = false) => {
  process.stdout.write(question);
  hidden = secret;
  const answer = await rl.question('');
  hidden = false;
  if (secret) process.stdout.write('\n');
  return answer;
};
const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};
async function askPassword() {
  const password = await ask('New password (at least 12 characters, not shown): ', true);
  const check = newPassword.safeParse(password);
  if (!check.success) fail(check.error.issues[0]!.message);
  if ((await ask('Type it again: ', true)) !== password) fail('The passwords do not match.');
  return hashPassword(password);
}
async function askEmail() {
  const parsed = loginSchema.shape.email.safeParse(await ask('Email: '));
  return parsed.success ? parsed.data : fail('Enter a valid email.');
}

const command = process.argv[2];
if (command === 'create') {
  const email = await askEmail();
  const name = (await ask('Name: ')).trim() || 'Owner';
  await db.adminUser.create({ data: { email, name, passwordHash: await askPassword() } });
  await ensureBaseRows(process.env.APP_ORIGIN || 'http://localhost:4000');
  console.log(`Admin account created for ${email}.`);
} else if (command === 'reset') {
  const email = await askEmail();
  const user = (await db.adminUser.findUnique({ where: { email } })) ?? fail('No admin has that email.');
  const passwordHash = await askPassword();
  await db.$transaction([
    db.adminUser.update({ where: { id: user.id }, data: { passwordHash, failedLogins: 0, lockedUntil: null, passwordChangedAt: new Date() } }),
    db.adminSession.deleteMany({ where: { adminId: user.id } }),
  ]);
  console.log('Password changed. All devices were signed out.');
} else if (command === 'remove-demo') {
  const { count } = await db.adminUser.deleteMany({ where: { email: { endsWith: '@example.test' } } });
  console.log(`Removed ${count} demo account(s).`);
} else {
  console.log('Usage: npm run admin -- <create|reset|remove-demo>');
}
rl.close();
await db.$disconnect();
