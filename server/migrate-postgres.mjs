import { loadEnvironment } from './loadEnvironment.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPostgresPool } from './db.js';
import { assertNonProductionDatabaseTarget } from './databaseTargetGuard.js';

loadEnvironment();

assertNonProductionDatabaseTarget();

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDirectory = path.join(here, 'migrations');
const migrations = [
  { version: 1, name: 'initial_schema', file: '001_initial_schema.sql' },
  { version: 2, name: 'sqlite_import_ledger', file: '002_import_ledger.sql' },
];
const telegramIntegrationsRequested = process.argv.includes('--apply-telegram-integrations');
const projectManagementRequested = process.argv.includes('--apply-project-management');
const businessAiProfileRequested = process.argv.includes('--apply-business-ai-profile');
if (projectManagementRequested) {
  if (process.env.PROJECT_MANAGEMENT_MIGRATION_DATABASE_URL !== process.env.DATABASE_URL) {
    throw new Error('Project Management migration requires PROJECT_MANAGEMENT_MIGRATION_DATABASE_URL to be explicitly set to the approved target.');
  }
  migrations.push({ version: 3, name: 'client_project_management', file: '003_client_project_management.postgres.sql' });
  migrations.push({ version: 4, name: 'client_company_profile', file: '004_client_company_profile.postgres.sql' });
  migrations.push({ version: 5, name: 'client_project_directory', file: '005_client_project_directory.postgres.sql' });
  migrations.push({ version: 6, name: 'client_project_category_priority', file: '006_client_project_category_priority.postgres.sql' });
  migrations.push({ version: 7, name: 'advanced_project_workspace', file: '007_advanced_project_workspace.postgres.sql' });
  migrations.push({ version: 8, name: 'project_management_privilege_hardening', file: '008_project_management_privilege_hardening.postgres.sql' });
  migrations.push({ version: 9, name: 'project_management_automation', file: '009_project_management_automation.postgres.sql' });
  migrations.push({ version: 10, name: 'project_stage_progress', file: '010_project_stage_progress.postgres.sql' });
  migrations.push({ version: 11, name: 'project_progress_persistence', file: '011_project_progress_persistence.postgres.sql' });
}
if (telegramIntegrationsRequested) {
  migrations.push({ version: 12, name: 'business_telegram_integrations', file: '012_business_telegram.postgres.sql' });
}
if (businessAiProfileRequested) {
  if (process.env.BUSINESS_AI_PROFILE_MIGRATION_DATABASE_URL !== process.env.DATABASE_URL) {
    throw new Error('Business AI profile migration requires BUSINESS_AI_PROFILE_MIGRATION_DATABASE_URL to be explicitly set to the approved target.');
  }
  migrations.push({ version: 13, name: 'business_ai_profile', file: '013_business_ai_profile.postgres.sql' });
}
const pool = await createPostgresPool();
let client;

try {
  client = await pool.connect();
  const readPublicTables = async () => {
    const result = await client.query(`SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`);
    return result.rows.map((row) => row.table_name);
  };
  const initialTables = await readPublicTables();
  const initialHasLedger = initialTables.includes('schema_migrations');
  const confirmedEmptyTarget = process.argv.includes('--confirm-empty-target');
  if (!initialHasLedger && initialTables.length > 0) {
    throw new Error('Target has public tables but no migration ledger; refusing to alter it.');
  }
  if (!initialHasLedger && !confirmedEmptyTarget) {
    throw new Error('Empty target inspection passed. Re-run with --confirm-empty-target to create the PostgreSQL schema.');
  }

  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock(728391046)');
    const lockedTables = await readPublicTables();
    const lockedHasLedger = lockedTables.includes('schema_migrations');
    if (!lockedHasLedger && lockedTables.length > 0) {
      throw new Error('Target changed after inspection; refusing to alter a non-empty public schema.');
    }
    if (!lockedHasLedger && !confirmedEmptyTarget) {
      throw new Error('Empty target confirmation is required before creating the PostgreSQL schema.');
    }
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    const applied = await client.query('SELECT version FROM schema_migrations');
    const versions = new Set(applied.rows.map((row) => Number(row.version)));
    for (const migration of migrations) {
      if (versions.has(migration.version)) continue;
      const sql = await fs.readFile(path.join(migrationsDirectory, migration.file), 'utf8');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (version, name) VALUES ($1, $2)', [migration.version, migration.name]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
  console.log(telegramIntegrationsRequested || projectManagementRequested || businessAiProfileRequested
    ? 'Requested PostgreSQL migrations are current. No application records were imported.'
    : 'Core PostgreSQL migrations are current. Project Management migration was not requested; no application records were imported.');
} catch (error) {
  console.error(`PostgreSQL migration stopped safely${error?.code ? ` (${error.code})` : ''}: ${error.message}`);
  process.exitCode = 1;
} finally {
  client?.release();
  await pool.end();
}
