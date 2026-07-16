-- Migration: PAN Card & Passport Face Verification columns & Resume Builder Persistence (Milestone 6)
-- Run this script in the Supabase SQL Editor.
-- All statements use ADD COLUMN IF NOT EXISTS / GRANT ALL PRIVILEGES — safe to re-run.

-- Passport pipeline columns
ALTER TABLE candidates
  ADD COLUMN IF NOT EXISTS face_similarity      NUMERIC(5,4);

-- PAN card pipeline columns
ALTER TABLE candidates
  ADD COLUMN IF NOT EXISTS pan_verification_status    VARCHAR(50) DEFAULT 'UNVERIFIED',
  ADD COLUMN IF NOT EXISTS pan_face_matched           BOOLEAN,
  ADD COLUMN IF NOT EXISTS pan_face_similarity        NUMERIC(5,4),
  ADD COLUMN IF NOT EXISTS pan_verification_errors    TEXT[],
  ADD COLUMN IF NOT EXISTS pan_verification_timestamp TIMESTAMPTZ;

-- Resume summary, skills, and projects columns
ALTER TABLE candidates
  ADD COLUMN IF NOT EXISTS resume_summary  TEXT,
  ADD COLUMN IF NOT EXISTS resume_skills   TEXT[],
  ADD COLUMN IF NOT EXISTS resume_projects JSONB;

-- Database Permissions Fix for Resume Builder
-- Grants full privileges to postgres, service_role, authenticated, and anon roles for education & experience tables
GRANT ALL PRIVILEGES ON public.candidate_education TO postgres, service_role, authenticated, anon;
GRANT ALL PRIVILEGES ON public.candidate_experience TO postgres, service_role, authenticated, anon;
