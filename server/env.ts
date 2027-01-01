import { z } from 'zod';

const blank = (v: unknown) => (v === '' ? undefined : v);
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(4000),
    DATABASE_URL: z.string().min(1),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    LOCAL_STORAGE_DIR: z.string().default('./storage'),
    ALLOW_LOCAL_STORAGE: z.preprocess(blank, z.enum(['true', 'false']).default('false')),
    S3_BUCKET: z.preprocess(blank, z.string().optional()),
    S3_REGION: z.preprocess(blank, z.string().default('ap-south-1')),
    S3_ENDPOINT: z.preprocess(blank, z.string().optional()),
    S3_ACCESS_KEY_ID: z.preprocess(blank, z.string().optional()),
    S3_SECRET_ACCESS_KEY: z.preprocess(blank, z.string().optional()),
    S3_SSE: z.preprocess(blank, z.enum(['AES256', 'aws:kms']).optional()),
    SMTP_URL: z.preprocess(blank, z.string().optional()),
    MAIL_FROM: z.preprocess(blank, z.string().optional()),
  })
  .refine((e) => e.STORAGE_DRIVER !== 's3' || e.S3_BUCKET, { message: 'S3_BUCKET is required when STORAGE_DRIVER=s3' })
  .refine((e) => e.NODE_ENV !== 'production' || e.STORAGE_DRIVER === 's3' || e.ALLOW_LOCAL_STORAGE === 'true', {
    message:
      'Production needs STORAGE_DRIVER=s3. Files on local disk are lost on most hosts; set ALLOW_LOCAL_STORAGE=true only if this server has a backed-up persistent disk.',
  })
  .refine((e) => !e.SMTP_URL || e.MAIL_FROM, { message: 'MAIL_FROM is required when SMTP_URL is set' });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('The environment is not configured correctly:');
  for (const issue of parsed.error.issues) console.error(`  - ${[issue.path.join('.'), issue.message].filter(Boolean).join(': ')}`);
  process.exit(1);
}
export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
