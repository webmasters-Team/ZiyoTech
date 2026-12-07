-- PostgreSQL-only Project Management automation schema (migration version 9).
-- Additive and local-development scoped. Apply only through the explicit
-- --apply-project-management migration workflow.

CREATE TABLE IF NOT EXISTS client_project_templates (
  id TEXT PRIMARY KEY,
  template_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'custom',
  template_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT REFERENCES user_accounts(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_client_project_templates_category
  ON client_project_templates(category, name);

ALTER TABLE client_project_tasks
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  ADD COLUMN IF NOT EXISTS assigned_to TEXT REFERENCES user_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS checklist JSONB NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS idx_client_project_tasks_assignee
  ON client_project_tasks(assigned_to, due_date);

ALTER TABLE client_project_stages
  ADD COLUMN IF NOT EXISTS weight NUMERIC NOT NULL DEFAULT 0 CHECK (weight >= 0);

ALTER TABLE client_project_tasks DROP CONSTRAINT IF EXISTS client_project_tasks_status_check;
ALTER TABLE client_project_tasks ADD CONSTRAINT client_project_tasks_status_check
  CHECK (status IN ('upcoming', 'in_progress', 'under_review', 'blocked', 'completed'));

ALTER TABLE client_project_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE client_project_templates FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO client_project_templates (id, template_key, name, description, category, template_data, is_builtin)
VALUES
  ('builtin-website', 'website-development', 'Website Development', 'Standard website discovery, design, build, testing and delivery workflow.', 'website', '{"stages":[{"title":"Planning & Requirements","weight":10},{"title":"UI/UX Design","weight":20},{"title":"Frontend Development","weight":25},{"title":"Backend Development","weight":25},{"title":"Testing & Quality Assurance","weight":15},{"title":"Deployment & Delivery","weight":5}],"tasks":["Requirements workshop","Information architecture","Wireframes and approved design","Responsive frontend implementation","CMS or backend integration","Cross-browser QA","Production deployment"]}'::jsonb, TRUE),
  ('builtin-ecommerce', 'ecommerce-development', 'E-commerce Development', 'Storefront, catalog, checkout and launch workflow.', 'ecommerce', '{"stages":[{"title":"Discovery & Catalog Planning","weight":10},{"title":"Storefront Design","weight":20},{"title":"Commerce Development","weight":30},{"title":"Payments & Integrations","weight":20},{"title":"Testing & Launch","weight":20}],"tasks":["Catalog and commerce requirements","Storefront wireframes","Product and category implementation","Payment integration","Inventory or shipping integration","Checkout QA","Production launch"]}'::jsonb, TRUE),
  ('builtin-mobile', 'mobile-app-development', 'Mobile Application Development', 'Mobile product discovery, UX, implementation and launch.', 'mobile', '{"stages":[{"title":"Discovery & Architecture","weight":10},{"title":"UX and Product Design","weight":20},{"title":"Application Development","weight":35},{"title":"Integrations","weight":15},{"title":"Testing & Store Release","weight":20}],"tasks":["Product requirements","Platform architecture","Interactive product design","Core feature implementation","API integrations","Device and regression testing","Store release preparation"]}'::jsonb, TRUE),
  ('builtin-crm', 'crm-erp-development', 'CRM and ERP Development', 'Operational workflow, modules, integrations and rollout.', 'business', '{"stages":[{"title":"Process Discovery","weight":15},{"title":"System Architecture","weight":15},{"title":"Core Modules","weight":30},{"title":"Integrations & Reports","weight":20},{"title":"Testing & Rollout","weight":20}],"tasks":["Workflow and role mapping","Data model architecture","Core module implementation","Access and permissions","Integration and reporting","Data migration QA","User rollout"]}'::jsonb, TRUE),
  ('builtin-ai', 'ai-integration', 'AI Integration', 'AI readiness, implementation, evaluation and rollout.', 'ai', '{"stages":[{"title":"Use-case Discovery","weight":15},{"title":"Data and Prompt Design","weight":20},{"title":"AI Integration","weight":30},{"title":"Evaluation & Safety","weight":20},{"title":"Deployment & Monitoring","weight":15}],"tasks":["Use-case and success criteria","Data readiness review","Prompt or agent design","API integration","Evaluation harness","Safety review","Monitoring and deployment"]}'::jsonb, TRUE),
  ('builtin-custom', 'custom-software-development', 'Custom Software Development', 'Flexible discovery, engineering and delivery workflow.', 'custom', '{"stages":[{"title":"Discovery & Requirements","weight":15},{"title":"Architecture & Design","weight":20},{"title":"Core Development","weight":35},{"title":"Integration & Testing","weight":20},{"title":"Delivery","weight":10}],"tasks":["Requirements workshop","Technical architecture","Core implementation","Integration","Regression testing","Documentation","Delivery and handover"]}'::jsonb, TRUE),
  ('builtin-blank', 'blank-custom-project', 'Blank Custom Project', 'A project shell with no preset stage content.', 'blank', '{"stages":[],"tasks":[]}'::jsonb, TRUE)
ON CONFLICT (template_key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  template_data = EXCLUDED.template_data,
  updated_at = CURRENT_TIMESTAMP;
