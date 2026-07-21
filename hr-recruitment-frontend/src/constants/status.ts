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
    INVITED: 'INVITED',
    REGISTERED: 'REGISTERED',
    DOCUMENTS_SUBMITTED: 'DOCUMENTS_SUBMITTED',
    AI_VERIFIED: 'AI_VERIFIED',
    UNDER_REVIEW: 'UNDER_REVIEW',
    APPROVED_FOR_INTERVIEW: 'APPROVED_FOR_INTERVIEW',
    INTERVIEW_SCHEDULED: 'INTERVIEW_SCHEDULED',
    INTERVIEW_COMPLETED: 'INTERVIEW_COMPLETED',
    DRAFT: 'DRAFT',
    SUBMITTED: 'SUBMITTED',
    INTERVIEW_PENDING: 'INTERVIEW_PENDING',
    SELECTED: 'SELECTED',
    REJECTED: 'REJECTED',
    HIRED: 'HIRED',
    ARCHIVED: 'ARCHIVED',
} as const;

export const CANDIDATE_STATUS_STYLES: Record<keyof typeof CANDIDATE_STATUS, { label: string; color: string; bgColor: string; borderColor: string }> = {
    INVITED: { label: 'Invited', color: '#4f5bd5', bgColor: 'rgba(79, 91, 213, 0.1)', borderColor: 'rgba(79, 91, 213, 0.2)' },
    REGISTERED: { label: 'Registered', color: '#0284c7', bgColor: 'rgba(2, 132, 199, 0.1)', borderColor: 'rgba(2, 132, 199, 0.2)' },
    DOCUMENTS_SUBMITTED: { label: 'Documents Submitted', color: '#a855f7', bgColor: 'rgba(168, 85, 247, 0.1)', borderColor: 'rgba(168, 85, 247, 0.2)' },
    AI_VERIFIED: { label: 'AI Verified', color: '#10b981', bgColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)' },
    UNDER_REVIEW: { label: 'Under HR Review', color: '#f59e0b', bgColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.2)' },
    APPROVED_FOR_INTERVIEW: { label: 'Approved for Interview 🎉', color: '#059669', bgColor: 'rgba(5, 150, 105, 0.1)', borderColor: 'rgba(5, 150, 105, 0.2)' },
    INTERVIEW_SCHEDULED: { label: 'Interview Scheduled 📅', color: '#3b82f6', bgColor: 'rgba(59, 130, 246, 0.1)', borderColor: 'rgba(59, 130, 246, 0.2)' },
    INTERVIEW_COMPLETED: { label: 'Interview Completed ✅', color: '#10b981', bgColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)' },
    DRAFT: { label: 'Draft', color: '#94a3b8', bgColor: 'rgba(148, 163, 184, 0.1)', borderColor: 'rgba(148, 163, 184, 0.2)' },
    SUBMITTED: { label: 'Submitted', color: '#3b82f6', bgColor: 'rgba(59, 130, 246, 0.1)', borderColor: 'rgba(59, 130, 246, 0.2)' },
    INTERVIEW_PENDING: { label: 'Interview Pending', color: '#f59e0b', bgColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.2)' },
    SELECTED: { label: 'Selected', color: '#10b981', bgColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)' },
    REJECTED: { label: 'Not Shortlisted', color: '#ef4444', bgColor: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.2)' },
    HIRED: { label: 'Hired', color: '#8b5cf6', bgColor: 'rgba(139, 92, 246, 0.1)', borderColor: 'rgba(139, 92, 246, 0.2)' },
    ARCHIVED: { label: 'Archived', color: '#64748b', bgColor: 'rgba(100, 116, 139, 0.1)', borderColor: 'rgba(100, 116, 139, 0.2)' },
} as const;

// Interview Event Status
export const INTERVIEW_EVENT_STATUS = {
    SCHEDULED: { label: 'Scheduled', color: '#3b82f6', bgColor: 'rgba(59, 130, 246, 0.1)', borderColor: 'rgba(59, 130, 246, 0.2)' },
    RESCHEDULED: { label: 'Rescheduled', color: '#f59e0b', bgColor: 'rgba(245, 158, 11, 0.1)', borderColor: 'rgba(245, 158, 11, 0.2)' },
    COMPLETED: { label: 'Completed', color: '#10b981', bgColor: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)' },
    CANCELLED: { label: 'Cancelled', color: '#ef4444', bgColor: 'rgba(239, 68, 68, 0.1)', borderColor: 'rgba(239, 68, 68, 0.2)' },
    NO_SHOW: { label: 'No Show', color: '#64748b', bgColor: 'rgba(100, 116, 139, 0.1)', borderColor: 'rgba(100, 116, 139, 0.2)' },
} as const;

// AI Validation Status
export const AI_STATUS = {
    PENDING: 'PENDING',
    PROCESSING: 'PROCESSING',
    COMPLETED: 'COMPLETED',
    FAILED: 'FAILED',
} as const;