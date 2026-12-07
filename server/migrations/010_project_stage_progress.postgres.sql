-- PostgreSQL-only Project Progress extension (migration version 10).
-- Additive and reversible by application logic. No records are deleted.

ALTER TABLE client_project_stages
  ADD COLUMN IF NOT EXISTS progress_mode TEXT NOT NULL DEFAULT 'manual'
    CHECK (progress_mode IN ('manual', 'automatic')),
  ADD COLUMN IF NOT EXISTS admin_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS published_completion_percentage NUMERIC NOT NULL DEFAULT 0
    CHECK (published_completion_percentage >= 0 AND published_completion_percentage <= 100),
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS progress_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS progress_updated_by TEXT REFERENCES user_accounts(id);

ALTER TABLE client_projects
  ADD COLUMN IF NOT EXISTS published_completion_percentage NUMERIC NOT NULL DEFAULT 0
    CHECK (published_completion_percentage >= 0 AND published_completion_percentage <= 100),
  ADD COLUMN IF NOT EXISTS progress_published_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS progress_published_by TEXT REFERENCES user_accounts(id);

-- Existing stages receive an equal share only where no weight was configured.
WITH weighted AS (
  SELECT project_id, COUNT(*)::numeric AS stage_count
  FROM client_project_stages
  GROUP BY project_id
)
UPDATE client_project_stages s
SET weight = 100::numeric / weighted.stage_count,
    progress_mode = 'manual'
FROM weighted
WHERE s.project_id = weighted.project_id
  AND COALESCE(s.weight, 0) = 0;
