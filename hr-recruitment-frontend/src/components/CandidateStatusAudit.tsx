import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuthStore } from '../store/useAuthStore'
import {
  LayoutDashboard,
  User,
  FileText,
  FileCheck,
  Clock,
  LogOut,
  CheckCircle2,
  XCircle,
  Loader2
} from 'lucide-react'
import { AIVerificationCard } from './AIVerificationCard'

interface CandidateRecord {
  id: string
  first_name: string
  last_name: string
  email: string
  status: string
  // Passport verification fields (symmetric with PAN)
  verificationStatus?: string
  overallConfidence?: string
  passportNumber?: string
  faceMatched?: boolean
  faceConfidence?: string | null
  faceSimilarity?: number | null
  faceMatchThreshold?: number | null
  verificationErrors?: string[]
  lastVerificationTime?: string
  verificationSummary?: {
    ocrPassed: boolean
    mrzPassed: boolean
    faceMatched: boolean
  }
  // PAN card verification fields (symmetric with Passport)
  panVerificationStatus?: string
  panFaceConfidence?: string | null
  panFaceMatched?: boolean
  panFaceSimilarity?: number | null
  panFaceMatchThreshold?: number | null
  panVerificationErrors?: string[]
  panVerificationTime?: string
  offer_accepted?: boolean
  updated_at?: string
  created_at?: string
}

interface DocumentRecord {
  id: string
  document_type: string
  file_name: string
  is_active: boolean
  uploaded_at: string
}

const TIMELINE_STEPS = [
  {
    id: 'personal',
    title: 'Personal Details Submitted',
    description: 'Provide basic demographic information and contact details.'
  },
  {
    id: 'documents',
    title: 'Verification Documents Uploaded',
    description: 'Upload your Passport, Profile Photo, and PAN Card for identity verification.'
  },
  {
    id: 'passport_verify',
    title: 'Passport Verification',
    description: 'AI-powered face matching between your passport photo and profile selfie using biometric analysis.'
  },
  {
    id: 'pan_verify',
    title: 'PAN Card Verification',
    description: 'AI-powered face matching between your PAN card and profile photo to confirm identity.'
  },
  {
    id: 'review',
    title: 'Recruiter Review',
    description: 'Manual recruiter verification review and status validation.'
  },
  {
    id: 'interview',
    title: 'Interview Scheduled',
    description: 'Onboarding interview scheduled with hiring manager & evaluation panel.'
  },
  {
    id: 'interview_completed',
    title: 'Interview Completed',
    description: 'Evaluation feedback submitted by panel interviewers.'
  },
  {
    id: 'hr_review',
    title: 'Under HR Review',
    description: 'HR decision pending for offer management & hiring phase.'
  }
]

export function CandidateStatusAudit() {
  const navigate = useNavigate()
  const clearAuth = useAuthStore((state) => state.clearAuth)

  const [loading, setLoading] = useState(true)
  const [candidate, setCandidate] = useState<CandidateRecord | null>(null)
  const [docs, setDocs] = useState<DocumentRecord[]>([])
  const [auditLogs, setAuditLogs] = useState<any[]>([])
  const [fetchError, setFetchError] = useState<string | null>(null)


  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token

        if (!token) {
          setFetchError('Authentication session not found. Please log in again.')
          setLoading(false)
          return
        }

        const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'

        // 1. Fetch Candidate Profile
        const profileRes = await fetch(`${backendUrl}/api/candidate/profile`, {
          headers: { 'Authorization': `Bearer ${token}` }
        })
        const profileData = await profileRes.json()

        if (!profileRes.ok) {
          throw new Error(profileData.error || 'Failed to retrieve candidate information.')
        }

        setCandidate(profileData)

        // 2. Fetch Candidate Documents
        const docsRes = await fetch(`${backendUrl}/api/candidate/documents`, {
          headers: { 'Authorization': `Bearer ${token}` }
        })
        const docsData = await docsRes.json()

        if (docsRes.ok && docsData.success) {
          setDocs(docsData.documents || [])
        }
        // 3. Fetch Status Audit History
        if (profileData?.id) {
          const auditRes = await fetch(`${backendUrl}/api/candidate/${profileData.id}/status-audit`, {
            headers: { 'Authorization': `Bearer ${token}` }
          })
          const auditData = await auditRes.json()
          if (auditRes.ok && auditData.success) {
            setAuditLogs(auditData.audit || [])
          }
        }
      } catch (err: any) {
        console.error('Error fetching status audit:', err)
        setFetchError(err.message || 'Failed to retrieve status audit information.')
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    clearAuth()
    navigate('/')
  }

  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <Loader2 size={48} className="spinner" style={styles.spinner} />
        <p style={styles.loadingText}>Loading application timeline...</p>
      </div>
    )
  }

  if (fetchError || !candidate) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.errorCard}>
          <h2 style={styles.errorTitle}>Error Loading Timeline</h2>
          <p style={styles.errorText}>{fetchError || 'Unable to load status audit details.'}</p>
          <button onClick={() => navigate('/')} style={styles.backBtn}>Return Home</button>
        </div>
      </div>
    )
  }

  // Evaluate dynamic step statuses
  const hasPassport = docs.some(d => d.document_type === 'PASSPORT')
  const hasSelfie = docs.some(d => d.document_type === 'PROFILE_PHOTO')
  const hasPan = docs.some(d => d.document_type === 'PAN_CARD')

  const stepStatuses: Record<string, 'completed' | 'in-progress' | 'pending' | 'failed'> = {
    personal: 'completed',
    documents: 'pending',
    passport_verify: 'pending',
    pan_verify: 'pending',
    review: 'pending',
    interview: 'pending',
    offer: 'pending'
  }

  // 1. Documents Status — needs Passport + Selfie + PAN to be complete
  const uploadedCount = [hasPassport, hasSelfie, hasPan].filter(Boolean).length
  if (uploadedCount === 3) {
    stepStatuses.documents = 'completed'
  } else if (uploadedCount > 0) {
    stepStatuses.documents = 'in-progress'
  }

  // 2. Passport Verification — independent, triggers once Passport + Selfie uploaded
  if (hasPassport && hasSelfie) {
    const vStatus = candidate.verificationStatus?.toUpperCase() || 'UNVERIFIED'
    if (vStatus === 'VERIFIED' || vStatus === 'VERIFIED_WITH_WARNINGS') {
      stepStatuses.passport_verify = 'completed'
    } else if (vStatus === 'FAILED') {
      stepStatuses.passport_verify = 'failed'
    } else {
      stepStatuses.passport_verify = 'in-progress'
    }
  }

  // 3. PAN Verification — independent, triggers once PAN + Selfie uploaded
  if (hasPan && hasSelfie) {
    const panStatus = candidate.panVerificationStatus?.toUpperCase() || 'UNVERIFIED'
    if (panStatus === 'VERIFIED' || panStatus === 'VERIFIED_WITH_WARNINGS') {
      stepStatuses.pan_verify = 'completed'
    } else if (panStatus === 'FAILED') {
      stepStatuses.pan_verify = 'failed'
    } else {
      stepStatuses.pan_verify = 'in-progress'
    }
  }

  // 4. Recruiter Review — unlocks when candidate is approved or in review
  const passportDone = stepStatuses.passport_verify === 'completed' || stepStatuses.passport_verify === 'failed'
  const panDone = stepStatuses.pan_verify === 'completed' || stepStatuses.pan_verify === 'failed'
  if (passportDone && panDone) {
    if (['APPROVED_FOR_INTERVIEW', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED'].includes(candidate.status)) {
      stepStatuses.review = 'completed'
    } else if (candidate.status === 'AI_VERIFIED' || candidate.status === 'UNDER_REVIEW') {
      stepStatuses.review = 'in-progress'
    } else {
      stepStatuses.review = 'pending'
    }
  }

  // 5. Interview Scheduled
  if (['INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED'].includes(candidate.status)) {
    stepStatuses.interview = 'completed'
  } else if (candidate.status === 'APPROVED_FOR_INTERVIEW') {
    stepStatuses.interview = 'in-progress'
  } else {
    stepStatuses.interview = 'pending'
  }

  // 6. Interview Completed
  if (candidate.status === 'INTERVIEW_COMPLETED') {
    stepStatuses.interview_completed = 'completed'
  } else {
    stepStatuses.interview_completed = 'pending'
  }

  // 7. Under HR Review (Pending placeholder for next Offer Management milestone)
  if (candidate.status === 'INTERVIEW_COMPLETED') {
    stepStatuses.hr_review = 'in-progress'
  } else {
    stepStatuses.hr_review = 'pending'
  }

  // Cascade Rule: Blocks after first non-terminal state
  const stepIds = ['personal', 'documents', 'passport_verify', 'pan_verify', 'review', 'interview', 'interview_completed', 'hr_review']
  let blockRemaining = false
  for (const stepId of stepIds) {
    if (stepId === 'passport_verify' || stepId === 'pan_verify') continue  // Skip: independent milestones
    if (blockRemaining) {
      stepStatuses[stepId] = 'pending'
    } else if (stepStatuses[stepId] === 'in-progress') {
      blockRemaining = true
    }
  }

  // Timestamps mapping
  const stepTimestamps: Record<string, string | undefined> = {
    personal: candidate.created_at || candidate.updated_at,
    documents: docs.length > 0 ? docs[0].uploaded_at : undefined,
    passport_verify: candidate.lastVerificationTime,
    pan_verify: candidate.panVerificationTime,
    review: candidate.status !== 'DRAFT' ? candidate.updated_at : undefined,
    interview: (candidate.status === 'INTERVIEW_SCHEDULED' || candidate.status === 'INTERVIEW_COMPLETED') ? candidate.updated_at : undefined,
    interview_completed: candidate.status === 'INTERVIEW_COMPLETED' ? candidate.updated_at : undefined,
    hr_review: undefined
  }

  const candidateName = `${candidate.first_name} ${candidate.last_name}`
  const lastUpdatedTime = candidate.updated_at
    ? new Date(candidate.updated_at).toLocaleString()
    : new Date().toLocaleString()

  // Icon Resolver
  const getTimelineIcon = (state: string) => {
    switch (state) {
      case 'completed':
        return <CheckCircle2 size={16} style={{ color: '#10b981' }} />
      case 'failed':
        return <XCircle size={16} style={{ color: '#ef4444' }} />
      case 'in-progress':
        return <Loader2 size={16} className="spinner" style={{ color: '#3b82f6' }} />
      default:
        return <div style={styles.pendingDot} />
    }
  }

  // Card status mapping label helper
  const getAuditStatusLabel = () => {
    if (candidate.status === 'HIRED') return 'HIRED & ONBOARDED'
    if (candidate.status === 'INTERVIEWED') return 'INTERVIEW PHASE'
    if (candidate.status === 'DRAFT') {
      if (candidate.verificationStatus === 'FAILED') return 'VERIFICATION BLOCKED'
      if (candidate.verificationStatus?.startsWith('VERIFIED')) return 'UNDER RECRUITER REVIEW'
      return 'ONBOARDING DETAILS SUBMITTED'
    }
    return candidate.status.toUpperCase()
  }



  return (
    <div className="dashboard-layout" style={styles.container}>
      {/* Sidebar Navigation */}
      <aside style={styles.sidebar}>
        <div style={styles.sidebarHeader}>
          <div style={styles.avatar}>
            <span>{candidate.first_name[0]}{candidate.last_name[0]}</span>
          </div>
          <div>
            <h1 style={styles.sidebarTitle}>Candidate Portal</h1>
            <p style={styles.sidebarSubtitle}>{candidateName}</p>
          </div>
        </div>

        <nav style={styles.navGroup}>
          <div
            onClick={() => navigate('/candidate/dashboard', { state: { activeTab: 'dashboard' } })}
            style={styles.navLink}
            className="nav-link-hover"
            title="Dashboard Overview"
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </div>

          <div
            onClick={() => navigate('/candidate/profile')}
            style={styles.navLink}
            className="nav-link-hover"
            title="Complete Profile"
          >
            <User size={18} />
            <span>Complete Profile</span>
          </div>

          <div
            onClick={() => navigate('/candidate/dashboard', { state: { activeTab: 'documents' } })}
            style={styles.navLink}
            className="nav-link-hover"
            title="Resume"
          >
            <FileText size={18} />
            <span>Resume</span>
          </div>

          <div
            onClick={() => navigate('/candidate/documents')}
            style={styles.navLink}
            className="nav-link-hover"
            title="Documents & Verification"
          >
            <FileCheck size={18} />
            <span>Documents & Verification</span>
          </div>

          <div style={styles.navLinkActive} title="Application Status Timeline">
            <Clock size={18} />
            <span>Status Audit</span>
          </div>
        </nav>
      </aside>

      {/* Main Content Area */}
      <main style={styles.main}>
        <div style={styles.mainContainer}>
          <header style={styles.header}>
            <div style={styles.headerLeft}>
              <h2 style={styles.welcomeText}>Application Tracker</h2>
              <p style={styles.headerSubtitle}>Monitor your onboarding progress, milestones, and identity verification lifecycle.</p>
            </div>
            <button onClick={handleLogout} style={styles.logoutBtnHeader}>
              <LogOut size={16} />
              <span>Sign Out</span>
            </button>
          </header>

          {/* Audit Summary Header Card */}
          <div style={styles.summaryCard}>
            <div style={styles.summaryGrid}>
              <div style={styles.summaryField}>
                <span style={styles.summaryLabel}>Candidate Name</span>
                <span style={styles.summaryValue}>{candidateName}</span>
              </div>
              <div style={styles.summaryField}>
                <span style={styles.summaryLabel}>Candidate ID</span>
                <span style={{ ...styles.summaryValue, fontFamily: 'monospace', fontSize: '0.85rem' }}>{candidate.id}</span>
              </div>
              <div style={styles.summaryField}>
                <span style={styles.summaryLabel}>Overall Progress Status</span>
                <span style={styles.summaryValue}>{getAuditStatusLabel()}</span>
              </div>
              <div style={styles.summaryField}>
                <span style={styles.summaryLabel}>Verification Status</span>
                <span style={{
                  ...styles.statusBadge,
                  backgroundColor: candidate.verificationStatus?.startsWith('VERIFIED') ? '#ecfdf5' : (candidate.verificationStatus === 'FAILED' ? '#fef2f2' : '#f1f5f9'),
                  color: candidate.verificationStatus?.startsWith('VERIFIED') ? '#10b981' : (candidate.verificationStatus === 'FAILED' ? '#ef4444' : '#64748b'),
                  borderColor: candidate.verificationStatus?.startsWith('VERIFIED') ? 'rgba(16, 185, 129, 0.2)' : (candidate.verificationStatus === 'FAILED' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(100, 116, 139, 0.2)')
                }}>
                  {candidate.verificationStatus || 'UNVERIFIED'}
                </span>
              </div>
              <div style={styles.summaryField}>
                <span style={styles.summaryLabel}>Last Updated</span>
                <span style={{ ...styles.summaryValue, fontSize: '0.85rem', color: '#64748b' }}>{lastUpdatedTime}</span>
              </div>
            </div>
          </div>

          {/* Connected Progress Timeline Grid */}
          <div style={styles.timelineSectionGrid}>
            {/* Timeline Milestones list */}
            <div style={styles.timelineContainer}>
              <h3 style={styles.sectionTitle}>Journey Timeline</h3>
              <div style={styles.timelineList}>
                {TIMELINE_STEPS.map((step, idx) => {
                  const state = stepStatuses[step.id] || 'pending'
                  const timestamp = stepTimestamps[step.id]
                  const showConnector = idx < TIMELINE_STEPS.length - 1

                  return (
                    <div
                      key={step.id}
                      style={styles.timelineRow}
                      aria-label={`Milestone: ${step.title}. Status: ${state}`}
                    >
                      {/* Vertical line connector */}
                      {showConnector && (
                        <div
                          style={{
                            ...styles.timelineLine,
                            backgroundColor: state === 'completed' ? '#10b981' : '#cbd5e1'
                          }}
                        />
                      )}

                      {/* Icon Indicator */}
                      <div
                        style={{
                          ...styles.iconCircle,
                          backgroundColor: state === 'completed' ? '#ecfdf5' : (state === 'failed' ? '#fef2f2' : (state === 'in-progress' ? '#eff6ff' : '#ffffff')),
                          border: `2px solid ${state === 'completed' ? '#10b981' : (state === 'failed' ? '#ef4444' : (state === 'in-progress' ? '#3b82f6' : '#cbd5e1'))}`
                        }}
                      >
                        {getTimelineIcon(state)}
                      </div>

                      {/* Title & details description */}
                      <div style={styles.timelineDetails}>
                        <div style={styles.stepHeader}>
                          <h4 style={{
                            ...styles.stepTitle,
                            color: state === 'completed' ? '#0f172a' : (state === 'failed' ? '#ef4444' : (state === 'in-progress' ? '#2563eb' : '#64748b'))
                          }}>
                            {step.title}
                          </h4>
                          {timestamp && (
                            <span style={styles.stepTime}>
                              {new Date(timestamp).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <p style={styles.stepDesc}>{step.description}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Embedded Reusable AI Card details */}
            <div style={styles.verificationCardPane}>
              <h3 style={styles.sectionTitle}>Verification Details</h3>

              {/* Passport Verification Card */}
              {stepStatuses.passport_verify === 'pending' && !hasPassport && !hasSelfie ? (
                <div style={styles.placeholderCard}>
                  <Clock size={32} style={{ color: '#94a3b8', marginBottom: '12px' }} />
                  <h4>Waiting for documents</h4>
                  <p style={styles.placeholderText}>
                    Please upload your Passport and Profile Photo to begin Passport verification.
                  </p>
                  <button onClick={() => navigate('/candidate/documents')} style={styles.actionBtnLink}>
                    Go to Documents Upload
                  </button>
                </div>
              ) : (
                <AIVerificationCard
                  viewerRole="candidate"
                  verificationStatus={candidate.verificationStatus}
                  overallConfidence={candidate.faceConfidence ?? candidate.overallConfidence}
                  passportNumber={candidate.passportNumber}
                  verificationErrors={candidate.verificationErrors}
                  lastVerificationTime={candidate.lastVerificationTime}
                  verificationSummary={candidate.verificationSummary}
                  similarity={candidate.faceSimilarity}
                  matchThreshold={candidate.faceMatchThreshold ?? undefined}
                />
              )}

              {/* PAN Card Verification Card */}
              {stepStatuses.pan_verify === 'pending' && !hasPan ? (
                <div style={{ ...styles.placeholderCard, marginTop: '16px' }}>
                  <Clock size={32} style={{ color: '#94a3b8', marginBottom: '12px' }} />
                  <h4>PAN Card not uploaded</h4>
                  <p style={styles.placeholderText}>
                    Upload your PAN card to enable PAN face verification.
                  </p>
                  <button onClick={() => navigate('/candidate/documents')} style={styles.actionBtnLink}>
                    Go to Documents Upload
                  </button>
                </div>
              ) : (
                <AIVerificationCard
                  cardType="pan"
                  viewerRole="candidate"
                  verificationStatus={candidate.panVerificationStatus}
                  overallConfidence={candidate.panFaceConfidence ?? undefined}
                  verificationErrors={candidate.panVerificationErrors}
                  lastVerificationTime={candidate.panVerificationTime}
                  similarity={candidate.panFaceSimilarity}
                  matchThreshold={candidate.panFaceMatchThreshold ?? undefined}
                  verificationSummary={{
                    ocrPassed: true,
                    mrzPassed: true,
                    faceMatched: candidate.panFaceMatched ?? false
                  }}
                />
              )}

              {/* Status Audit Log Stream */}
              {auditLogs.length > 0 && (
                <div style={{ marginTop: '24px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
                  <h4 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: 600, color: '#1e293b' }}>
                    Activity Audit Log Stream
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {auditLogs.map((log) => (
                      <div key={log.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #f1f5f9', fontSize: '0.82rem' }}>
                        <div>
                          <strong style={{ color: '#4f5bd5' }}>{log.action_type}</strong>
                          {log.remarks && <span style={{ color: '#475569', marginLeft: '8px' }}>— {log.remarks}</span>}
                        </div>
                        <div style={{ color: '#94a3b8', fontSize: '0.75rem' }}>
                          {new Date(log.created_at).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

const styles = {
  container: {
    display: 'flex',
    width: '100vw',
    height: '100vh',
    overflow: 'hidden',
    backgroundColor: '#f8fafc',
    fontFamily: 'Inter, sans-serif'
  },
  sidebar: {
    width: '280px',
    height: '100vh',
    borderRight: '1px solid #e2e8f0',
    backgroundColor: '#ffffff',
    padding: '2.5rem 1.5rem',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2.5rem',
    flexShrink: 0,
    boxSizing: 'border-box' as const
  },
  sidebarHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px'
  },
  avatar: {
    width: '40px',
    height: '40px',
    borderRadius: '10px',
    backgroundColor: '#4F5BD5',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#ffffff',
    fontWeight: 600,
    fontSize: '0.9rem'
  },
  sidebarTitle: {
    fontSize: '1.2rem',
    fontWeight: 700,
    fontFamily: "'Fraunces', serif",
    color: '#0f172a',
    margin: 0
  },
  sidebarSubtitle: {
    fontSize: '0.8rem',
    color: '#64748b',
    margin: 0,
    marginTop: '2px'
  },
  navGroup: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '8px',
    flexGrow: 1
  },
  navLink: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 16px',
    borderRadius: '10px',
    color: '#64748b',
    fontSize: '0.9rem',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    textAlign: 'left' as const
  },
  navLinkActive: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 16px',
    borderRadius: '10px',
    backgroundColor: 'rgba(79, 91, 213, 0.08)',
    color: '#4F5BD5',
    fontSize: '0.9rem',
    fontWeight: 600,
    cursor: 'default',
    textAlign: 'left' as const
  },
  main: {
    flexGrow: 1,
    padding: '2.5rem 3rem',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '2.5rem',
    overflowY: 'auto' as const,
    boxSizing: 'border-box' as const
  },
  mainContainer: {
    width: '100%',
    maxWidth: '1200px',
    margin: '0 auto',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '24px'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  headerLeft: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '4px'
  },
  welcomeText: {
    fontSize: '1.75rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: 0
  },
  headerSubtitle: {
    fontSize: '0.9rem',
    color: '#64748b',
    margin: 0
  },
  logoutBtnHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    color: '#ef4444',
    padding: '0.6rem 1.2rem',
    borderRadius: '8px',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '0.85rem',
    transition: 'all 0.2s'
  },
  summaryCard: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '16px',
    padding: '24px',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)'
  },
  summaryGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '20px'
  },
  summaryField: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '6px'
  },
  summaryLabel: {
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#64748b',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em'
  },
  summaryValue: {
    fontSize: '0.95rem',
    fontWeight: 600,
    color: '#0f172a'
  },
  statusBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    padding: '4px 10px',
    borderRadius: '9999px',
    fontSize: '0.8rem',
    fontWeight: 700,
    border: '1px solid'
  },
  timelineSectionGrid: {
    display: 'grid',
    gridTemplateColumns: '1.2fr 1fr',
    gap: '32px',
    alignItems: 'start'
  },
  timelineContainer: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '16px',
    padding: '28px',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)'
  },
  sectionTitle: {
    fontSize: '1.1rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: 0,
    marginBottom: '20px'
  },
  timelineList: {
    display: 'flex',
    flexDirection: 'column' as const,
    position: 'relative' as const
  },
  timelineRow: {
    display: 'flex',
    position: 'relative' as const,
    paddingBottom: '32px',
    gap: '16px',
    alignItems: 'flex-start'
  },
  timelineLine: {
    position: 'absolute' as const,
    left: '19px',
    top: '40px',
    bottom: '-12px',
    width: '2px',
    zIndex: 1
  },
  iconCircle: {
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    flexShrink: 0
  },
  pendingDot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    backgroundColor: '#94a3b8'
  },
  timelineDetails: {
    flexGrow: 1,
    paddingTop: '6px'
  },
  stepHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap' as const
  },
  stepTitle: {
    fontSize: '0.95rem',
    fontWeight: 700,
    margin: 0
  },
  stepTime: {
    fontSize: '0.8rem',
    color: '#64748b',
    fontWeight: 500
  },
  stepDesc: {
    fontSize: '0.85rem',
    color: '#64748b',
    margin: 0,
    marginTop: '4px',
    lineHeight: '1.4'
  },
  verificationCardPane: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '16px'
  },
  placeholderCard: {
    backgroundColor: '#ffffff',
    border: '1px dashed #cbd5e1',
    borderRadius: '16px',
    padding: '40px 24px',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center' as const
  },
  placeholderText: {
    fontSize: '0.85rem',
    color: '#64748b',
    lineHeight: '1.5',
    margin: '8px 0 20px 0',
    maxWidth: '280px'
  },
  actionBtnLink: {
    padding: '8px 16px',
    backgroundColor: '#4f46e5',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontWeight: 600,
    fontSize: '0.85rem',
    cursor: 'pointer',
    transition: 'all 0.2s'
  },
  loadingContainer: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    backgroundColor: '#f8fafc',
    gap: '16px'
  },
  spinner: {
    color: '#4f46e5'
  },
  loadingText: {
    fontSize: '1rem',
    color: '#475569',
    fontWeight: 500
  },
  errorCard: {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '16px',
    padding: '32px',
    maxWidth: '400px',
    textAlign: 'center' as const,
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
  },
  errorTitle: {
    fontSize: '1.25rem',
    fontWeight: 700,
    color: '#ef4444',
    margin: 0,
    marginBottom: '8px'
  },
  errorText: {
    fontSize: '0.9rem',
    color: '#475569',
    marginBottom: '20px',
    lineHeight: '1.5'
  },
  backBtn: {
    padding: '8px 20px',
    backgroundColor: '#4f46e5',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    fontWeight: 600,
    cursor: 'pointer'
  }
}
