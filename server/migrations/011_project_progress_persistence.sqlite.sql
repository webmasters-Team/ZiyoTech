-- Isolated SQLite test schema counterpart for PostgreSQL migration 011.
ALTER TABLE client_project_stages ADD COLUMN published_by TEXT;
ALTER TABLE client_project_stages ADD COLUMN progress_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE client_project_stages ADD COLUMN progress_revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE client_project_stages ADD COLUMN progress_published_revision INTEGER NOT NULL DEFAULT 0;

ALTER TABLE client_project_tasks ADD COLUMN progress_version INTEGER NOT NULL DEFAULT 0;

ALTER TABLE client_projects ADD COLUMN draft_completion_percentage REAL NOT NULL DEFAULT 0;
ALTER TABLE client_projects ADD COLUMN draft_progress_updated_at TEXT;
ALTER TABLE client_projects ADD COLUMN draft_progress_updated_by TEXT;
ALTER TABLE client_projects ADD COLUMN progress_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE client_projects ADD COLUMN progress_revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE client_projects ADD COLUMN progress_published_revision INTEGER NOT NULL DEFAULT 0;

ALTER TABLE client_project_progress_history ADD COLUMN draft_actual_percentage REAL;
ALTER TABLE client_project_progress_history ADD COLUMN is_published INTEGER NOT NULL DEFAULT 0;
ALTER TABLE client_project_progress_history ADD COLUMN published_at TEXT;
ALTER TABLE client_project_progress_history ADD COLUMN published_by TEXT;
