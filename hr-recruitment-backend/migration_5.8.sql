-- Migration 5.8: Create candidate_status_audit Table & Security Policies

-- 1. Create candidate_status_audit Table
CREATE TABLE IF NOT EXISTS public.candidate_status_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL REFERENCES public.candidates(id) ON DELETE CASCADE,
    previous_status TEXT,
    new_status TEXT,
    action_type TEXT NOT NULL,
    remarks TEXT,
    changed_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Create Indexes
CREATE INDEX IF NOT EXISTS idx_candidate_status_audit_candidate_id 
    ON public.candidate_status_audit(candidate_id);

CREATE INDEX IF NOT EXISTS idx_candidate_status_audit_created_at 
    ON public.candidate_status_audit(created_at DESC);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.candidate_status_audit ENABLE ROW LEVEL SECURITY;

-- 4. Create Security Policies

-- HR users can read all audit logs
CREATE POLICY "HR users can read all candidate status audit logs"
    ON public.candidate_status_audit
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'HR'
        )
    );

-- HR users can insert audit logs
CREATE POLICY "HR users can insert candidate status audit logs"
    ON public.candidate_status_audit
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'HR'
        )
    );

-- Candidates can read only audit logs where candidate_id belongs to themselves
CREATE POLICY "Candidates can read their own status audit logs"
    ON public.candidate_status_audit
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.candidates
            WHERE candidates.id = candidate_status_audit.candidate_id
            AND candidates.candidate_user_id = auth.uid()
        )
    );
