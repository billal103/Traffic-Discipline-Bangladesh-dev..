// Applies the supabase/*.sql files to a Postgres database in the README order.
//
// Usage:
//   node scripts/apply-migrations.mjs "postgresql://postgres:PASSWORD@HOST:5432/postgres"
//   (or set DATABASE_URL in the environment, .env.local or .env)
//   npm run db:migrate -- --only 002_case_management.sql 002_case_management_rls.sql
//   npm run db:migrate -- --from 002a_status_enum.sql
//
// Each file is sent as its own simple-protocol query, i.e. its own implicit
// transaction — the same as "one file per run" in the Supabase SQL editor.
// That is what lets 002a_status_enum.sql / 005a_notification_channel_enum.sql
// (which each ALTER TYPE ... ADD VALUE) commit before the file that uses the
// new enum value runs.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
const sqlDir = join(__dirname, "..", "supabase");

const FILES = [
  "schema.sql",
  "rls.sql",
  "seed.sql",
  "002a_status_enum.sql",
  "002_case_management.sql",
  "002_case_management_rls.sql",
  "003_seed_case_management.sql",
  "004_public_analytics.sql",
  "005a_notification_channel_enum.sql",
  "005_advanced_features.sql",
  "005_advanced_features_rls.sql",
  "006_anonymous_submission_fix.sql",
  "007_profile_self_service.sql",
  "008_resolution_summary.sql",
  "009_citizen_edit_window.sql",
  "010a_role_enum.sql",
  "010_jurisdiction.sql",
  "010_jurisdiction_rls.sql",
];

// Load DATABASE_URL / PG* from .env.local then .env (no extra dependency).
for (const envFile of [".env.local", ".env"]) {
  let text;
  try {
    text = readFileSync(join(__dirname, "..", envFile), "utf8");
  } catch {
    continue;
  }
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || !(m[1] === "DATABASE_URL" || m[1].startsWith("PG"))) continue;
    if (process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

// Args:
//   <connection string>     optional, first arg starting with postgres
//   --only a.sql b.sql      run just these files (in the given order)
//   --from 002a_status_enum.sql   run that file and everything after it
const args = process.argv.slice(2);
const urlArg = args.find((a) => /^postgres(ql)?:\/\//.test(a));
const rest = args.filter((a) => a !== urlArg);
const strip = (f) => f.replace(/^supabase\//, "");

let filesToRun = FILES;
if (rest[0] === "--only") {
  filesToRun = rest.slice(1).map(strip);
} else if (rest[0] === "--from") {
  const start = FILES.indexOf(strip(rest[1] ?? ""));
  if (start === -1) {
    console.error(`--from: unknown file "${rest[1]}". Known files:\n  ${FILES.join("\n  ")}`);
    process.exit(1);
  }
  filesToRun = FILES.slice(start);
}
if (filesToRun.length === 0) {
  console.error("No files to run.");
  process.exit(1);
}

const connectionString = urlArg || process.env.DATABASE_URL;
if (!connectionString && !process.env.PGHOST) {
  console.error(
    "No database connection set.\n" +
      "Add DATABASE_URL to .env.local, e.g.\n" +
      '  DATABASE_URL="postgresql://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:5432/postgres"\n' +
      "(Supabase dashboard → Connect → Session pooler), or pass it as the first argument."
  );
  process.exit(1);
}

// Fall back to discrete params (avoids URL-encoding a password with % * etc.)
const client = new pg.Client(
  connectionString
    ? { connectionString, ssl: { rejectUnauthorized: false } }
    : {
        host: process.env.PGHOST,
        port: Number(process.env.PGPORT || 5432),
        user: process.env.PGUSER,
        password: process.env.PGPASSWORD,
        database: process.env.PGDATABASE || "postgres",
        ssl: { rejectUnauthorized: false },
      }
);

await client.connect();
console.log("connected\n");

for (const file of filesToRun) {
  const sql = readFileSync(join(sqlDir, file), "utf8");
  process.stdout.write(`running ${file} … `);
  try {
    await client.query(sql);
    console.log("ok");
  } catch (err) {
    console.log("FAILED");
    console.error(`\n${file}: ${err.message}\n`);
    await client.end();
    process.exit(1);
  }
}

await client.end();
console.log("\nAll migrations applied.");
