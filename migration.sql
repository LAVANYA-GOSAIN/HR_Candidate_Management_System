-- Migration: Standardize candidate document types check constraint & unique index
-- Safe migration:
-- 1. Recreates chk_document_type to enforce the standardized list.
-- 2. Updates unique_active_resume_per_candidate index to apply ONLY to single-document types.

-- Recreate document type validation CHECK constraint
ALTER TABLE candidate_documents DROP CONSTRAINT IF EXISTS chk_document_type;

ALTER TABLE candidate_documents ADD CONSTRAINT chk_document_type 
CHECK (document_type IN (
  'PROFILE_PHOTO',
  'RESUME',
  'PASSPORT',
  'PAN_CARD',
  'OTHER_ID_PROOF',
  'ACADEMIC_TRANSCRIPT',
  'CERTIFICATE',
  'INTERNSHIP_CERTIFICATE',
  'TRAINING_CERTIFICATE',
  'OTHER_DOCUMENT'
));

-- Recreate active document uniqueness index to only enforce constraints on single-document categories
DROP INDEX IF EXISTS unique_active_resume_per_candidate;

CREATE UNIQUE INDEX unique_active_resume_per_candidate 
ON candidate_documents (candidate_id, document_type) 
WHERE (
  is_active = true 
  AND document_type IN (
    'PROFILE_PHOTO',
    'RESUME',
    'PASSPORT',
    'PAN_CARD',
    'OTHER_ID_PROOF',
    'ACADEMIC_TRANSCRIPT'
  )
);
