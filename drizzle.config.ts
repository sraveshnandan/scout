import { defineConfig } from 'drizzle-kit';

// Load .env.local (and fall back to .env) using Node's native env loader
try {
  process.loadEnvFile?.('.env.local');
} catch {
  try {
    process.loadEnvFile?.('.env');
  } catch {
    // Ignore if env files are missing in CI/build environments
  }
}

export default defineConfig({
  schema: './db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    // Migrations use the direct connection; the app uses the pooled DATABASE_URL.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || 'postgresql://postgres:password@localhost:5432/mydb',
  },
  tablesFilter: ['!pg_stat_monitor*', '!pg_stat_statements*'],
});
