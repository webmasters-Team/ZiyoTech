-- Isolated SQLite test schema counterpart for PostgreSQL migration 010.
ALTER TABLE client_project_stages ADD COLUMN progress_mode TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE client_project_stages ADD COLUMN admin_notes TEXT NOT NULL DEFAULT '';
ALTER TABLE client_project_stages ADD COLUMN published_completion_percentage REAL NOT NULL DEFAULT 0;
ALTER TABLE client_project_stages ADD COLUMN published_at TEXT;
ALTER TABLE client_project_stages ADD COLUMN progress_updated_at TEXT;
ALTER TABLE client_project_stages ADD COLUMN progress_updated_by TEXT;

ALTER TABLE client_projects ADD COLUMN published_completion_percentage REAL NOT NULL DEFAULT 0;
ALTER TABLE client_projects ADD COLUMN progress_published_at TEXT;
ALTER TABLE client_projects ADD COLUMN progress_published_by TEXT;
