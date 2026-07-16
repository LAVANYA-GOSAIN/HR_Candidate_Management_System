-- Migration: Add candidate verification fields for AI integration (Milestone 5.6)
-- Run this script in the Supabase SQL Editor to add the required verification columns to the candidates table.

ALTER TABLE candidates 
ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'UNVERIFIED',
ADD COLUMN IF NOT EXISTS overall_confidence VARCHAR(50),
ADD COLUMN IF NOT EXISTS ocr_passed BOOLEAN,
ADD COLUMN IF NOT EXISTS mrz_passed BOOLEAN,
ADD COLUMN IF NOT EXISTS face_matched BOOLEAN,
ADD COLUMN IF NOT EXISTS verification_errors TEXT[],
ADD COLUMN IF NOT EXISTS verification_timestamp TIMESTAMPTZ;
