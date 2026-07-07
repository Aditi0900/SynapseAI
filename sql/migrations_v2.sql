-- ============================================================
-- Migration v2 — apply these on top of migrations.sql
-- Run in Supabase SQL editor if you already applied v1.
-- ============================================================

-- Add citations column to messages (stores JSON array of citation objects)
ALTER TABLE messages ADD COLUMN IF NOT EXISTS citations JSONB DEFAULT '[]';

-- Add output column to agent_traces (stores the raw agent response text)
ALTER TABLE agent_traces ADD COLUMN IF NOT EXISTS output TEXT;

-- Ensure agents table has updated_at column (should already exist, safe to re-add if missing)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'agents' AND column_name = 'updated_at'
  ) THEN
    ALTER TABLE agents ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();
  END IF;
END $$;

-- Users convenience view (mirrors auth.users)
CREATE OR REPLACE VIEW public.users AS
  SELECT
    id,
    email,
    created_at,
    raw_user_meta_data AS user_metadata
  FROM auth.users;
