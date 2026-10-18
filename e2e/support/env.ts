import { existsSync } from "node:fs";

// Test-only settings written by `npm run env:local` (never loaded by the app).
if (existsSync(".env.e2e.local")) process.loadEnvFile(".env.e2e.local");

function required(name: string): string {
  const value = process.env[name];
  if (!value)
    throw new Error(`${name} is not set. Run \`npm run env:local\` first.`);
  return value;
}

export const supabaseUrl = () => required("SUPABASE_URL");
export const supabaseSecretKey = () => required("SUPABASE_SECRET_KEY");
export const mailpitUrl = () => required("MAILPIT_URL");
export const dbUrl = () => required("DB_URL");
