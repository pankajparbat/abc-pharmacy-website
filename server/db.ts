import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.ts';
import { env } from './env.ts';

export const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
export type Tx = Omit<typeof db, '$connect' | '$disconnect' | '$on' | '$transaction' | '$extends'>;

/** The two single-row records. They are created by the seed or by `npm run admin -- create`. */
export const getProfile = () => db.pharmacyProfile.findUniqueOrThrow({ where: { id: 1 } });
export const getSettings = () => db.websiteSettings.findUniqueOrThrow({ where: { id: 1 } });
