-- Isolated SQLite test schema counterpart for PostgreSQL migration 009.
ALTER TABLE client_project_tasks ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE client_project_tasks ADD COLUMN assigned_to TEXT;
ALTER TABLE client_project_tasks ADD COLUMN checklist TEXT NOT NULL DEFAULT '[]';
ALTER TABLE client_project_stages ADD COLUMN weight REAL NOT NULL DEFAULT 0;
