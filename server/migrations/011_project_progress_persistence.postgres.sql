-- PostgreSQL-only Project Progress persistence hardening (migration version 11).
-- Additive, backward-compatible, and record-preserving.
-- No stage, task, milestone, company, project, or access-code records are deleted.

ALTER TABLE client_project_stages
  ADD COLUMN IF NOT EXISTS weight NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS progress_mode TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS published_completion_percentage NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS progress_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS progress_updated_by TEXT REFERENCES user_accounts(id),
  ADD COLUMN IF NOT EXISTS published_by TEXT REFERENCES user_accounts(id),
  ADD COLUMN IF NOT EXISTS progress_version BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS progress_revision BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS progress_published_revision BIGINT NOT NULL DEFAULT 0;

ALTER TABLE client_project_tasks
  ADD COLUMN IF NOT EXISTS progress_version BIGINT NOT NULL DEFAULT 0;

ALTER TABLE client_projects
  ADD COLUMN IF NOT EXISTS draft_completion_percentage NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS draft_progress_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS draft_progress_updated_by TEXT REFERENCES user_accounts(id),
  ADD COLUMN IF NOT EXISTS published_completion_percentage NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS progress_published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS progress_published_by TEXT REFERENCES user_accounts(id),
  ADD COLUMN IF NOT EXISTS progress_version BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS progress_revision BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS progress_published_revision BIGINT NOT NULL DEFAULT 0;

ALTER TABLE client_project_progress_history
  ADD COLUMN IF NOT EXISTS draft_actual_percentage NUMERIC,
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS published_by TEXT REFERENCES user_accounts(id);

ALTER TABLE client_project_stages
  DROP CONSTRAINT IF EXISTS client_project_stages_progress_mode_check,
  DROP CONSTRAINT IF EXISTS client_project_stages_weight_check,
  DROP CONSTRAINT IF EXISTS client_project_stages_completion_percentage_check,
  DROP CONSTRAINT IF EXISTS client_project_stages_published_completion_percentage_check,
  DROP CONSTRAINT IF EXISTS client_project_stages_draft_completion_percentage_check;

ALTER TABLE client_project_stages
  ADD CONSTRAINT client_project_stages_progress_mode_check CHECK (progress_mode IN ('manual', 'automatic')),
  ADD CONSTRAINT client_project_stages_weight_check CHECK (weight >= 0 AND weight <= 100),
  ADD CONSTRAINT client_project_stages_completion_percentage_check CHECK (completion_percentage >= 0 AND completion_percentage <= 100),
  ADD CONSTRAINT client_project_stages_published_completion_percentage_check CHECK (published_completion_percentage >= 0 AND published_completion_percentage <= 100);

ALTER TABLE client_project_tasks
  DROP CONSTRAINT IF EXISTS client_project_tasks_weight_check,
  DROP CONSTRAINT IF EXISTS client_project_tasks_completion_percentage_check;
ALTER TABLE client_project_tasks
  ADD CONSTRAINT client_project_tasks_weight_check CHECK (weight > 0 AND weight <= 1000),
  ADD CONSTRAINT client_project_tasks_completion_percentage_check CHECK (completion_percentage >= 0 AND completion_percentage <= 100);

ALTER TABLE client_project_milestones
  DROP CONSTRAINT IF EXISTS client_project_milestones_weight_check;
ALTER TABLE client_project_milestones
  ADD CONSTRAINT client_project_milestones_weight_check CHECK (weight > 0 AND weight <= 1000);

ALTER TABLE client_projects
  DROP CONSTRAINT IF EXISTS client_projects_draft_completion_percentage_check,
  DROP CONSTRAINT IF EXISTS client_projects_published_completion_percentage_check;
ALTER TABLE client_projects
  ADD CONSTRAINT client_projects_draft_completion_percentage_check CHECK (draft_completion_percentage >= 0 AND draft_completion_percentage <= 100),
  ADD CONSTRAINT client_projects_published_completion_percentage_check CHECK (published_completion_percentage >= 0 AND published_completion_percentage <= 100);

CREATE INDEX IF NOT EXISTS idx_client_project_stages_progress_version
  ON client_project_stages(project_id, progress_version);
CREATE INDEX IF NOT EXISTS idx_client_project_tasks_progress_version
  ON client_project_tasks(project_id, progress_version);
CREATE INDEX IF NOT EXISTS idx_client_projects_progress_version
  ON client_projects(id, progress_version);
CREATE INDEX IF NOT EXISTS idx_client_project_progress_history_published
  ON client_project_progress_history(project_id, is_published, recorded_at);
