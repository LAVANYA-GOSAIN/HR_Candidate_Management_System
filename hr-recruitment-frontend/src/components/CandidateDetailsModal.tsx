import { useState, useEffect } from 'react'
import { X, User, Mail, Phone, Briefcase, Calendar, Info, FileText, Download, Loader2, AlertCircle, Eye } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { CANDIDATE_STATUS_STYLES } from '../constants/status'
import { DocumentPreviewModal } from './DocumentPreviewModal'

interface CandidateDetailsModalProps {
  candidate: any
  onClose: () => void
}

export function CandidateDetailsModal({ candidate: initialCandidate, onClose }: CandidateDetailsModalProps) {
  const [currentCandidate, setCurrentCandidate] = useState<any>(initialCandidate)
  const [resume, setResume] = useState<any | null>(null)
  const [docs, setDocs] = useState<any[]>([])
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [errorDocs, setErrorDocs] = useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = useState<{ url: string; name: string } | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [auditLogs, setAuditLogs] = useState<any[]>([])

  const documentNames: Record<string, string> = {
    PROFILE_PHOTO: 'Profile Photo',
    PASSPORT: 'Passport',
    PAN_CARD: 'PAN Card',
    OTHER_ID_PROOF: 'Other ID Proof',
    ACADEMIC_TRANSCRIPT: 'Academic Transcript',
    CERTIFICATE: 'Certificates',
    INTERNSHIP_CERTIFICATE: 'Internship Certificate',
    TRAINING_CERTIFICATE: 'Training Certificate',
    OTHER_DOCUMENT: 'Other Documents'
  }

  // Refetch candidate details, documents, and audit logs from backend
  const refetchCandidateAndData = async () => {
    if (!currentCandidate?.id) return
    setLoadingDocs(true)
    setErrorDocs(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        setErrorDocs('Authentication session not found.')
        return
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'

      // 1. Refetch Candidate Profile
      const { data: updatedCandData } = await supabase
        .from('candidates')
        .select('*')
        .eq('id', currentCandidate.id)
        .maybeSingle()

      if (updatedCandData) {
        setCurrentCandidate(updatedCandData)
      }

      // 2. Fetch Resume
      const resumeRes = await fetch(`${backendUrl}/api/candidate/resume?candidateId=${currentCandidate.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      const resumeData = await resumeRes.json()
      if (resumeRes.ok) {
        setResume(resumeData)
      } else {
        setResume(null)
      }

      // 3. Fetch Onboarding Documents
      const docsRes = await fetch(`${backendUrl}/api/candidate/documents?candidateId=${currentCandidate.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      const docsData = await docsRes.json()
      if (docsRes.ok && docsData.success) {
        const filteredDocs = (docsData.documents || []).filter((d: any) => d.document_type !== 'RESUME')
        const DOC_ORDER = [
          'PROFILE_PHOTO',
          'PASSPORT',
          'PAN_CARD',
          'OTHER_ID_PROOF',
          'ACADEMIC_TRANSCRIPT',
          'CERTIFICATE',
          'INTERNSHIP_CERTIFICATE',
          'TRAINING_CERTIFICATE',
          'OTHER_DOCUMENT'
        ]

        filteredDocs.sort((a: any, b: any) => {
          const indexA = DOC_ORDER.indexOf(a.document_type)
          const indexB = DOC_ORDER.indexOf(b.document_type)
          const orderA = indexA !== -1 ? indexA : 999
          const orderB = indexB !== -1 ? indexB : 999
          return orderA - orderB
        })

        setDocs(filteredDocs)
      }

      // 4. Fetch Status Audit Logs
      const auditRes = await fetch(`${backendUrl}/api/candidate/${currentCandidate.id}/status-audit`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      const auditData = await auditRes.json()
      if (auditRes.ok && auditData.success) {
        setAuditLogs(auditData.audit || [])
      }
    } catch (err: any) {
      console.error('Error in refetchCandidateAndData:', err)
      setErrorDocs(err.message || 'Failed to refresh candidate details.')
    } finally {
      setLoadingDocs(false)
      setActionLoading(false)
    }
  }

  useEffect(() => {
    if (initialCandidate?.id) {
      setCurrentCandidate(initialCandidate)
      refetchCandidateAndData()
    }
  }, [initialCandidate?.id])

  // Handle Verify/Reject Document
  const handleVerifyDocument = async (docId: string, newStatus: 'VERIFIED' | 'REJECTED') => {
    let reason = ''
    if (newStatus === 'REJECTED') {
      const enteredReason = window.prompt("Enter rejection reason (Required):")
      if (enteredReason === null) {
        return // Canceled
      }
      if (!enteredReason.trim()) {
        alert("Rejection reason is mandatory.")
        return
      }
      reason = enteredReason.trim()
    }

    setActionLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        alert('Authentication session not found.');
        setActionLoading(false)
        return
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const response = await fetch(`${backendUrl}/api/candidate/document/${docId}/verify`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          status: newStatus,
          reason: reason
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update document status.')
      }

      // Execute full frontend synchronization checklist
      await refetchCandidateAndData()
    } catch (err: any) {
      console.error('Document verification error:', err)
      alert(err.message || 'An error occurred during verification.')
      setActionLoading(false)
    }
  }

  // Handle HR Review Actions: Start Review, Approve for Interview, Reject Candidate
  const handleHrAction = async (actionType: 'start-review' | 'approve' | 'reject') => {
    let remarks = ''
    if (actionType === 'reject') {
      const enteredRemarks = window.prompt("Enter rejection reason for candidate (Required):")
      if (enteredRemarks === null) return // Canceled
      if (!enteredRemarks.trim()) {
        alert("Rejection reason is mandatory.")
        return
      }
      remarks = enteredRemarks.trim()
    }

    setActionLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) {
        alert('Authentication session not found.');
        setActionLoading(false)
        return
      }

      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5050'
      const endpoint = `${backendUrl}/api/hr/candidates/${currentCandidate.id}/${actionType}`

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ remarks })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || `Failed to perform ${actionType} action.`)
      }

      // Execute full frontend synchronization checklist
      await refetchCandidateAndData()
    } catch (err: any) {
      console.error(`HR action ${actionType} error:`, err)
      alert(err.message || 'An error occurred while processing HR action.')
      setActionLoading(false)
    }
  }

const handleDownload = () => {
  if (resume?.download_url) {
    window.open(resume.download_url, '_blank')
  } else {
    alert('Download URL not found.')
  }
}

const getFullName = () => {
  const parts = [currentCandidate.first_name, currentCandidate.middle_name, currentCandidate.last_name]
  return parts.filter(Boolean).join(' ')
}

const formatDate = (dateString?: string) => {
  if (!dateString) return 'N/A'
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

return (
  <div style={styles.overlay}>
    <div style={styles.modal}>
      <header style={styles.header}>
        <div>
          <span style={styles.eyebrow}>{currentCandidate.candidate_code}</span>
          <h2 style={styles.title}>{getFullName()}</h2>
        </div>
        <button onClick={onClose} style={styles.closeBtn} aria-label="Close" data-tooltip="Close">
          <X size={20} />
        </button>
      </header>

      <div style={styles.body}>
        <div style={styles.section}>
          <h3 style={styles.secTitle}>
            <User size={16} style={{ color: '#a855f7' }} />
            <span>Contact Information</span>
          </h3>
          <div style={styles.grid}>
            <div style={styles.infoRow}>
              <Mail size={16} style={styles.icon} />
              <span><strong>Email:</strong> {currentCandidate.email}</span>
            </div>
            <div style={styles.infoRow}>
              <Phone size={16} style={styles.icon} />
              <span><strong>Phone:</strong> {currentCandidate.phone}</span>
            </div>
          </div>
        </div>

        <div style={styles.section}>
          <h3 style={styles.secTitle}>
            <Briefcase size={16} style={{ color: '#a855f7' }} />
            <span>Job Details</span>
          </h3>
          <div style={styles.grid}>
            <div style={styles.infoRow}>
              <Briefcase size={16} style={styles.icon} />
              <span>
                <strong>Applied Position:</strong>{' '}
                {currentCandidate.jobs?.job_title ? (
                  `[${currentCandidate.jobs.job_code}] ${currentCandidate.jobs.job_title}`
                ) : (
                  'N/A'
                )}
              </span>
            </div>
            <div style={styles.infoRow}>
              <Info size={16} style={styles.icon} />
              <span>
                <strong>Current Status:</strong>{' '}
                {(() => {
                  const statusKey = (currentCandidate.status || 'DRAFT') as keyof typeof CANDIDATE_STATUS_STYLES
                  const badge = CANDIDATE_STATUS_STYLES[statusKey] || {
                    label: currentCandidate.status || 'Draft',
                    color: '#cbd5e1',
                    bgColor: 'rgba(255,255,255,0.05)',
                    borderColor: 'rgba(255,255,255,0.1)'
                  }
                  return (
                    <span style={{
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      color: badge.color,
                      backgroundColor: badge.bgColor,
                      border: `1px solid ${badge.borderColor}`,
                      padding: '2px 8px',
                      borderRadius: '12px',
                      marginLeft: '6px',
                      display: 'inline-block'
                    }}>
                      {badge.label}
                    </span>
                  )
                })()}
              </span>
            </div>
          </div>
        </div>

        <div style={styles.section}>
          <h3 style={styles.secTitle}>
            <User size={16} style={{ color: '#a855f7' }} />
            <span>Portal Access</span>
          </h3>
          <div style={styles.grid}>
            <div style={styles.infoRow}>
              <User size={16} style={styles.icon} />
              <span>
                <strong>Portal Profile ID:</strong>{' '}
                <span style={{ fontFamily: 'Consolas, monospace', fontSize: '0.85rem', color: currentCandidate.candidate_user_id ? '#7c3aed' : '#64748b' }}>
                  {currentCandidate.candidate_user_id || 'Not Linked (Auto-created when candidate registers)'}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div style={styles.section}>
          <h3 style={styles.secTitle}>
            <Calendar size={16} style={{ color: '#a855f7' }} />
            <span>Audit & Recruiter Info</span>
          </h3>
          <div style={styles.grid}>
            <div style={styles.infoRow}>
              <User size={16} style={styles.icon} />
              <span>
                <strong>Created By:</strong>{' '}
                {currentCandidate.creator ? (
                  `${currentCandidate.creator.full_name} (${currentCandidate.creator.email})`
                ) : (
                  'System / External'
                )}
              </span>
            </div>
            <div style={styles.infoRow}>
              <Calendar size={16} style={styles.icon} />
              <span><strong>Created Date:</strong> {formatDate(currentCandidate.created_at)}</span>
            </div>
            <div style={styles.infoRow}>
              <Calendar size={16} style={styles.icon} />
              <span><strong>Last Updated:</strong> {formatDate(currentCandidate.updated_at)}</span>
            </div>
          </div>
          {auditLogs.length > 0 && (
            <div style={{ marginTop: '8px', fontSize: '0.8rem', color: '#64748b' }}>
              <strong>Recorded Audit Log Events:</strong> {auditLogs.length} event(s) logged
            </div>
          )}
        </div>

        <div style={styles.section}>
          <h3 style={styles.secTitle}>
            <FileText size={16} style={{ color: '#a855f7' }} />
            <span>Candidate Resume</span>
          </h3>

          {loadingDocs ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 0' }}>
              <Loader2 size={16} className="spinner" style={{ color: '#7c3aed' }} />
              <span style={{ fontSize: '0.9rem', color: '#64748b' }}>Loading resume...</span>
            </div>
          ) : errorDocs ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ef4444', padding: '8px 0' }}>
              <AlertCircle size={16} />
              <span style={{ fontSize: '0.9rem' }}>{errorDocs}</span>
            </div>
          ) : !resume ? (
            <div style={{ fontSize: '0.9rem', color: '#64748b', fontStyle: 'italic', padding: '4px 0' }}>
              No resume uploaded by this candidate.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                fontSize: '0.9rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                  <FileText size={16} style={{ color: '#7c3aed', flexShrink: 0 }} />
                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                    <span style={{ fontWeight: 600, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {resume.file_name}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Uploaded: {new Date(resume.uploaded_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleDownload}
                  style={{
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    borderRadius: '8px',
                    width: '28px',
                    height: '28px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0
                  }}
                  title="Download/View Resume"
                >
                  <Download size={14} />
                </button>
              </div>
            </div>
          )}

          {/* HR Review Action Buttons */}
          <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            {currentCandidate.status === 'AI_VERIFIED' && (
              <button
                disabled={actionLoading}
                onClick={() => handleHrAction('start-review')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 16px',
                  backgroundColor: '#f59e0b',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: actionLoading ? 'not-allowed' : 'pointer',
                  opacity: actionLoading ? 0.7 : 1
                }}
              >
                {actionLoading && <Loader2 size={14} className="spinner" />}
                <span>Start Review</span>
              </button>
            )}

            {currentCandidate.status === 'UNDER_REVIEW' && (
              <>
                <button
                  disabled={actionLoading}
                  onClick={() => handleHrAction('approve')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: actionLoading ? 'not-allowed' : 'pointer',
                    opacity: actionLoading ? 0.7 : 1
                  }}
                >
                  {actionLoading && <Loader2 size={14} className="spinner" />}
                  <span>Approve for Interview</span>
                </button>

                <button
                  disabled={actionLoading}
                  onClick={() => handleHrAction('reject')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    backgroundColor: '#ef4444',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: actionLoading ? 'not-allowed' : 'pointer',
                    opacity: actionLoading ? 0.7 : 1
                  }}
                >
                  {actionLoading && <Loader2 size={14} className="spinner" />}
                  <span>Reject Candidate</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Onboarding Documents Section */}
        <div style={styles.section}>
          <h3 style={styles.secTitle}>
            <FileText size={16} style={{ color: '#a855f7' }} />
            <span>Onboarding Verification Documents</span>
          </h3>

          {loadingDocs ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 0', color: '#64748b', fontSize: '0.85rem' }}>
              <Loader2 size={16} className="spinner" /> Loading documents...
            </div>
          ) : errorDocs ? (
            <div style={{ color: '#ef4444', fontSize: '0.85rem', padding: '8px 0' }}>
              {errorDocs}
            </div>
          ) : docs.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: '0.85rem', fontStyle: 'italic', padding: '8px 0' }}>
              No onboarding documents uploaded by candidate yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {docs.map((doc) => {
                const label = documentNames[doc.document_type] || doc.document_type;
                const vStatus = (doc.verification_status || 'PENDING').toUpperCase();

                return (
                  <div
                    key={doc.id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '12px',
                      backgroundColor: '#f8fafc',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FileText size={16} style={{ color: '#64748b' }} />
                        <span style={{ fontWeight: 600, fontSize: '0.9rem', color: '#1e293b' }}>
                          {label}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          ({doc.file_name})
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {(() => {
                          if (vStatus === 'VERIFIED') {
                            return (
                              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.1)', padding: '2px 8px', borderRadius: '10px' }}>
                                ✔ Verified
                              </span>
                            );
                          }
                          if (vStatus === 'REJECTED') {
                            return (
                              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: '2px 8px', borderRadius: '10px' }}>
                                Rejected
                              </span>
                            );
                          }
                          return (
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.1)', padding: '2px 8px', borderRadius: '10px' }}>
                              Pending Review
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    {vStatus === 'VERIFIED' && (
                      <div style={{ fontSize: '0.78rem', color: '#10b981', paddingLeft: '24px' }}>
                        Verified by: {doc.verifier?.full_name || doc.verified_by || 'HR'} | Verified on: {formatDate(doc.verified_at || doc.uploaded_at)}
                      </div>
                    )}

                    {vStatus === 'REJECTED' && (
                      <div style={{ fontSize: '0.78rem', color: '#ef4444', paddingLeft: '24px' }}>
                        Reason: {doc.rejection_reason || doc.validation_result?.reason || 'No reason specified'}
                        {doc.verified_at && ` | Rejected on: ${formatDate(doc.verified_at)}`}
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', paddingLeft: '24px' }}>
                      {doc.download_url && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({ url: doc.download_url!, name: doc.file_name })}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            backgroundColor: '#ffffff',
                            color: '#475569',
                            fontSize: '0.8rem',
                            fontWeight: 500,
                            cursor: 'pointer'
                          }}
                        >
                          <Eye size={12} />
                          <span>View</span>
                        </button>
                      )}

                      {vStatus !== 'VERIFIED' && (
                        <button
                          disabled={actionLoading}
                          onClick={() => handleVerifyDocument(doc.id, 'VERIFIED')}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            border: '1px solid #10b981',
                            borderRadius: '6px',
                            backgroundColor: '#ffffff',
                            color: '#10b981',
                            fontSize: '0.8rem',
                            fontWeight: 500,
                            cursor: actionLoading ? 'not-allowed' : 'pointer',
                            opacity: actionLoading ? 0.6 : 1
                          }}
                        >
                          {actionLoading && <Loader2 size={12} className="spinner" />}
                          Verify
                        </button>
                      )}

                      {vStatus !== 'VERIFIED' && vStatus !== 'REJECTED' && (
                        <button
                          disabled={actionLoading}
                          onClick={() => handleVerifyDocument(doc.id, 'REJECTED')}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            border: '1px solid #ef4444',
                            borderRadius: '6px',
                            backgroundColor: '#ffffff',
                            color: '#ef4444',
                            fontSize: '0.8rem',
                            fontWeight: 500,
                            cursor: actionLoading ? 'not-allowed' : 'pointer',
                            opacity: actionLoading ? 0.6 : 1
                          }}
                        >
                          {actionLoading && <Loader2 size={12} className="spinner" />}
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>

    {previewDoc && (
      <DocumentPreviewModal
        url={previewDoc.url}
        fileName={previewDoc.name}
        onClose={() => setPreviewDoc(null)}
      />
    )}
  </div>
)
}

const styles = {
  overlay: {
    position: 'fixed' as const,
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.3)',
    backdropFilter: 'blur(8px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    padding: '20px',
  },
  modal: {
    width: 'min(560px, 100%)',
    maxHeight: '90vh',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '20px',
    padding: '32px',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '24px',
    color: '#0f172a',
    boxShadow: '0 20px 25px -5px rgba(15, 23, 42, 0.05), 0 8px 10px -6px rgba(15, 23, 42, 0.05)',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '16px',
  },
  eyebrow: {
    fontSize: '0.85rem',
    fontFamily: 'Consolas, monospace',
    color: '#7c3aed',
    fontWeight: 600,
  },
  title: {
    margin: '4px 0 0 0',
    fontSize: '1.5rem',
    fontWeight: 700,
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: '#475569',
    cursor: 'pointer',
    padding: '4px',
    borderRadius: '6px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s',
  },
  body: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '24px',
    overflowY: 'auto' as const,
    flex: 1,
    paddingRight: '8px',
  },
  section: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '12px',
    textAlign: 'left' as const,
  },
  secTitle: {
    margin: 0,
    fontSize: '1rem',
    fontWeight: 600,
    color: '#334155',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '8px',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '12px',
  },
  infoRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '0.925rem',
    color: '#475569',
  },
  icon: {
    color: '#7c3aed',
    flexShrink: 0,
  },
  statusBadge: {
    fontSize: '0.8rem',
    fontWeight: 600,
    color: '#7c3aed',
    backgroundColor: 'rgba(124, 58, 237, 0.1)',
    border: '1px solid rgba(124, 58, 237, 0.2)',
    padding: '2px 8px',
    borderRadius: '12px',
    marginLeft: '6px',
  },
}
