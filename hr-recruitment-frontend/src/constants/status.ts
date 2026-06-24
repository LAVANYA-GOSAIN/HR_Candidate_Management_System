// User Roles
export const USER_ROLES = {
    HR: 'HR',
    INTERVIEWER: 'INTERVIEWER',
    CANDIDATE: 'CANDIDATE',
} as const;

// Job Status
export const JOB_STATUS = {
    OPEN: 'OPEN',
    CLOSED: 'CLOSED',
    ON_HOLD: 'ON_HOLD',
} as const;

// Candidate Status
export const CANDIDATE_STATUS = {
    DRAFT: 'DRAFT',
    SUBMITTED: 'SUBMITTED',
    INTERVIEW_PENDING: 'INTERVIEW_PENDING',
    SELECTED: 'SELECTED',
    REJECTED: 'REJECTED',
    HIRED: 'HIRED',
    ARCHIVED: 'ARCHIVED',
} as const;

export const CANDIDATE_STATUS_STYLES: Record<keyof typeof CANDIDATE_STATUS, { label: string; color: string; bgColor: string; borderColor: string }> = {
    DRAFT: { label: 'Draft', color: '#94a3b8', bgColor: 'rgba(148, 163, 184, 0.1)', borderColor: 'rgba(148, 163, 184, 0.2)' },
    SUBMITTED: { label: 'Submitted', color: '#3b82f6', bgColor: 'rgba(59, 130, 246, 0.1)', borderColor: 'rgba(59, 130, 246, 0.2)' },
    INTERVIEW_PENDING: { label: 'Interview Pending', color: '#f59e0b', bgColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.2)' },
    SELECTED: { label: 'Selected', color: '#10b981', bgColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)' },
    REJECTED: { label: 'Rejected', color: '#ef4444', bgColor: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.2)' },
    HIRED: { label: 'Hired', color: '#8b5cf6', bgColor: 'rgba(139, 92, 246, 0.1)', borderColor: 'rgba(139, 92, 246, 0.2)' },
    ARCHIVED: { label: 'Archived', color: '#64748b', bgColor: 'rgba(100, 116, 139, 0.1)', borderColor: 'rgba(100, 116, 139, 0.2)' },
} as const;


// Interview Status
export const INTERVIEW_STATUS = {
    PENDING: 'PENDING',
    COMPLETED: 'COMPLETED',
    PASSED: 'PASSED',
    FAILED: 'FAILED',
    CANCELLED: 'CANCELLED',
} as const;

// AI Validation Status
export const AI_STATUS = {
    PENDING: 'PENDING',
    PROCESSING: 'PROCESSING',
    COMPLETED: 'COMPLETED',
    FAILED: 'FAILED',
} as const;