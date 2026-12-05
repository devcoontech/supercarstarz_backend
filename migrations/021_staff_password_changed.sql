-- When a staff member last changed their password (2026-12 QA). Sign-in tokens issued before it stop working, so
-- changing a leaked password also signs out whoever was using it. NULL: never changed. Safe to re-run.
ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS password_changed_at timestamptz;
